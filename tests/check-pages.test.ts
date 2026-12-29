import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { collectPages, moveKind, readRobots } from '../scripts/check-pages.mjs';
import { plain, publish, quote, renderIssue } from '../scripts/page-issue.mjs';
import { compare, decode, readHtml } from '../scripts/page-text.mjs';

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

  it('reads encodings', () => {
    const bytes = (text: string, code: BufferEncoding) => new Uint8Array(Buffer.from(text, code));
    expect(decode(bytes('Gebühr', 'utf8'))).toBe('Gebühr');
    expect(decode(bytes('Gebühr', 'latin1'))).toBe('Gebühr');
    expect(decode(bytes('<meta charset="iso-8859-1">Gebühr', 'latin1'))).toContain('Gebühr');
  });

  it('stays fast on broken HTML', () => {
    const start = performance.now();
    for (const part of ['<a b="', '<div ', '<', "<a '", '<!-', '<title>', '&', '1. ', '<a ' + ' '.repeat(50)]) readHtml(part.repeat(100_000));
    expect(performance.now() - start).toBeLessThan(5000);
  });

  it('ranks changes', () => {
    const of = (body: string) => readHtml(`<main>${FILLER}${body}</main>`).content;
    expect(compare(of('<p>Deadline 1 May</p>'), of('<p>Deadline 2 May</p>')).rank).toBe(1);
    expect(compare(of(''), of('<p>The deadline is over</p>')).rank).toBe(2);
    expect(compare(of('<p>Hello</p>'), of('<p>Hi</p>')).rank).toBe(3);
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
