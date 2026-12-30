import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkAll, collectPages, moveKind, readRetryAfter, readRobots, updateEntry } from '../scripts/check-pages.mjs';
import { forLog, plain, publish, quote, renderIssue } from '../scripts/page-issue.mjs';
import { compare, compareMinor, decode, readHtml } from '../scripts/page-text.mjs';

// A made-up university on 127.0.0.1. `week` decides what its pages say.
let week = 1;
let recovered = false;
let server: Server;
let slowServer: Server;
let base = '';
let slow = '';
let dir = '';
const agents = new Set<string>();
const methods = new Set<string>();
const visited: string[] = [];
let running = 0;
let mostAtOnce = 0;

const FILLER = '<p>This master programme teaches the methods of computer science in four semesters, with a thesis at the end.</p>'.repeat(3);
const page = (main: string, menu = '<li>Home</li>') => `<!doctype html><html><head><meta charset="utf-8"><title>Master</title>
  <script>var a = "<p>15 July</p>";</script></head><body><nav><ul>${menu}</ul></nav>
  <div class="cookie-banner"><div>We use cookies until ${week} May 2027</div></div>
  <main><h1>Master</h1>${FILLER}${main}<section class="news"><p>News of ${week} June 2027</p></section>
  <p>Last updated: ${week}.12.2026, 10:0${week}</p></main><footer>© 202${week} University</footer></body></html>`;

const html = (res: ServerResponse, body: string | Buffer, type = 'text/html; charset=utf-8', status = 200) => {
  res.writeHead(status, { 'content-type': type });
  res.end(body);
};
const go = (res: ServerResponse, to: string, status = 301) => { res.writeHead(status, { location: to }); res.end(); };

const routes: Record<string, (res: ServerResponse) => void> = {
  '/robots.txt': (res) => html(res, 'User-agent: *\nDisallow: /private/\n', 'text/plain'),
  '/': (res) => html(res, page('<p>Welcome</p>')),
  '/same': (res) => html(res, page('<p>Application deadline: 15 July 2027</p>')),
  '/deadline': (res) => html(res, page(`<table><tr><td>Winter</td><td>${week === 1 ? '15 July' : '31 May'} 2027</td></tr></table>`)),
  '/menu': (res) => html(res, page('<p>Tuition fee: 1500 €</p>', `<li>Menu ${week}</li><li>Apply by ${week} May</li>`)),
  '/broken': (res) => (week === 1 ? html(res, page('<p>Here</p>')) : html(res, 'gone', 'text/html', 404)),
  '/soft404': (res) => html(res, '<title>Seite nicht gefunden</title><p>Leider</p>'),
  '/moved': (res) => (week === 1 ? html(res, page('<p>Here</p>')) : go(res, '/new-place')),
  '/new-place': (res) => html(res, page('<p>Here</p>')),
  '/to-home': (res) => go(res, '/', 302),
  '/forbidden': (res) => html(res, 'no', 'text/html', 403),
  '/captcha': (res) => html(res, '<title>Just a moment...</title><p>Checking your browser</p>'),
  '/private/x': (res) => html(res, page('')),
  '/latin1': (res) => html(res, Buffer.from(
    `<html><body><main>${FILLER}<p>Bewerbungsfrist f\u00fcr das Wintersemester: ${week === 1 ? 15 : 1}. M\u00e4rz</p></main></body></html>`, 'latin1',
  ), 'text/html; charset=iso-8859-1'),
  '/huge': (res) => html(res, page(`<p>Deadline 15 July</p>${'<p>word word word</p>'.repeat(300_000)}<p>week ${week}</p>`)),
  '/rules.pdf': (res) => html(res, `%PDF-1.4 version ${week}`, 'application/pdf'),
  '/loop': (res) => go(res, '/loop?again', 302),
  '/evil': (res) => html(res, page(week === 1 ? '' : '<p>Fee 10 € `@octocat` &lt;img src=x&gt; [x](https://bad.example) &lt;/details&gt; #1</p>')),
};

