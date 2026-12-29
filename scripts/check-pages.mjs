#!/usr/bin/env node
// Weekly check of the official pages behind data/programs.json. How it works and who approves: docs/weekly-check.md.
//
//   npm run check-pages -- [--data file] [--snapshot old.json] [--out-snapshot new.json] [--report report.json]
//                          [--issue-open] [--delay ms] [--timeout ms] [--max-minutes n]
//
// It only reads pages (GET) and writes the two files named above. It never changes data/programs.json.
// Exit code 1 means the check itself did not work; findings are not an error.

import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { RULES, THIN, compare, decode, readHtml, sha256 } from './page-text.mjs';

const BOT = 'StudienatlasPageCheck';
const HEADERS = {
  'User-Agent': `${BOT}/1.0 (weekly check of study programme pages, one request at a time)`,
  Accept: 'text/html,application/xhtml+xml,application/pdf;q=0.9,*/*;q=0.5',
  'Accept-Language': 'en,de;q=0.8',
};
const HOSTS_AT_ONCE = 6;
const MAX_HTML = 5_000_000;
const MAX_FILE = 25_000_000;
const MAX_REDIRECTS = 8;
/** A server that asks for a longer pause is not asked again in this run. */
const MAX_PAUSE = 60_000;
/** A page must fail for this many days (two weekly runs) before it is reported as unreachable. */
const FAIL_DAYS = 6;

const sleep = (ms) => new Promise((done) => { setTimeout(done, ms); });

// ---------- Which pages ----------

/** Every page once (the part after # does not count), with the programs that use it and what for. */
export function collectPages(programs) {
  const pages = new Map();
  for (const p of programs) {
    const uses = [
      [p.url, 'program page'], [p.portal_url, 'portal'],
      ...(p.deadlines ?? []).map((d) => [d.source_url, 'deadline']),
      ...['tuition', 'semester_contribution', 'application_fee'].flatMap((k) => (p[k] ?? []).map((f) => [f.source_url, 'fee'])),
    ];
    for (const [address, use] of uses) {
      if (!address || !URL.canParse(address)) continue;
      const url = new URL(address);
      if (!/^https?:$/.test(url.protocol)) continue;
      url.hash = '';
      if (!pages.has(url.href)) pages.set(url.href, { url: url.href, programs: new Map() });
      const found = pages.get(url.href).programs;
      if (!found.has(p.id)) found.set(p.id, { id: p.id, name: p.name, university: p.university, uses: [] });
      const { uses: list } = found.get(p.id);
      if (!list.includes(use)) list.push(use);
    }
  }
  return [...pages.values()].map((page) => ({ ...page, programs: [...page.programs.values()] }));
}

// ---------- robots.txt (RFC 9309) ----------

/** Returns { allowed(url), delay } for our bot. */
export function readRobots(text) {
  const groups = [];
  let group = null;
  let lastWasAgent = false;
  for (const raw of text.slice(0, 500_000).split(/\r\n|\r|\n/)) {
    const line = raw.split('#')[0];
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) { group = { agents: [], rules: [], delay: 0 }; groups.push(group); }
      group.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    if (!group) continue;
    if (key === 'allow' || key === 'disallow') {
      if (value) group.rules.push({ allow: key === 'allow', path: value.slice(0, 1000) });
      lastWasAgent = false;
    } else if (key === 'crawl-delay') {
      group.delay = Number(value) > 0 ? Number(value) : 0;
      lastWasAgent = false;
    }
  }
  const named = groups.filter((g) => g.agents.includes(BOT.toLowerCase()));
  const mine = named.length ? named : groups.filter((g) => g.agents.includes('*'));
  const rules = mine.flatMap((g) => g.rules);
  return {
    delay: Math.max(0, ...mine.map((g) => g.delay)) * 1000,
    allowed(url) {
      const { pathname, search } = new URL(url);
      let best = null;
      for (const rule of rules) {
        if (!matches(rule.path, pathname + search)) continue;
        if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) best = rule;
      }
      return best?.allow ?? true;
    },
  };
}

