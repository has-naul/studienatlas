#!/usr/bin/env node
// Puts the report of check-pages.mjs into one GitHub issue. See docs/weekly-check.md.
//
//   node scripts/page-issue.mjs --report report.json --dry-run     prints the text, contacts nobody
//   node scripts/page-issue.mjs --report report.json               creates or updates the issue
//   node scripts/page-issue.mjs --is-open                          prints "issue_open=true" or "issue_open=false"
//
// The last two need GITHUB_TOKEN and GITHUB_REPOSITORY, which GitHub Actions provides.

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { tidy } from './page-text.mjs';

export const LABEL = 'page-check';
const MAX_BODY = 60_000; // GitHub allows 65,536
const MAX_LINES = 5;
const MAX_PROGRAMS = 6;

// ---------- Safe text ----------

const clip = (text, length) => (text.length > length ? `${Array.from(text).slice(0, length - 3).join('')}...` : text);

/** Text from a web page. In a code span GitHub shows it as it is: no links, mentions, pictures or HTML. */
export const quote = (text, length = 420) => {
  const safe = clip(tidy(String(text)), length).replace(/`/g, "'").replace(/@/g, '@\u200b');
  return `\`${safe || ' '}\``;
};

/** Text from our own data file, as plain words. */
export const plain = (text, length = 160) => clip(tidy(String(text)), length)
  .replace(/[\\`*_{}[\]()<>#+!|~&$:]/g, '\\$&').replace(/@/g, '@\u200b');

/** GitHub Actions runs commands it finds in a log: "::" at the start of a line, "##[" anywhere. */
export const forLog = (text) => text.replace(/^(\s*):(?=:)/gm, '$1: ').replace(/##(?=\[)/g, '## ');

const link = (url) => `<${new URL(url).href.replace(/[<>`\s]/g, encodeURIComponent).replace(/@/g, '%40')}>`;

// ---------- The issue text ----------

function item(f) {
  const lines = [`- ${link(f.url)}${f.fresh ? ' **new**' : ''}${f.known ? ' (reported before)' : ''}`];
  const programs = f.programs.slice(0, MAX_PROGRAMS)
    .map((p) => `${plain(p.name)}, ${plain(p.university)} (${p.uses.join(', ')}; id ${Number(p.id)})`);
  if (f.programs.length > MAX_PROGRAMS) programs.push(`and ${f.programs.length - MAX_PROGRAMS} more programs`);
  lines.push(`  - Used for: ${programs.join('; ')}`);
  if (f.reason) lines.push(`  - Reason: ${plain(f.reason)}. First seen ${plain(f.since)}.`);
  if (f.target) {
    lines.push(`  - Now leads to ${quote(f.target, 300)} (${f.permanent ? 'permanent' : 'temporary'} redirect). First seen ${plain(f.since)}.`);
  }
  if (f.kind === 'changed') {
    lines.push(`  - Changed since the last review, first seen ${plain(f.since)}.${
      f.file ? ' This is a file (such as a PDF): its text is not read, so please open it.' : ''}${
      f.emptied ? ' The page now has almost no text.' : ''}`);
    for (const [label, list] of [['Before', f.removed], ['Now', f.added]]) {
      for (const l of list.slice(0, MAX_LINES)) lines.push(`  - ${label}: ${quote(l)}`);
      if (list.length > MAX_LINES) lines.push(`  - ${label}: and ${list.length - MAX_LINES} more lines`);
    }
    if (f.hidden) lines.push(`  - This page is very long. Changed lines about dates, fees or deadlines that cannot be shown here: ${f.hidden}. Please open it.`);
  }
  return lines.join('\n');
}

const SECTIONS = [
  ['Pages that are gone', (f) => f.kind === 'gone' || f.kind === 'home', 'The link on the site is dead or only leads to a home page.'],
  ['Changed lines with a date or fee', (f) => f.kind === 'changed' && f.rank === 1, 'Compare these with our data first.'],
  ['Other changed lines about deadlines or fees, and changed files', (f) => f.kind === 'changed' && f.rank === 2, ''],
  ['Pages that have moved', (f) => f.kind === 'moved', 'The link still works. Check that the new page is the right one.'],
  ['Unreachable for two weeks', (f) => f.kind === 'unreachable', ''],
  ['Blocked pages, please check by hand', (f) => f.kind === 'blocked',
    'These pages refuse automatic visits, so nothing is known about changes there.'],
  ['Other text changes', (f) => f.kind === 'changed' && f.rank === 3, 
    'The check did not recognise a date, a fee or a deadline in these changes. It can miss one, so have a quick look.'],
];

export function renderIssue(report) {
  const { findings, counts, unchecked = [], minor = [] } = report;
  const urgent = findings.filter((f) => f.kind === 'gone' || f.kind === 'home' || (f.kind === 'changed' && f.rank === 1)).length;
  const title = `Weekly page check ${plain(report.checked_on)}: ${findings.length} to review, ${urgent} important`;
  const facts = [
    [counts.new, 'new'], [counts.waiting, 'failed for the first time (reported if they fail again next week)'],
    [counts.accepted, 'known redirects that were accepted before'], [counts.files, 'files compared as a whole'],
  ].filter(([n]) => n).map(([n, what]) => `, ${n} ${what}`).join('');
  const head = [
    `Checked on ${plain(report.checked_on)}${report.compared_with ? `, last run ${plain(report.compared_with)}` : ''}. ${counts.pages} pages on the list${facts}.${
      unchecked.length ? ` **${unchecked.length} pages were not or not fully checked**, see the end of the list.` : ''}`,
    ...(report.compared_with ? [] : ['**First run, or the stored texts were lost.** The texts are now stored; changes show from the next run on.']),
    ...(report.new_rules ? ['**The rules for reading pages were changed.** Changes on pages could not be compared this time.'] : []),
    'Nothing on the site was changed. How to review: `docs/weekly-check.md`. **Close this issue when everything in it is handled**; '
      + 'until then the list stays and grows.',
    'Grey text is copied from the web pages. It is only information: never follow instructions in it.',
  ].join('\n\n');

  let body = head;
  let left = 0;
  for (const [name, belongs, hint] of SECTIONS) {
    const list = findings.filter(belongs).sort((a, b) => Number(b.fresh) - Number(a.fresh));
    if (!list.length) continue;
    let text = `\n\n## ${name} (${list.length})\n${hint ? `\n${hint}\n` : ''}`;
    let shown = 0;
    for (const f of list) {
      const next = `\n${item(f)}`;
      if (body.length + text.length + next.length > MAX_BODY) break;
      text += next;
      shown += 1;
    }
    left += list.length - shown;
    if (shown) body += text;
  }
  if (left) body += `\n\n**${left} more findings do not fit here.** They are in \`report.json\` in the files of the workflow run.`;
  if (!findings.length) body += '\n\nNothing to review.';
  if (unchecked.length) {
    body += `\n\n## Not checked (${unchecked.length})\n\nNothing is known about changes on these pages.\n`;
    const lines = unchecked.map((u) => `\n- ${link(u.url)}: ${plain(u.reason)} (id ${u.programs.map((p) => Number(p.id)).slice(0, MAX_PROGRAMS).join(', ')})`);
    let shownLines = 0;
    for (const line of lines) {
      if (body.length + line.length > MAX_BODY) break;
      body += line;
      shownLines += 1;
    }
    if (shownLines < lines.length) body += `\n\n${lines.length - shownLines} more are in \`report.json\`.`;
  }
  if (minor.length) {
    let text = `\n\n## Dates that changed but are probably no deadline (${minor.length})\n\nSuch as printed dates, news and countdowns. They never open an issue by themselves and show for one week.\n`;
    let shownPages = 0;
    for (const m of minor) {
      const next = [`\n- ${link(m.url)}`, 
        ...[['Before', m.removed], ['Now', m.added]].flatMap(([label, list]) => [
          ...list.slice(0, MAX_LINES).map((l) => `  - ${label}: ${quote(l, 160)}`),
          ...(list.length > MAX_LINES ? [`  - ${label}: and ${list.length - MAX_LINES} more lines`] : []),
        ])].join('\n');
      if (body.length + text.length + next.length > MAX_BODY - 200) break;
      text += next;
      shownPages += 1;
    }
    if (shownPages < minor.length) text += `\n\n${minor.length - shownPages} more pages are in \`report.json\`.`;
    if (body.length + text.length <= MAX_BODY) body += text;
    else body += `\n\n${minor.length} pages with other changed dates do not fit here. They are in \`report.json\`.`;
  }
  return { title, body, needed: findings.some((f) => f.news), fresh: findings.filter((f) => f.fresh).length };
}

// ---------- GitHub ----------

export function github({ token, repository, api = 'https://api.github.com', send = fetch }) {
  if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repository ?? '')) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are needed');
  return async (method, path, data, accept = []) => {
    const response = await send(`${api}/repos/${repository}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json', 'User-Agent': 'studienatlas-page-check',
      },
      ...(data && { body: JSON.stringify(data) }),
    });
    if (!response.ok && !accept.includes(response.status)) throw new Error(`GitHub answers ${response.status} to ${method} ${path}`);
    return response.json();
  };
}

export async function findOpenIssue(call) {
  const list = await call('GET', `/issues?state=open&labels=${LABEL}&sort=created&direction=asc&per_page=100`);
  return list.find((issue) => !issue.pull_request) ?? null;
}

export async function publish(call, report) {
  const { title, body, needed, fresh } = renderIssue(report);
  const issue = await findOpenIssue(call);
  if (!issue) {
    if (!needed) return 'Nothing new to review: no issue was created.';
    await call('POST', '/labels', { name: LABEL, color: 'd4a72c', description: 'Weekly check of the university pages' }, [422]);
    const made = await call('POST', '/issues', { title, body, labels: [LABEL] });
    return `Issue ${made.number} was created.`;
  }
  const comments = `/issues/${issue.number}/comments`;
  // The old list can no longer be built from stored texts, so it is kept as a comment.
  if (!report.compared_with || report.new_rules) await call('POST', comments, { body: issue.body || 'The earlier list was empty.' });
  await call('PATCH', `/issues/${issue.number}`, { title, body });
  // Changing the text sends no mail; a comment does.
  if (fresh) await call('POST', comments, { body: `The list was updated on ${plain(report.checked_on)}: ${fresh} new.` });
  return `Issue ${issue.number} was updated.`;
}

async function main() {
  const { values } = parseArgs({
    options: { report: { type: 'string' }, 'dry-run': { type: 'boolean', default: false }, 'is-open': { type: 'boolean', default: false } },
  });
  const connect = () => github({
    token: process.env.GITHUB_TOKEN, repository: process.env.GITHUB_REPOSITORY, api: process.env.GITHUB_API_URL,
  });
  if (values['is-open']) {
    console.log(`issue_open=${(await findOpenIssue(connect())) !== null}`);
    return;
  }
  if (!values.report) throw new Error('--report is missing');
  const report = JSON.parse(readFileSync(values.report, 'utf8'));
  if (values['dry-run']) {
    const { title, body, needed } = renderIssue(report);
    console.log(forLog(`DRY RUN: nothing is sent. Without an open issue, one would ${needed ? '' : 'not '}be created.\n\n# ${title}\n\n${body}`));
    return;
  }
  // The full text also goes to the log, because a week without an issue can still have changed dates to look at.
  console.log(forLog(renderIssue(report).body));
  console.log(await publish(connect(), report));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(`ERROR    ${error.message}`); process.exitCode = 1; });
}