const listen = (s: Server) => new Promise<string>((done) => {
  s.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${(s.address() as AddressInfo).port}`));
});

const program = (id: number, path: string, over = {}) => ({
  id, name: `Program ${id}`, university: 'Uni', url: base + path, portal_url: null, deadlines: [], tuition: [],
  semester_contribution: [], application_fee: [], ...over,
});

const run = (script: string, args: string[]) => new Promise<{ code: number | null; out: string }>((done) => {
  const child = spawn(process.execPath, [`scripts/${script}.mjs`, ...args]);
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => done({ code, out }));
});

const check = async (n: number, today: string, open = false) => {
  week = n;
  const result = await run('check-pages', [
    '--data', join(dir, 'programs.json'), '--snapshot', join(dir, 'snapshot.json'), '--out-snapshot', join(dir, 'snapshot.json'),
    '--report', join(dir, 'report.json'), '--today', today, '--delay', '1', '--retry-wait', '1', '--timeout', '700',
    ...(open ? ['--issue-open'] : []),
  ]);
  expect(result).toMatchObject({ code: 0 });
  return JSON.parse(readFileSync(join(dir, 'report.json'), 'utf8'));
};
type Found = { url: string; kind: string; [key: string]: unknown };
const paths = (report: { findings: Found[] }, ...kinds: string[]) =>
  report.findings.filter((f) => kinds.includes(f.kind)).map((f) => f.url.replace(base, '')).sort();

beforeAll(async () => {
  server = createServer((req, res) => {
    agents.add(req.headers['user-agent'] ?? '');
    methods.add(req.method ?? '');
    visited.push(req.url ?? '');
    running += 1;
    mostAtOnce = Math.max(mostAtOnce, running);
    res.on('close', () => { running -= 1; });
    (routes[(req.url ?? '').split('?')[0]] ?? ((r: ServerResponse) => html(r, 'no', 'text/html', 404)))(res);
  });
  slowServer = createServer((req, res) => { 
    if (req.url === '/robots.txt') html(res, '', 'text/plain', 404);
    else if (week > 1 && recovered) html(res, page(''));
  });
  base = await listen(server);
  slow = await listen(slowServer);
  dir = mkdtempSync(join(tmpdir(), 'check-pages-'));
  const list = ['/same', '/deadline', '/menu', '/broken', '/moved', '/forbidden', '/captcha', '/private/x', '/latin1', '/huge',
    '/rules.pdf', '/loop', '/evil', '/soft404', '/to-home'].map((path, i) => program(i + 1, path));
  list.push(program(99, '', { url: `${slow}/page` }));
  writeFileSync(join(dir, 'programs.json'), JSON.stringify({ programs: list }));
});

afterAll(() => {
  slowServer.closeAllConnections();
  server.close();
  slowServer.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('a trial over several weeks', () => {
  it('finds what was planted, and nothing else', async () => {
    const first = await check(1, '2027-01-04');
    expect(paths(first, 'changed', 'moved', 'unreachable')).toEqual([]);
    expect(paths(first, 'gone', 'home')).toEqual(['/soft404', '/to-home']);
    expect(paths(first, 'blocked')).toEqual(['/captcha', '/forbidden', '/private/x']);
    expect(first.counts).toMatchObject({ pages: 16, new: 16, waiting: 2, large: 1, files: 1 });

    const before = readFileSync(join(dir, 'programs.json'), 'utf8');
    const second = await check(2, '2027-01-11', true);
    expect(readFileSync(join(dir, 'programs.json'), 'utf8')).toBe(before);
    expect(paths(second, 'gone')).toEqual(['/broken', '/soft404']);
    expect(paths(second, 'moved')).toEqual(['/moved']);
    expect(paths(second, 'changed')).toEqual(['/deadline', '/evil', '/latin1', '/rules.pdf']);
    expect(second.findings.filter((f: Found) => f.kind === 'unreachable').map((f: Found) => f.reason).sort())
      .toEqual(['no answer within 1 s', 'redirects in a circle']);
    expect(second.findings.find((f: Found) => f.url.endsWith('/deadline') && f.kind === 'changed'))
      .toMatchObject({ rank: 1, removed: ['Winter 15 July 2027'], added: ['Winter 31 May 2027'], fresh: true });
    expect(second.findings.find((f: Found) => f.url.endsWith('/latin1')).added[0]).toContain('für das Wintersemester: 1. März');

    // The issue text of this week, printed only.
    const { code, out } = await run('page-issue', ['--report', join(dir, 'report.json'), '--dry-run']);
    expect(code).toBe(0);
    expect(out).toContain('DRY RUN');
    expect(out).toContain('## Pages that are gone (3)');
    expect(out).toContain('Before: `Winter 15 July 2027`');
    expect(out).toContain('## Blocked pages, please check by hand (3)');
    expect(out).not.toContain('@octocat');
    expect(out).toContain("`Fee 10 € '@\u200boctocat' <img src=x> [x](https://bad.example) </details> #1`");

    recovered = true;
    // The issue is still open: the change stays listed although the page is the same as last week.
    const third = await check(2, '2027-01-18', true);
    expect(paths(third, 'changed')).toEqual(paths(second, 'changed'));
    expect(third.findings.some((f: Found) => f.fresh)).toBe(false);

    // The issue was closed: changes and the redirect are accepted, the dead link is not.
    const fourth = await check(2, '2027-01-25');
    expect(paths(fourth, 'changed', 'moved')).toEqual([]);
    expect(fourth.counts.accepted).toBe(1);
    expect(paths(fourth, 'gone')).toEqual(['/broken', '/soft404']);
  }, 60_000);

  it('is polite', () => {
    expect([...methods]).toEqual(['GET']);
    expect([...agents]).toHaveLength(1);
    expect([...agents][0]).toMatch(/^StudienatlasPageCheck\/1\.0 /);
    expect(visited).not.toContain('/private/x');
    expect(mostAtOnce).toBe(1);
  });

  it('stores nothing when most pages cannot be reached', async () => {
    const data = join(dir, 'down.json');
    const out = join(dir, 'down-snapshot.json');
    writeFileSync(data, JSON.stringify({ programs: Array.from({ length: 10 }, (_, i) => program(i, '', { url: `http://127.0.0.1:9/${i}` })) }));
    const result = await run('check-pages', ['--data', data, '--out-snapshot', out, '--delay', '0', '--retry-wait', '0']);
    expect(result.code).toBe(1);
    expect(result.out).toContain('Nothing was stored');
    expect(existsSync(out)).toBe(false);
  });
});