/** "*" is any text and a "$" at the end is the end of the address. No regular expression: the pattern is not ours. */
function matches(pattern, path) {
  const atEnd = pattern.endsWith('$');
  const parts = (atEnd ? pattern.slice(0, -1) : pattern).split('*');
  if (!path.startsWith(parts[0])) return false;
  if (parts.length === 1) return !atEnd || path === parts[0];
  let at = parts[0].length;
  for (const part of parts.slice(1, -1)) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  const last = parts.at(-1);
  return atEnd ? path.length - last.length >= at && path.endsWith(last) : path.indexOf(last, at) >= 0;
}

// ---------- Redirects ----------

const LANGUAGE = /^\/(?:de|en)(?=\/|$)/;
const SESSION = '(?:jsessionid|phpsessid|aspsessionid\\w*|cfid|cftoken|sid|session_?id|sessid|session)';
const TRACKING = new RegExp(`^(?:${SESSION}|utm_\\w+|gclid|fbclid|msclkid|_ga|_gl|mc_[ce]id)$`, 'i');
const PATH_SESSION = new RegExp(`;${SESSION}=[^/;]*|/\\([A-Z]\\([^()/]*\\)\\)(?=/)`, 'gi');

/** The address without values that are new at every visit. */
function stableAddress(address) {
  const url = new URL(address);
  url.pathname = url.pathname.replace(PATH_SESSION, '');
  for (const name of new Set(url.searchParams.keys())) if (TRACKING.test(name)) url.searchParams.delete(name);
  return url.href;
}

const cleanPath = (path) => path.replace(/\/(?:index|home|startseite)(?:\.\w{2,5})?\/?$/i, '')
  .replace(/\/+$/, '').toLowerCase();

/**
 * null when the page is still at its place. Not counted as moved: http to https, "www.", a slash or index.html at the
 * end, another query, and a language folder added in front ("/x" to "/en/x").
 */
export function moveKind(from, to) {
  const [a, b] = [from, to].map((address) => {
    const url = new URL(stableAddress(address));
    return { host: url.host.replace(/^www\./, ''), path: cleanPath(url.pathname), query: url.search };
  });
  const target = LANGUAGE.test(a.path) ? b.path : b.path.replace(LANGUAGE, '');
  if (a.host === b.host && a.path === target) return null;
  const wasHome = a.path.replace(LANGUAGE, '') === '' && !a.query;
  return b.path.replace(LANGUAGE, '') === '' && !wasHome ? 'home' : 'moved';
}

// ---------- Fetching ----------