describe('reading pages', () => {
  const lines = (body: string) => readHtml(`<main>${FILLER}${body}</main>`).content.lines;

  it.each([
    'Application deadline', 'Bewerbungsfrist', 'Ends on 15.07.', 'By July 15, 2027', 'Bis 1. März', 'Costs 1.500 €', 'EUR 75',
    '15th of January', '2027-05-31', 'Semesterbeitrag',
  ])('keeps the line "%s"', (line) => expect(lines(`<p>${line}</p>`).join()).toContain(line));

  it('keeps the label of a short date and drops dates of access', () => {
    expect(lines('<dt>Winter</dt><dd>15 July</dd><p>Stand: 01.12.2026</p><p>Zuletzt ge&auml;ndert am 3. Mai 2026</p>'))
      .toEqual(['Winter > 15 July']);
  });

  it('does not lose content to class names, missing end tags or a page wrapped in a menu class', () => {
    expect(readHtml(`<body class="has-nav"><div class="with-menu">${FILLER}<p>Deadline 1 May</p></div>`).content.lines).toEqual(['Deadline 1 May']);
    expect(readHtml(`<nav><ul><li>Menu<main>${FILLER}<p>Deadline 1 May</p></main>`).content.lines).toEqual(['Deadline 1 May']);
    expect(readHtml(`<div class="nav">${FILLER}<p>Deadline 1 May</p></div>`).content.lines).toEqual(['Deadline 1 May']);
    expect(readHtml(`<div id="social-sciences">${FILLER}<p>Deadline 1 May</p></div>`).content.lines).toEqual(['Deadline 1 May']);
  });

  describe('boxes with a misleading class name inside <main>', () => {
    const text = (box: string, around = FILLER) => readHtml(`<main>${around}${box}</main>`).text;
    const menu = '<ul><li><a href="/a">Home</a></li><li><a href="/b">Apply by 3 May</a></li><li>Programme</li></ul>';

    it.each([
      ['a short deadline', '<div class="nav-content"><p>Deadline: 15 July</p></div>', '15 July'],
      ['a deadline with entities', '<div class="nav-content"><p>15&nbsp;July</p></div>', '15 July'],
      ['text without a date', '<div id="tab-menu"><p>Applications for the winter semester are closed now.</p></div>', 'closed now'],
      ['a deadline beside many links', `<div class="nav-content">${menu.repeat(5)}<div><p>Deadline: 15 July</p></div></div>`, '15 July'],
      ['nested boxes', '<div class="nav"><div class="nav-content"><div>x</div><p>Deadline: 15 July</p></div></div>', '15 July'],
      ['a forgotten end tag', '<div class="nav-content"><div><p>Deadline: 15 July</p></div>', '15 July'],
      ['an article with the title', '<div class="news-single"><h1>Master</h1><p>Deadline: 15 July</p></div>', '15 July'],
      ['most of the text', `<div class="aktuelles">${FILLER.repeat(2)}<p>Deadline: 15 July</p></div>`, '15 July'],
      ['most of the text, two boxes deep', `<div class="news"><div class="news-body">${FILLER.repeat(2)}<p>15 July</p></div></div>`, '15 July'],
    ])('keeps %s', (_, box, wanted) => expect(text(box)).toContain(wanted));

    it('keeps the only text there is', () => {
      expect(text(`<div class="cookie-wrapper">${FILLER}<p>Deadline: 15 July</p></div>`, '')).toContain('15 July');
    });

    it.each([
      ['a menu', `<div class="nav-content">${menu}</div>`],
      ['a menu in a list', '<ul class="submenu"><li><a href="/b">Apply by 3 May</a></li></ul>'],
      ['a real nav', '<nav><p>Apply by 3 May</p></nav>'],
      ['a menu inside kept text', `<div class="nav-content"><p>Deadline: 15 July</p><div class="submenu">${menu}</div></div>`],
      ['a news box', '<div class="news"><p>Talk on 3 May</p></div>'],
      ['a cookie box', '<div class="cookie-banner"><p>Stored until 3 May</p></div>'],
    ])('leaves out %s', (_, box) => expect(text(`${box}<p>After</p>`)).toMatch(/end\.\n(?:Deadline: 15 July\n)?After$/));

    it('does not let a side menu replace the text of a page without <main>', () => {
      const { text: all } = readHtml(`<div>${FILLER}<p>Deadline: 15 July</p></div><aside><div class="submenu">${menu.repeat(10)}</div></aside>`);
      expect(all).toContain('15 July');
      expect(all).not.toContain('3 May');
    });
  });

  it('sees an amount whose currency stands only in the heading', () => {
    const of = (body: string) => readHtml(`<main>${FILLER}${body}</main>`).content;
    const table = (n: number) => of(`<table><tr><th>Group</th><th>Fee 2026/27 (EUR)</th></tr><tr><td>EU</td><td>0</td></tr><tr><td>Non-EU</td><td>${n}</td></tr></table>`);
    expect(compare(table(1500), table(3000))).toMatchObject({
      rank: 1, removed: ['Group Fee 2026/27 (EUR) > Non-EU 1500'], added: ['Group Fee 2026/27 (EUR) > Non-EU 3000'],
    });
    const list = (n: number) => of(`<dl><dt>Amount in EUR</dt><dd>${n}</dd></dl>`);
    expect(compare(list(1500), list(3000)).rank).toBe(1);
  });

  it('sees changes after the first 300 lines, and no false ones', () => {
    const of = (last: string, extra = '') => readHtml(`<main>${extra}${Array.from({ length: 400 }, (_, i) =>
      `<p>Programme number ${i} of this university: apply by 1 May</p>`).join('')}<p>${last}</p></main>`).content;
    expect(of('x').lines).toHaveLength(300);
    expect(compare(of('Last: 15 July'), of('Last: 31 May'))).toEqual({ rank: 1, removed: [], added: [], hidden: 2 });
    expect(compare(of('Last: 15 July'), of('Last: 15 July', '<p>New: 2 May</p>')))
      .toEqual({ rank: 1, removed: [], added: ['New: 2 May'], hidden: 0 });
  });

  it('reads encodings', () => {
    const bytes = (text: string, code: BufferEncoding) => new Uint8Array(Buffer.from(text, code));
    expect(decode(bytes('Gebühr', 'utf8'))).toBe('Gebühr');
    expect(decode(bytes('Gebühr', 'latin1'))).toBe('Gebühr');
    expect(decode(bytes('<meta charset="iso-8859-1">Gebühr', 'latin1'))).toContain('Gebühr');
  });

  it('stays fast on broken HTML', () => {
    const start = performance.now();
    for (const part of ['<div class="nav">', '<div class="nav">€ > ', '<div class="nav"><ul class="menu"></div>', '<table>(EUR) 1 > ']) {
      readHtml(`<main>${part.repeat(50_000)}`);
    }
    for (const part of ['1', '1,', 'Stand 1.1. ', 'updated by a ', '3 days ', '<h2>', '<button>', '<nav>', '<header>', '<a b="', '<div ', '<', "<a '", '<!-', '<title>', '&', '1. ', '<a ' + ' '.repeat(50)]) readHtml(part.repeat(100_000));
    // About 3 s alone and 10 s on a busy computer. Text that is read again for every tag would take minutes.
    expect(performance.now() - start).toBeLessThan(25_000);
  }, 30_000);

  it('ranks changes', () => {
    const of = (body: string) => readHtml(`<main>${FILLER}${body}</main>`).content;
    expect(compare(of('<p>Deadline 1 May</p>'), of('<p>Deadline 2 May</p>')).rank).toBe(1);
    expect(compare(of(''), of('<p>The deadline is over</p>')).rank).toBe(2);
    expect(compare(of('<p>Hello</p>'), of('<p>Hi</p>')).rank).toBe(3);
  });
});

// Second round: the main text and the lines about deadlines and fees are two things.
describe('a deadline or fee outside the main text', () => {
  const of = (html: string) => readHtml(html).content;
  const inMain = (box: string) => `<main><h1>Master</h1>${FILLER}${box}<p>After</p></main>`;
  const beside = (box: string) => `<main><h1>Master</h1>${FILLER}</main>${box}`;
  const noMain = (box: string) => `<div><h1>Master</h1>${FILLER}</div>${box}`;

  it.each<[string, (date: string) => string]>([
    ['a page without <main>, content_menu', (d) => noMain(`<div class="content_menu"><p>Application deadline: ${d}</p></div>`)],
    ['content_menu with the label in its own line', (d) => noMain(`<div class="content_menu"><h3>Bewerbungsfrist</h3><p>${d}</p></div>`)],
    ['a news box', (d) => inMain(`<div class="news"><p>Apply by ${d}</p></div>`)],
    ['block-aktuelles', (d) => inMain(`<div class="block-aktuelles"><h3>Bewerbungsfrist</h3><p>Wintersemester</p><p>${d}</p></div>`)],
    ['share-info', (d) => inMain(`<div class="share-info"><p>Deadline: ${d}</p></div>`)],
    ['a box whose label stands before it', (d) => inMain(`<h2>Application deadline</h2><div class="news"><p>Winter</p><p>${d}</p></div>`)],
    ['a box with the label below the date', (d) => inMain(`<div class="news"><p>${d}</p><p>Application deadline</p></div>`)],
    ['a cookie box', (d) => inMain(`<div class="cookie-info"><p>Apply by ${d}</p></div>`)],
    ['an accordion button', (d) => inMain(`<h2>Dates</h2><button>Winter: ${d}</button><div>Details</div>`)],
    ['a button on a page without <main>', (d) => noMain(`<button><span>Application deadline</span> <span>${d}</span></button>`)],
    ['a section beside <main>', (d) => beside(`<section><h2>Deadlines</h2><p>EU</p><p>a</p><p>b</p><p>c</p><p>d</p><p>${d}</p></section>`)],
    ['a table beside <main>', (d) => beside(`<table><tr><th>Application deadline</th></tr>${'<tr><td>x</td></tr>'.repeat(9)}<tr><td>AI</td><td>${d}</td></tr></table>`)],
    ['a semester beside <main>', (d) => beside(`<div>Winter semester: ${d}</div>`)],
    ['the page header', (d) => `<header><p>Apply by ${d}</p><nav>Menu</nav></header>${beside('')}`],
    ['a header with role banner', (d) => `<div role="banner"><p>Apply by ${d}</p></div>${beside('')}`],
    ['a dialog', (d) => inMain(`<dialog><p>Apply by ${d}</p></dialog>`)],
    ['a footer inside an article', (d) => inMain(`<article><footer>Apply by ${d}</footer></article>`)],
    ['a nav that is never closed', (d) => `<div>${FILLER}</div><nav><ul><li>Menu</li></ul><p>Apply by ${d}</p>`],
  ])('is compared in %s', (_, html) => {
    const diff = compare(of(html('15 July 2027')), of(html('31 May 2027')));
    expect(diff.rank).toBe(1);
    expect(diff.removed.join()).toContain('15 July 2027');
    expect(diff.added.join()).toContain('31 May 2027');
    expect(of(html('15 July 2027')).hash).not.toBe(of(html('31 May 2027')).hash);
  });

  it.each<[string, (fee: string) => string]>([
    ['a news box', (f) => inMain(`<div class="news"><p>Costs ${f} €</p></div>`)],
    ['a section beside <main>', (f) => beside(`<section>${f} €</section>`)],
    ['a table beside <main>', (f) => beside(`<table><tr><th>Fee (EUR)</th></tr><tr><td>Non-EU</td><td>${f}</td></tr></table>`)],
  ])('is compared as a fee in %s', (_, html) => expect(compare(of(html('1500')), of(html('3000'))).rank).toBe(1));

  it.each<[string, (n: number) => string]>([
    ['a menu', (n) => `<nav><p>Apply by ${n} May</p></nav>${beside('')}`],
    ['the page footer', (n) => beside(`<footer>Apply by ${n} May</footer>`)],
    ['news without a deadline', (n) => inMain(`<p>Application deadline: 15 July</p><div class="news"><p>Talk on ${n} May</p></div>`)],
    ['events beside <main>', (n) => beside(`<div><p>Talk on ${n} May</p></div>`)],
  ])('stays quiet about %s', (_, html) => expect(of(html(1)).hash).toBe(of(html(2)).hash));
});