const NOT_FOUND = /(?<!\d)404(?!\d)|(?:seite|dokument|inhalt).{0,40}(?:nicht gefunden|existiert nicht|nicht vorhanden)|(?:page|document|file|content).{0,20}(?:not found|(?:does not|doesn't|no longer) exists?)|^not found$|^nicht gefunden$/i;
const ROBOT_TITLE = /just a moment|attention required|access denied|zugriff verweigert|are you (?:a robot|human)|checking your browser|security check|captcha|bot verification/i;
const ROBOT_TEXT = /captcha|cf-chl|checking your browser|verify (?:that )?you are (?:a )?human|enable (?:javascript and )?cookies to continue|incapsula|unusual traffic/i;

const isLocal = (url) => /^(?:localhost|[\d.]+|\[.*\])$/i.test(new URL(url).hostname);

async function readBody(response, limit) {
  const chunks = [];
  let size = 0;
  if (!response.body) return { bytes: new Uint8Array(), cutOff: false };
  for await (const chunk of response.body) {
    chunks.push(chunk);
    size += chunk.length;
    if (size > limit) break; // leaving the loop also stops the download
  }
  return { bytes: new Uint8Array(Buffer.concat(chunks).subarray(0, limit)), cutOff: size > limit };
}

/** "Retry-After" in milliseconds: a number of seconds or a date. 0 when it is missing or makes no sense. */
export function readRetryAfter(value, now = Date.now()) {
  const text = (value ?? '').trim();
  const wait = /^\d+$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now;
  return wait > 0 ? wait : 0;
}

export function createFetcher({ delay = 1500, timeout = 20_000, retryWait = 5000, today } = {}) {
  const hosts = new Map();
  const hostOf = (url) => {
    const { host } = new URL(url);
    if (!hosts.has(host)) hosts.set(host, { queue: Promise.resolve(), delay, timeouts: 0, notBefore: 0 });
    return hosts.get(host);
  };

  /** One GET. Requests to the same host wait for each other, with a pause in between. */
  function get(url, limitOf) {
    const host = hostOf(url);
    const run = host.queue.then(async () => {
      if (host.timeouts >= 3) return { error: 'the server did not answer three times in a row' };
      const pause = host.notBefore - Date.now();
      if (pause > MAX_PAUSE) return { later: `the server asks to wait ${Math.ceil(pause / 60_000)} minutes` };
      if (pause > 0) await sleep(pause);
      try {
        const response = await fetch(url, { headers: HEADERS, redirect: 'manual', signal: AbortSignal.timeout(timeout) });
        const type = response.headers.get('content-type') ?? '';
        const wanted = response.status === 200;
        const body = wanted ? await readBody(response, limitOf(type)) : { bytes: new Uint8Array(), cutOff: false };
        if (!wanted) await response.body?.cancel();
        host.timeouts = 0;
        const asked = response.status === 429 || response.status >= 500 ? readRetryAfter(response.headers.get('retry-after')) : 0;
        if (asked) host.notBefore = Date.now() + asked;
        return { status: response.status, type, ...body, location: response.headers.get('location'), asked };
      } catch (error) {
        const late = error.name === 'TimeoutError';
        host.timeouts = late ? host.timeouts + 1 : 0;
        const code = String(error.cause?.code ?? error.code ?? error.name).replace(/\W+/g, ' ').slice(0, 60);
        return { error: late ? `no answer within ${Math.round(timeout / 1000)} s` : `no connection (${code})` };
      }
    });
    host.queue = run.then(() => sleep(host.delay));
    return run;
  }

  /** Two more tries for trouble that may pass; one for "too many requests". */
  async function getPatiently(url, limitOf) {
    for (let attempt = 1; ; attempt += 1) {
      const answer = await get(url, limitOf);
      if (answer.later) return answer;
      if (answer.asked > MAX_PAUSE) return { later: `the server asks to wait ${Math.ceil(answer.asked / 60_000)} minutes` };
      const passing = answer.error || answer.status >= 500;
      if (attempt >= (answer.status === 429 ? 2 : 3) || !(passing || answer.status === 429)) return answer;
      if (hostOf(url).timeouts >= 3) return answer;
      if (!answer.asked) await sleep(retryWait * attempt); // otherwise get() waits as long as the server asks
    }
  }

  const robots = new Map();
  function robotsFor(url) {
    const { origin } = new URL(url);
    if (!robots.has(origin)) {
      robots.set(origin, (async () => {
        let at = `${origin}/robots.txt`;
        for (let hop = 0; hop <= 5; hop += 1) {
          const answer = await getPatiently(at, () => 500_000);
          if (answer.later) return { later: answer.later };
          if (answer.error) return { error: answer.error };
          if (answer.status >= 500 || answer.status === 429) return { error: `robots.txt answers ${answer.status}` };
          const next = answer.status >= 300 && answer.status < 400 && target(answer.location, at);
          if (next && !(isLocal(next) && !isLocal(url))) { at = next; continue; }
          // No robots.txt (4xx), or a web page in its place, means no rules.
          const rules = readRobots(answer.status === 200 ? decode(answer.bytes, 'charset=utf-8') : '');
          hostOf(url).delay = Math.max(delay, Math.min(rules.delay, 60_000));
          return rules;
        }
        return readRobots('');
      })());
    }
    return robots.get(origin);
  }

  function target(location, base) {
    if (!location) return null;
    // Servers may send plain UTF-8 here, which arrives as Latin-1.
    const fixed = /[\u0080-\u00ff]/.test(location) ? Buffer.from(location, 'latin1').toString('utf8') : location;
    if (!URL.canParse(fixed, base)) return null;
    const url = new URL(fixed, base);
    url.hash = '';
    return /^https?:$/.test(url.protocol) ? url.href : null;
  }

  /** Result: { status: ok | gone | blocked | unreachable | postponed, reason, target, move, permanent, content } */
  return async function checkPage(start) {
    let url = start;
    let permanent = true;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const rules = await robotsFor(url);
      if (rules.later) return { status: 'postponed', reason: rules.later };
      if (rules.error) return { status: 'unreachable', reason: rules.error };
      if (!rules.allowed(url)) return { status: 'blocked', reason: 'robots.txt does not allow automatic visits' };

      const answer = await getPatiently(url, (type) => (/html|^text\/|^$/i.test(type) ? MAX_HTML : MAX_FILE));
      if (answer.later) return { status: 'postponed', reason: answer.later };
      if (answer.error) return { status: 'unreachable', reason: answer.error };
      const code = answer.status;
      const via = url === start ? '' : ' after a redirect';
      if (code === 404 || code === 410) return { status: 'gone', reason: `answers ${code}${via}` };
      if (code >= 500 || code === 408) return { status: 'unreachable', reason: `answers ${code}${via}` };

      let next = null;
      if ([301, 302, 303, 307, 308].includes(code)) {
        next = target(answer.location, url);
        if (!next) return { status: 'unreachable', reason: 'redirects without a usable address' };
        if (code !== 301 && code !== 308) permanent = false;
      } else if (code >= 400) {
        return { status: 'blocked', reason: code === 401 ? 'asks for a login (401)' : `refuses automatic visits (${code}${via})` };
      } else if (code !== 200) {
        return { status: 'unreachable', reason: `answers ${code}${via}` };
      }

      let content;
      if (!next) {
        const isPdf = Buffer.from(answer.bytes.subarray(0, 5)).toString('latin1') === '%PDF-' || /pdf/i.test(answer.type);
        if (isPdf || !/html|^text\/|^$/i.test(answer.type)) {
          // The text of a PDF is not read: only "the file is another one" can be reported.
          content = answer.cutOff
            ? { kind: 'large', hash: '', chars: 0, lines: [] }
            : { kind: isPdf ? 'pdf' : 'file', hash: sha256(answer.bytes), chars: answer.bytes.length, lines: [] };
        } else {
          const page = readHtml(decode(answer.bytes, answer.type), today);
          next = page.refresh ? target(page.refresh, url) : null;
          if (next === url) next = null;
          if (!next) {
            if (NOT_FOUND.test(page.title) || NOT_FOUND.test(page.heading)) {
              return { status: 'gone', reason: `the page itself says "not found"${via}` };
            }
            if (page.text.length < 1500 && (ROBOT_TITLE.test(page.title) || ROBOT_TEXT.test(page.text))) {
              return { status: 'blocked', reason: 'shows a robot check instead of the page' };
            }
            content = page.content;
            if (answer.cutOff) content.cut = true;
          }
        }
      }
      if (next) {
        // A public page must not lead this script into a private network.
        if (isLocal(next) && !isLocal(start)) return { status: 'unreachable', reason: 'redirects to a private address' };
        url = next;
        continue;
      }
      const move = moveKind(start, url);
      return { status: 'ok', content, ...(move && { move, target: url, permanent }) };
    }
    return { status: 'unreachable', reason: 'redirects in a circle' };
  };
}

// ---------- Comparing with the stored state ----------

const isThin = (content) => content?.kind === 'html' && content.chars < THIN;
const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/**
 * One page: the stored entry and this week's result give the new entry.
 *   base        content that was last reviewed         seen, since  newer content nobody has reviewed yet
 *   state       reported problem (gone, moved, ...)    ack          a problem that was reviewed and accepted
 *   fail_since  first day of being unreachable
 * `reviewed` is true when no issue is open: Hasnaul closed it, so everything in it counts as reviewed.
 */
export function updateEntry(old, result, { reviewed, today }) {
  const entry = structuredClone(old ?? {});
  if (reviewed) {
    if (entry.seen) entry.base = entry.seen;
    if (entry.state) entry.ack = entry.state.key;
    delete entry.seen; delete entry.since; delete entry.state;
  }
  if (result.status === 'skipped' || result.status === 'postponed') return entry;
  if (result.status === 'unreachable') {
    entry.fail_since ??= today;
    if (days(entry.fail_since, today) < FAIL_DAYS) return entry; // may be over next week; keep what was open
  } else {
    delete entry.fail_since;
  }

  let state = null;
  if (result.status !== 'ok') state = { key: result.status, kind: result.status, reason: result.reason };
  else if (result.move) {
    const target = stableAddress(result.target);
    state = {
      key: `${result.move} ${target.split('?')[0]}`.slice(0, 1000),
      kind: result.move, target: target.slice(0, 1000), permanent: result.permanent,
    };
  }
  if (state) {
    entry.state = { ...state, since: entry.state?.key === state.key ? entry.state.since : today };
  } else {
    delete entry.state; delete entry.ack;
  }

  if (!result.content || result.move === 'home' || result.content.kind === 'large') return entry;
  const { minor: _, ...content } = result.content;
  if (!entry.base) entry.base = content;
  else if (content.hash === entry.base.hash || (isThin(content) && isThin(entry.base) && compare(entry.base, content).rank === 3)) { delete entry.seen; delete entry.since; }
  else {
    if (entry.seen?.hash !== content.hash) entry.since = today;
    entry.seen = content;
  }
  return entry;
}

const isAcceptedMove = (entry) => entry.state?.kind === 'moved' && entry.ack === entry.state.key;

/** All findings of one page. `fresh` means it was not in the last report; `news` means it needs an issue. */
export function findingsOf(page, entry, old, reviewed) {
  const findings = [];
  const { url, programs } = page;
  // A redirect that was reviewed once is fine; it is only counted.
  if (entry.state && !isAcceptedMove(entry)) {
    const { key, ...state } = entry.state;
    const known = entry.ack === key;
    // A dead link stays wrong until the address in programs.json is changed, so accepting it is not possible.
    const stays = state.kind === 'gone' || state.kind === 'home';
    findings.push({ url, programs, ...state, known, news: stays || !known, fresh: !known && old?.state?.key !== key });
  }
  if (entry.seen) {
    const diff = compare(entry.base, entry.seen);
    findings.push({
      url, programs, kind: 'changed', since: entry.since, ...diff, file: entry.seen.kind !== 'html',
      emptied: isThin(entry.seen) && !isThin(entry.base),
      news: true, fresh: reviewed || old?.seen?.hash !== entry.seen.hash,
    });
  }
  return findings;
}

/** Why nothing, or not everything, is known about changes on a page. Blocked and unreachable pages are findings instead. */
function whyUnchecked({ status, reason, content }, entry) {
  if (status === 'skipped') return 'not reached in the time of this run';
  if (status === 'postponed') return reason;
  if (status === 'unreachable' && entry.state?.kind !== 'unreachable') return `failed for the first time: ${reason}`;
  if (content?.kind === 'large') return `larger than ${MAX_FILE / 1e6} MB, not compared`;
  if (content?.cut) return `larger than ${MAX_HTML / 1e6} MB, only the first part was compared`;
  if (isThin(content)) return 'too short to judge, its text is probably built in the browser';
  return null;
}

/** Checks every page and returns { snapshot, report }. `previous` is the old snapshot or null. */
export async function checkAll(programs, previous, { reviewed, today, maxMinutes = 50, log = () => {}, ...speed }) {
  const pages = collectPages(programs);
  if (!pages.length) throw new Error('the data file holds no page addresses');
  const checkPage = createFetcher({ ...speed, today });
  const byHost = new Map();
  for (const page of pages) {
    const { host } = new URL(page.url);
    byHost.set(host, [...(byHost.get(host) ?? []), page]);
  }
  // Hosts with many pages first, so that they do not run alone at the end.
  const queue = [...byHost.values()].sort((a, b) => b.length - a.length);
  const stopAt = Date.now() + maxMinutes * 60_000;
  const results = new Map();
  await Promise.all(Array.from({ length: HOSTS_AT_ONCE }, async () => {
    for (let list = queue.shift(); list; list = queue.shift()) {
      for (const page of list) {
        results.set(page.url, Date.now() > stopAt ? { status: 'skipped' } : await checkPage(page.url));
        if (results.size % 50 === 0) log(`${results.size} of ${pages.length} pages`);
      }
    }
  }));

  const count = (status) => [...results.values()].filter((r) => r.status === status).length;
  const untried = count('skipped') + count('postponed');
  if (pages.length >= 10 && count('unreachable') + untried > pages.length / 2) {
    throw new Error(`${count('unreachable')} of ${pages.length} pages could not be reached and ${untried} were not `
      + 'tried: this looks like a problem here, not at the universities. Nothing was stored.');
  }

  const newRules = previous !== null && previous.rules !== RULES;
  const snapshot = { version: 1, rules: RULES, checked_on: today, pages: {} };
  const findings = [];
  const unchecked = [];
  const minor = [];
  for (const page of pages) {
    const stored = previous?.pages[page.url] ?? null;
    const result = results.get(page.url);
    // Texts read with older rules cannot be compared. page-issue.mjs keeps the open list as a comment.
    const old = stored && newRules ? { ...stored, base: undefined, seen: undefined, since: undefined } : stored;
    const entry = updateEntry(old, result, { reviewed, today });
    // Dates that are probably no deadline are compared with the last run only, and never cause an issue.
    const now = result.content?.minor;
    if (now && old?.minor && !newRules) {
      const [removed, added] = [old.minor.filter((l) => !now.includes(l)), now.filter((l) => !old.minor.includes(l))];
      if (removed.length || added.length) minor.push({ url: page.url, programs: page.programs, removed, added });
    }
    if (now) entry.minor = now;
    snapshot.pages[page.url] = entry;
    findings.push(...findingsOf(page, entry, old, reviewed));
    const reason = whyUnchecked(result, entry);
    if (reason) unchecked.push({ url: page.url, programs: page.programs, reason });
  }
  const all = [...results.values()];
  return {
    snapshot,
    report: {
      checked_on: today, compared_with: previous?.checked_on ?? null, new_rules: newRules, findings, unchecked, minor,
      counts: {
        pages: pages.length, ok: count('ok'), gone: count('gone'), blocked: count('blocked'),
        unreachable: count('unreachable'), skipped: count('skipped'), postponed: count('postponed'),
        new: pages.filter((p) => !previous?.pages[p.url]).length,
        waiting: pages.filter((p) => results.get(p.url).status === 'unreachable'
          && days(snapshot.pages[p.url].fail_since, today) < FAIL_DAYS).length,
        accepted: Object.values(snapshot.pages).filter(isAcceptedMove).length,
        files: all.filter((r) => ['pdf', 'file'].includes(r.content?.kind)).length,
        large: all.filter((r) => r.content?.kind === 'large' || r.content?.cut).length,
        empty: all.filter((r) => isThin(r.content)).length,
      },
    },
  };
}

function readSnapshot(path) {
  if (!path || !existsSync(path)) return null;
  const file = JSON.parse(readFileSync(path, 'utf8'));
  if (file?.version !== 1 || typeof file.pages !== 'object' || !file.pages) throw new Error(`${path} is not a page snapshot`);
  return file;
}

async function main() {
  const { values } = parseArgs({
    options: {
      data: { type: 'string', default: 'data/programs.json' },
      snapshot: { type: 'string' },
      'out-snapshot': { type: 'string' },
      report: { type: 'string' },
      'issue-open': { type: 'boolean', default: false },
      today: { type: 'string', default: new Date().toISOString().slice(0, 10) },
      delay: { type: 'string', default: '1500' },
      timeout: { type: 'string', default: '20000' },
      'retry-wait': { type: 'string', default: '5000' },
      'max-minutes': { type: 'string', default: '50' },
    },
  });
  const { programs } = JSON.parse(readFileSync(values.data, 'utf8'));
  const previous = readSnapshot(values.snapshot);
  if (!previous) console.log('No stored texts from an earlier run: this run only stores them, changes show from the next run on.');
  const { snapshot, report } = await checkAll(programs, previous, {
    reviewed: !values['issue-open'], today: values.today, log: console.log,
    delay: Number(values.delay), timeout: Number(values.timeout), retryWait: Number(values['retry-wait']),
    maxMinutes: Number(values['max-minutes']),
  });
  if (values['out-snapshot']) writeFileSync(values['out-snapshot'], JSON.stringify(snapshot));
  if (values.report) writeFileSync(values.report, JSON.stringify(report, null, 1));
  const by = (...kinds) => report.findings.filter((f) => kinds.includes(f.kind)).length;
  console.log(`${report.counts.pages} pages on the list, ${report.unchecked.length} of them not or not fully checked: ${by('gone')} gone, ${by('moved', 'home')} moved, ${by('changed')} changed, `
    + `${by('blocked')} blocked, ${by('unreachable')} unreachable for two weeks, ${report.counts.new} new.`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(`ERROR    ${error.message}`); process.exitCode = 1; });
}