describe('parts that change every week', () => {
  const TODAY = ['2027-01-04', '2027-01-11', '2027-01-18'];
  /** Three weeks with every issue closed in between. Returns the findings of weeks two and three. */
  const weeks = async (answer: (n: number, path: string, res: ServerResponse) => void) => {
    let n = 0;
    const own = createServer((req, res) => {
      if (req.url === '/robots.txt') html(res, '', 'text/plain', 404);
      else answer(n, req.url ?? '', res);
    });
    const url = await listen(own);
    const found: Found[][] = [];
    try {
      let snapshot = null;
      for (n = 0; n < 3; n += 1) {
        const result = await checkAll([program(1, '', { url: `${url}/a` })], snapshot, { reviewed: true, today: TODAY[n], delay: 0, retryWait: 0 });
        snapshot = result.snapshot;
        found.push(result.report.findings);
      }
    } finally { own.closeAllConnections(); own.close(); }
    return found;
  };
  const main = (body: string) => `<main><h1>Master</h1>${FILLER}${body}</main>`;

  const noise: [string, (n: number) => string][] = [
    ['views', (n) => `${1200 + n} views`],
    ['views with a comma', (n) => `Page views: 1,20${n}`],
    ['German views', (n) => `Aufrufe: 1.20${n}`],
    ['times read', (n) => `Viewed ${n + 5} times`],
    ['a countdown', (n) => `Closes in ${23 - 7 * n} days`],
    ['a German countdown', (n) => `Die Bewerbungsfrist endet in ${23 - 7 * n} Tagen`],
    ['days left', (n) => `Only ${23 - 7 * n} days left`],
    ['days until', (n) => `${23 - 7 * n} days until the deadline`],
    ['last updated', (n) => `Last updated: Monday, ${4 + 7 * n} January 2027`],
    ['updated by', (n) => `Last updated by the web team on ${4 + 7 * n} January 2027`],
    ['updated', (n) => `Updated: ${4 + 7 * n} January 2027`],
    ['updated in German', (n) => `Aktualisiert am ${4 + 7 * n}. Januar 2027`],
    ['updated days ago', (n) => `Last updated ${n + 2} days ago`],
    ['the current date', (n) => `Monday, ${4 + 7 * n} January 2027`],
    ['the current date in German', (n) => `Montag, ${String(4 + 7 * n).padStart(2, '0')}.01.2027, 10:0${n} Uhr`],
    ['weeks left', (n) => `Applications close in ${6 - n} weeks`],
    ['weeks ago', (n) => `Posted ${2 + n} weeks ago`],
    ['page generated', (n) => `Page generated on ${4 + 7 * n} January 2027`],
    ['changed on, in German', (n) => `Letzte Änderung am: ${4 + 7 * n}.01.2027`],
    ['as of', (n) => `As of: ${4 + 7 * n} January 2027`],
    ['a short year', (n) => `${4 + 7 * n}.01.27`],
    ['no year', (n) => `Monday, ${4 + 7 * n} January`],
    ['the date with a label', (n) => `Today: January ${4 + 7 * n}, 2027`],
  ];

  it.each(noise)('is quiet about %s', async (_, line) => {
    const found = await weeks((n, __, res) => html(res, main(`<p>Apply by 15 July 2027</p><p>${line(n)}</p>`)));
    expect(found).toEqual([[], [], []]);
  });

  it.each(noise)('still sees a new deadline beside %s', async (_, line) => {
    for (const join of ['</p><p>', '. ', ' ']) {
      const found = await weeks((n, __, res) => html(res, main(`<p>Apply by ${n < 2 ? '15 July' : '31 May'} 2027${join}${line(n)}</p>`)));
      expect(found[2]).toMatchObject([{ kind: 'changed', rank: 1 }]);
      const after = await weeks((n, __, res) => html(res, main(`<p>${line(n)}${join}Apply by ${n < 2 ? '15 July' : '31 May'} 2027</p>`)));
      expect(after[2]).toMatchObject([{ kind: 'changed', rank: 1 }]);
    }
  });

  it.each([
    ['Deadline updated: 15 July 2027', 'Deadline updated: 31 May 2027'],
    ['Application deadline, last changed: 15 July 2027', 'Application deadline, last changed: 31 May 2027'],
    ['The portal can be accessed on 15 July 2027', 'The portal can be accessed on 31 May 2027'],
    ['Apply by 15 July 2027 views', 'Apply by 15 July 2028 views'],
    ['Visitors: 75 €', 'Visitors: 95 €'],
    ['Send the documents within 14 days', 'Send the documents within 7 days'],
    ['</p><h3>Deadline</h3><p>15 July 2027', '</p><h3>Deadline</h3><p>4 January 2027'],
  ])('does not take "%s" for noise', (from, to) => {
    const of = (line: string) => readHtml(main(`<p>${line}</p>`), '2027-01-04').content;
    expect(of(from).hash).not.toBe(of(to).hash);
  });

  it.each([
    ['below a heading', (d: string) => `<h2>Application deadline</h2><p>Updated: ${d}</p>`],
    ['below a German heading', (d: string) => `<h2>Bewerbungsfristen</h2><dl><dt>Wintersemester</dt><dd>Aktualisiert: ${d}</dd></dl>`],
    ['in a table', (d: string) => `<table><tr><th>Bewerbungsfrist</th></tr><tr><td>Stand ${d}</td></tr></table>`],
    ['far below a heading', (d: string) => `<h2>Deadlines</h2><p>EU</p><p>15 July</p><p>a</p><p>b</p><p>c</p><p>Others</p><p>${d}</p>`],
  ])('keeps a deadline that looks like a printed date, %s', (_, body) => {
    const of = (d: string) => readHtml(main(body(d)), '2027-05-31').content;
    expect(compare(of('31 May 2027'), of('15 April 2027')).rank).toBe(1);
    expect(compare(readHtml(main(body('31 May 2027')), '2027-05-24').content, of('31 May 2027')).rank).toBe(3);
  });

  it.each([
    ['15.07', '31.05'], ['15/07', '31/05'], ['15-07-2027', '31-05-2027'], ['mid-July', 'end of May'], ['Mitte Juli', 'Ende Mai'],
    ['</p><p>15</p><p>July', '</p><p>31</p><p>May'],
  ])('sees the change from "%s" to "%s" beside the main text', (from, to) => {
    const of = (d: string) => readHtml(`<div class="news"><p>Application deadline: ${d}</p></div>${main('')}`).content;
    expect(compare(of(from), of(to)).rank).toBeLessThan(3);
  });

  it('lists other changed dates apart, without an issue', async () => {
    let n = 0;
    const own = createServer((req, res) => html(res, `${main('')}<div class="news"><p>Talk until ${4 + n} May</p></div>`));
    const url = await listen(own);
    try {
      const run = (old: unknown, today: string) => checkAll([program(1, '', { url })], old, { reviewed: true, today, delay: 0, retryWait: 0 });
      const { snapshot } = await run(null, TODAY[0]);
      n = 1;
      const { report } = await run(snapshot, TODAY[1]);
      expect(report.findings).toEqual([]);
      expect(report.minor).toMatchObject([{ removed: ['Talk until 4 May'], added: ['Talk until 5 May'] }]);
      const issue = renderIssue(report);
      expect(issue.needed).toBe(false);
      expect(issue.body).toContain('Dates that changed but are probably no deadline (1)');
      expect(issue.body).toContain('Talk until 5 May');
    } finally { own.closeAllConnections(); own.close(); }
  });

  it.each([
    'Bewerbungsfrist verlängert! Aktualisiert: ',
    'The application period for winter is open as of ',
    'Tuition fees of 1,500 € apply as of ',
    'Last updated: ',
  ])('never drops a changed date without a word: "%s"', (line) => {
    const of = (d: string) => readHtml(main(`<p>${line}${d}</p>`), '2027-01-04').content;
    const [a, b] = [of('31 May 2027'), of('15 June 2027')];
    expect([...a.lines, ...a.minor].join()).toContain('31 May 2027');
    expect([...b.lines, ...b.minor].join()).toContain('15 June 2027');
  });

  it('does not lose a deadline that is today', () => {
    expect(readHtml(main('<h3>Deadline</h3><p>4 January 2027</p>'), '2027-01-04').content.lines).toContain('Deadline > 4 January 2027');
  });

  it.each([
    ['a session id in the path', (n: number) => `/x;jsessionid=A${n}F.node${n}`],
    ['another session id', (n: number) => `/x;sid=${n}?a=1`],
    ['an ASP session', (n: number) => `/(S(abc${n}))/x`],
    ['a session id in the query', (n: number) => `/x?PHPSESSID=${n}&id=5`],
    ['tracking values', (n: number) => `/x?utm_source=${n}&gclid=${n}`],
  ])('reports a redirect with %s once', async (_, to) => {
    const found = await weeks((n, path, res) => (path === '/a' ? go(res, to(n), 302) : html(res, main('<p>Apply by 15 July 2027</p>'))));
    expect(found[0]).toMatchObject([{ kind: 'moved' }]);
    expect(found[0][0].target).not.toMatch(/A0F|sid=|abc0|PHPSESSID|utm_|gclid/i);
    expect(found.slice(1)).toEqual([[], []]);
  });

  it('is quiet when the address only gets a session id, and reports a really new address', async () => {
    const same = await weeks((n, path, res) => (path === '/a' ? go(res, `/a;jsessionid=${n}`, 302) : html(res, main(''))));
    expect(same).toEqual([[], [], []]);
    const other = await weeks((n, path, res) => (path === '/a' ? go(res, `/${n < 2 ? 'x' : 'y'};jsessionid=${n}`, 302) : html(res, main(''))));
    expect(other.map((f) => f.length)).toEqual([1, 0, 1]);
  });
});

describe('pages that were not checked', () => {
  const options = { reviewed: true, delay: 0, retryWait: 0 };
  const serve = async (answer: (path: string, res: ServerResponse) => void, use: (url: string, seen: string[]) => Promise<void>) => {
    const seen: string[] = [];
    const own = createServer((req, res) => {
      if (req.url === '/robots.txt') { html(res, '', 'text/plain', 404); return; }
      seen.push(req.url ?? '');
      answer(req.url ?? '', res);
    });
    try { await use(await listen(own), seen); } finally { own.closeAllConnections(); own.close(); }
  };
  const at = (url: string) => program(1, '', { url });

  it('reads Retry-After', () => {
    const now = Date.parse('2027-01-04T10:00:00Z');
    expect(readRetryAfter('120', now)).toBe(120_000);
    expect(readRetryAfter('Mon, 04 Jan 2027 10:05:00 GMT', now)).toBe(300_000);
    for (const bad of [null, '', 'soon', '-5', '0', 'Mon, 04 Jan 2027 09:00:00 GMT']) expect(readRetryAfter(bad, now)).toBe(0);
  });

  it.each([429, 503])('does not ask again when the server wants a long pause (%i)', async (status) => {
    await serve((_, res) => { res.writeHead(status, { 'retry-after': '3600' }); res.end(); }, async (url, seen) => {
      const { report } = await checkAll([at(`${url}/a`), at(`${url}/b`)], null, { ...options, today: '2027-01-04' });
      expect(seen).toEqual(['/a']);
      expect(report.findings).toEqual([]);
      expect(report.unchecked.map((u: { reason: string }) => u.reason)).toEqual(Array(2).fill('the server asks to wait 60 minutes'));
    });
  });

  it('waits as long as asked when the pause is short', async () => {
    const times: number[] = [];
    await serve((_, res) => {
      times.push(performance.now());
      if (times.length > 1) { html(res, page('')); return; }
      res.writeHead(429, { 'retry-after': '1' });
      res.end();
    }, async (url) => {
      const { report } = await checkAll([at(`${url}/a`)], null, { ...options, today: '2027-01-04' });
      expect(times[1] - times[0]).toBeGreaterThan(950);
      expect(report.unchecked).toEqual([]);
    });
  });

  it('lists long and short pages every week', async () => {
    const big = page('<p>word word word</p>'.repeat(300_000));
    await serve((path, res) => html(res, path === '/big' ? big : '<p>Loading</p>'), async (url) => {
      const programs = [at(`${url}/big`), at(`${url}/short`)];
      const { snapshot } = await checkAll(programs, null, { ...options, today: '2027-01-04' });
      const { report } = await checkAll(programs, snapshot, { ...options, today: '2027-01-11' });
      expect(report.findings).toEqual([]);
      expect(report.unchecked.map((u: { reason: string }) => u.reason)).toEqual([
        'larger than 5 MB, only the first part was compared', 'too short to judge, its text is probably built in the browser',
      ]);
      const { body, needed } = renderIssue(report);
      expect(needed).toBe(false);
      expect(body).toContain('**2 pages were not or not fully checked**');
      expect(body).toContain('## Not checked (2)');
      expect(body).toContain(`${url}/short>: too short to judge`);
    });
  });

  it('still reports a changed deadline on a very short page', () => {
    const of = (body: string) => readHtml(`<main>${body}</main>`).content;
    const week2 = (from: string, to: string) => updateEntry({ base: of(from) }, { status: 'ok', content: of(to) }, { reviewed: false, today: '2027-01-11' });
    expect(week2('<p>Deadline 15 July</p>', '<p>Deadline 31 May</p>').seen).toBeDefined();
    expect(week2('<p>Loading</p>', '<p>Please wait</p>').seen).toBeUndefined();
  });
});

describe('addresses', () => {
  it('lists every page once with its programs', () => {
    const url = 'https://uni.example/a';
    const pages = collectPages([
      program(1, '', { url: `${url}#top`, deadlines: [{ source_url: url }], tuition: [{ source_url: null }] }),
      program(2, '', { url: null, application_fee: [{ source_url: url }] }),
    ]);
    expect(pages).toHaveLength(1);
    expect(pages[0].programs.map((p: { id: number; uses: string[] }) => [p.id, p.uses]))
      .toEqual([[1, ['program page', 'deadline']], [2, ['fee']]]);
  });

  it.each([
    ['http://uni.example/a', 'https://www.uni.example/a/', null],
    ['https://uni.example/a?x=1', 'https://uni.example/en/a/index.html', null],
    ['https://uni.example/a', 'https://uni.example/b', 'moved'],
    ['https://uni.example/de/a', 'https://uni.example/en/a', 'moved'],
    ['https://uni.example/a', 'https://other.example/a', 'moved'],
    ['https://uni.example/a', 'https://uni.example/en/', 'home'],
    ['https://uni.example/', 'https://uni.example/en/', null],
  ])('%s to %s is %s', (from, to, kind) => expect(moveKind(from, to)).toBe(kind));

  it('follows robots.txt', () => {
    const robots = readRobots('User-agent: a\nUser-agent: *\nCrawl-delay: 5\nDisallow: /x\nAllow: /x/open\nDisallow: /*.pdf$\n\nUser-agent: b\nDisallow: /');
    const ok = (path: string) => robots.allowed(`https://uni.example${path}`);
    expect(['/', '/x/1', '/x/open/1', '/a.pdf', '/a.pdf?1'].map(ok)).toEqual([true, false, true, false, true]);
    expect(robots.delay).toBe(5000);
    expect(readRobots('User-agent: *\nDisallow:\n\nUser-agent: StudienatlasPageCheck\nDisallow: /').allowed('https://a.example/')).toBe(false);
  });
});

describe('the issue', () => {
  const finding = (over = {}) => ({
    url: 'https://uni.example/a', programs: [{ id: 1, name: 'AI', university: 'Uni', uses: ['deadline'] }],
    kind: 'gone', reason: 'answers 404', since: '2027-01-04', news: true, fresh: true, known: false, ...over,
  });
  const report = (findings: unknown[], over = {}) => ({ checked_on: '2027-01-11', compared_with: '2027-01-04', new_rules: false, findings, counts: {}, ...over });
  const fake = (open: unknown[]) => {
    const calls: string[] = [];
    const call = async (method: string, path: string) => {
      calls.push(`${method} ${path.split('?')[0]}`);
      return method === 'GET' ? open : { number: 7 };
    };
    return { calls, call };
  };

  it('creates one, updates it, or stays quiet', async () => {
    const none = fake([]);
    await publish(none.call, report([finding()]));
    expect(none.calls).toEqual(['GET /issues', 'POST /labels', 'POST /issues']);
    const quiet = fake([]);
    await publish(quiet.call, report([finding({ kind: 'blocked', news: false })]));
    expect(quiet.calls).toEqual(['GET /issues']);
    const open = fake([{ number: 3, pull_request: {} }, { number: 4, body: 'old' }]);
    await publish(open.call, report([finding()]));
    expect(open.calls).toEqual(['GET /issues', 'PATCH /issues/4', 'POST /issues/4/comments']);
    const lost = fake([{ number: 4, body: 'old' }]);
    await publish(lost.call, report([], { compared_with: null }));
    expect(lost.calls).toEqual(['GET /issues', 'POST /issues/4/comments', 'PATCH /issues/4']);
  });

  it('never says that no date or fee changed', () => {
    const { body } = renderIssue(report([finding({ kind: 'changed', rank: 3, removed: [], added: [] })]));
    expect(body).toContain('It can miss one');
    expect(body).not.toMatch(/no line with/i);
    expect(renderIssue(report([finding({ kind: 'changed', rank: 1, removed: [], added: [], hidden: 2 })])).body)
      .toContain('cannot be shown here: 2.');
  });

  it('prints nothing that GitHub Actions reads as a command', async () => {
    const path = join(dir, 'commands.json');
    writeFileSync(path, JSON.stringify(report([finding({
      kind: 'changed', rank: 1, removed: ['##[command]rm 1 May'], added: ['::set-output name=a::1 May', '###[error]x'],
    })])));
    const { out } = await run('page-issue', ['--report', path, '--dry-run']);
    expect(out).toContain('## [command]rm 1 May');
    expect(out).not.toContain('##[');
    expect(forLog('a\n::error::b\r  ::warning::c\n:::d')).toBe('a\n: :error::b\r  : :warning::c\n: ::d');
  });

  it('makes foreign text harmless and stays below the size limit', () => {
    expect(quote('a`b\n\n# @x \u202e<!-- ')).toBe("`a'b # @\u200bx <!--`");
    expect(plain('<b> [a](b) @x')).toBe('\\<b\\> \\[a\\]\\(b\\) @\u200bx');
    const line = `Fee 5 € ${'x'.repeat(390)}`;
    const many = Array.from({ length: 700 }, () => finding({ kind: 'changed', rank: 1, removed: Array(9).fill(line), added: [line] }));
    const { body } = renderIssue(report(many));
    expect(body.length).toBeLessThan(62_000);
    expect(body).toContain('more findings do not fit here');
  });
});

describe('nothing about a deadline or fee vanishes without a word', () => {
  const words = 'The programme teaches methods of computer science in lectures and projects. '.repeat(6);
  const side = (html: string) => `<main><h1>Master</h1><p>${words}</p></main><div class="facts">${html}</div>`;
  const main = (html: string) => `<main><h1>Master</h1><p>${words}</p>${html}</main>`;
  const events = Array.from({ length: 320 }, (_, i) => `<p>Talk ${i}: ${(i % 28) + 1} March 2027</p>`).join('');
  const long = 'This sentence about the building and its rooms goes on '.repeat(8);

  /** Both ways a change can be reported. */
  const seen = (before: string, after: string) => {
    const [a, b] = [before, after].map((html) => readHtml(html, '2027-01-04').content);
    const list = compareMinor(a.minor, b.minor);
    return { key: a.hash !== b.hash, minor: [...list.removed, ...list.added] };
  };

  it.each([
    ['a fee without a currency', side('<p>Tuition fee: 1,500 per semester</p>'), '1,500', '3,000'],
    ['a currency in brackets', side('<p>Tuition fee per semester: 1,500 (EUR)</p>'), '1,500', '3,000'],
    ['15-Jul-2027', side('<p>Application deadline: 15-Jul-2027</p>'), '15-Jul', '31-May'],
    ['a raised "th"', side('<p>Application deadline: 15 <sup>th</sup> July</p>'), '15 <sup>th</sup> July', '31 <sup>st</sup> May'],
    ['July, 15', side('<p>Application deadline: July, 15</p>'), 'July', 'May'],
    ['a period', side('<p>Bewerbungsschluss: 6 Wochen vor Semesterbeginn</p>'), '6', '8'],
    ['a fee beside the word visitors', main('<p>Tuition fee (EUR) for visitors: 150</p>'), '150', '300'],
    ['Einsendeschluss', side('<p>Einsendeschluss: 15 July 2027</p>'), '15 July', '31 May'],
    ['Due date', side('<p>Due date for documents: 15 July 2027</p>'), '15 July', '31 May'],
    ['Anmeldeschluss with an update word', main('<p>Anmeldeschluss (aktualisiert: 15. Juli 2027)</p>'), '15. Juli', '31. Mai'],
    ['a deadline after 320 events', side(`${events}<p>Einsendeschluss: 15 July 2027</p>`), '15 July', '31 May'],
    ['text after an empty comment', `${main('<!--><p>Deadline: 15 July 2027</p><!-- x -->')}`, '15 July', '31 May'],
  ])('is a finding: %s', (_, html, old, now) => {
    expect(seen(html, html.replace(old, now)).key).toBe(true);
    expect(seen(html, html)).toEqual({ key: false, minor: [] });
  });

  it.each([
    ['a period like a countdown', main('<p>Bewerbungsfrist: 3 Monate bis Semesterbeginn</p>'), '3 Monate', '5 Monate'],
    ['a date late in a long line', main(`<p>${long}Page updated: 15 July 2027</p>`), '15 July', '31 May'],
    ['a repeated date', side('<p>Round 1</p><p>Until 15 July</p><p>Round 2</p><p>Until 15 July.</p><p>Round 3</p><p>Until 1 June</p>'), '15 July.', '1 June'],
    ['swapped dates', side('<p>Group A</p><p>Until 15 July</p><p>Group B</p><p>Until 1 June</p>'), '15 July</p><p>Group B</p><p>Until 1 June', '1 June</p><p>Group B</p><p>Until 15 July'],
    ['the footer of a section', `<section><p>${words}</p><footer>Application deadline: 15 July 2027</footer></section>`, '15 July', '31 May'],
    ['a menu, label and date apart', `<nav><p>Application deadline</p><p>15 July 2027</p></nav>${main('')}`, '15 July', '31 May'],
    ['the last of 2,100 dates', side(`${events.repeat(7)}<p>Until 15 July</p>`), '15 July', '1 June'],
  ])('is at least listed: %s', (_, html, old, now) => {
    const { key, minor } = seen(html, html.replace(old, now));
    expect(key || minor.length > 0).toBe(true);
    if (!key) expect(new Set(minor).size).toBeGreaterThan(1);
    expect(seen(html, html)).toEqual({ key: false, minor: [] });
  });

  // Every wording in every place of a page: a change has to be a finding, or at least be listed.
  const places: Record<string, (html: string) => string> = {
    main, 'a facts box': side,
    'the page header': (html) => `<header class="hero">${html}</header>${main('')}`,
    'a news box': (html) => main(`<div class="news">${html}</div>`),
    'a side box': (html) => `${main('')}<aside>${html}</aside>`,
    'the footer': (html) => `${main('')}<footer>${html}</footer>`,
    'the menu': (html) => `<nav>${html}</nav>${main('')}`,
  };
  const wordings: [before: string, after: string][] = [
    ['<p>Bewerbungszeitraum: Mai bis Juli</p>', '<p>Bewerbungszeitraum: April bis Juni</p>'],
    ['<p>Application deadline: July</p>', '<p>Application deadline: May</p>'],
    ['<p>Applications close on 15 July 2027.</p>', '<p>Applications close on 31 May 2027.</p>'],
    ['<p>Bewerbung bis 15. Juli 2027</p>', '<p>Bewerbung bis 31. Mai 2027</p>'],
    ['<p>Costs per semester: 1,500 €</p>', '<p>Costs per semester: 3,000 €</p>'],
    ['<h3>Tuition fees</h3><p>1,500 per semester</p>', '<h3>Tuition fees</h3><p>3,000 per semester</p>'],
    ['<dl><dt>Semesterbeitrag</dt><dd>312,50</dd></dl>', '<dl><dt>Semesterbeitrag</dt><dd>342,50</dd></dl>'],
    ['<p>Bewerbungsfrist: 3 Monate bis Semesterbeginn</p>', '<p>Bewerbungsfrist: 5 Monate bis Semesterbeginn</p>'],
    ['<p>Fee for visitors: 150 per semester</p>', '<p>Fee for visitors: 300 per semester</p>'],
    ['<dl><dt>Bewerbungsfrist</dt><dd>sechs Wochen vor Semesterbeginn</dd></dl>', '<dl><dt>Bewerbungsfrist</dt><dd>acht Wochen vor Semesterbeginn</dd></dl>'],
    ['<p>Deadline: <s>15 July</s> 31 July</p>', '<p>Deadline: 15 July <s>31 July</s></p>'],
    ['<table><tr><th>Non-EU deadline</th><td>15.07.</td></tr></table>', '<table><tr><th>Non-EU deadline</th><td>31.05.</td></tr></table>'],
    ['<p>Apply by mid-July</p>', '<p>Apply by mid-May</p>'],
    ['<div>Application deadline</div><div>Winter semester</div><div>EU</div><div>15 July</div><div>Non-EU</div><div>31 May</div>',
      '<div>Application deadline</div><div>Winter semester</div><div>EU</div><div>15 July</div><div>Non-EU</div><div>30 April</div>'],
    ['<h4>Tuition fees</h4><ul><li>EU: none</li><li>Non-EU: 1,500</li></ul>', '<h4>Tuition fees</h4><ul><li>EU: none</li><li>Non-EU: 3,000</li></ul>'],
    ['<p>Your documents must reach us by 15 July.</p><p>Deadline</p>', '<p>Your documents must reach us by 31 May.</p><p>Deadline</p>'],
    ['<p>Apply now for October 2027 - closes 15 July</p>', '<p>Apply now for October 2027 - closes 31 May</p>'],
    ['<h4>Application deadlines</h4><ul><li>Winter: 15 July</li><li>Summer: 15 January</li></ul>', '<h4>Application deadlines</h4><ul><li>Winter: 15 July</li><li>Summer: 30 November</li></ul>'],
    ['<p><b>Bewerbungsfrist</b><br>Wintersemester:<br>15.07.</p>', '<p><b>Bewerbungsfrist</b><br>Wintersemester:<br>31.05.</p>'],
    ['<p>Tuition is free of charge.</p>', '<p>Tuition is no longer free of charge.</p>'],
  ];
  describe.each(Object.entries(places))('in %s', (place, at) => {
    it.each(wordings)('%s', (before, after) => {
      const { key, minor } = seen(at(before), at(after));
      expect(key || new Set(minor).size > 1).toBe(true);
      const needsIssue = !['the footer', 'the menu'].includes(place) && !before.includes('sechs');
      if (needsIssue) expect(key).toBe(true);
      expect(seen(at(before), at(before))).toEqual({ key: false, minor: [] });
    });
  });

  it.each(['Your documents must reach us by 15 July.', 'The portal is open until 15 July.'])('is a finding beside the main text: %s', (line) => {
    expect(seen(side(`<p>${line}</p>`), side(`<p>${line.replace('15 July', '31 May')}</p>`)).key).toBe(true);
  });

  it('does not list a view counter', () => {
    const page = (n: number) => side(`<p>${n} views</p>`);
    expect(seen(page(120), page(260))).toEqual({ key: false, minor: [] });
  });
});
