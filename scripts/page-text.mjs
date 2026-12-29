// Gets the main text of a web page, so that two weeks can be compared. Used by check-pages.mjs.
// When a rule in this file changes, raise RULES: the texts stored before are then not compared with the new ones.

import { createHash } from 'node:crypto';

export const RULES = 1;
/** Below this many characters a page is taken as empty (for example built in the browser by a script). */
export const THIN = 100;
const MAX_LINE = 400;
const MAX_KEY_LINES = 300;

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

// ---------- Reading the file ----------

/** Bytes to text. Order: header, byte order mark, <meta>, then UTF-8 if valid, else Windows-1252. */
export function decode(bytes, contentType = '') {
  const head = Buffer.from(bytes.subarray(0, 4096)).toString('latin1');
  const names = [
    /charset\s{0,5}=\s{0,5}["']?([\w-]{1,40})/i.exec(contentType)?.[1],
    head.startsWith('\xEF\xBB\xBF') ? 'utf-8' : undefined,
    /<meta[^>]{0,300}?charset\s{0,5}=\s{0,5}["']?([\w-]{1,40})/i.exec(head)?.[1],
  ];
  for (const name of names) {
    if (!name) continue;
    try { return new TextDecoder(name).decode(bytes); } catch { /* unknown name: try the next one */ }
  }
  // "stream" accepts a character that was cut in half at the size limit.
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true }); } catch { /* not UTF-8 */ }
  return new TextDecoder('windows-1252').decode(bytes);
}

const ENTITIES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö',
  Uuml: 'Ü', szlig: 'ß', euro: '€', ndash: '-', mdash: '-', shy: '', hellip: '...', bdquo: '"', ldquo: '"', rdquo: '"',
  lsquo: "'", rsquo: "'", sbquo: "'", laquo: '"', raquo: '"', middot: '·', bull: '•', copy: '©', reg: '®', deg: '°',
  eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', sect: '§', times: '×', thinsp: ' ', ensp: ' ', emsp: ' ',
  zwnj: '', zwj: '', rarr: '→',
};

function entities(text) {
  return text.replace(/&(?:#(\d{1,7})|#[xX]([\da-fA-F]{1,6})|([A-Za-z]{2,8}));/g, (all, dec, hex, name) => {
    if (name) return Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : all;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  });
}

/** One spelling for spaces, dashes and quotes; no invisible or control characters. */
export const tidy = (text) => text.normalize('NFC')
  .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
  .replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, ' ')
  .replace(/[\u2010-\u2015\u2212]/g, '-')
  .replace(/[„“”«»]/g, '"')
  .replace(/[‚‘’]/g, "'")
  .trim();

// ---------- HTML to lines ----------

const RAW = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'iframe', 'template', 'svg']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const INLINE = new Set([
  'a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'del', 'dfn', 'em', 'font', 'i', 'img', 'input', 'ins', 'kbd',
  'label', 'mark', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'tt', 'u', 'var', 'wbr',
]);
const CELL = new Set(['td', 'th']);
const SKIP = new Set(['nav', 'footer', 'dialog', 'select', 'button', 'object', 'canvas', 'video', 'audio']);
const SKIP_ROLES = new Set(['navigation', 'banner', 'contentinfo', 'search', 'dialog', 'alertdialog', 'menu', 'menubar']);
// Only elements that always have an end tag can be left out by their class or id.
const BOXES = new Set(['div', 'section', 'ul', 'ol', 'dl', 'article']);
const SKIP_NAMES = new RegExp([
  'cookie', 'consent',
  '^(?:nav|navbar|navigation|menu|submenu|breadcrumbs?|footer|news|newsletter|aktuelles|neuigkeiten)(?:[-_]|$)',
  '[-_](?:nav|navbar|navigation|menu|submenu|breadcrumbs?|footer|news|newsletter|aktuelles)$',
  '^(?:site-header|topbar|skip-?links?|socials?|social-(?:media|links|share)|share|share-.*|sharing)$',
].join('|'));
const NOT_A_BOX = /^(?:has|with|no|without|is|hide|show|js|layout)[-_]/;

function isSkipped(tag, attrs, inContent) {
  if (SKIP.has(tag) || SKIP_ROLES.has(attrs.role)) return true;
  if (tag === 'header') return !inContent;
  if (!BOXES.has(tag)) return false;
  return `${attrs.class ?? ''} ${attrs.id ?? ''}`.slice(0, 1000).toLowerCase().split(/\s+/)
    .some((name) => name && !NOT_A_BOX.test(name) && SKIP_NAMES.test(name));
}

/** Reads the attributes from `at` to the closing ">". Every step moves forward, so bad HTML cannot make it slow. */
function readTag(html, at) {
  const attrs = {};
  const one = /([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/y;
  let i = at;
  while (i < html.length) {
    const c = html[i];
    if (c === '>') return { attrs, end: i + 1 };
    one.lastIndex = i;
    const m = /[\s"'/=]/.test(c) ? null : one.exec(html);
    if (!m) { i += 1; continue; }
    const name = m[1].toLowerCase();
    if (['class', 'id', 'role', 'http-equiv', 'content'].includes(name)) attrs[name] ??= m[2] ?? m[3] ?? m[4] ?? '';
    i = one.lastIndex;
  }
  return { attrs, end: html.length };
}

function walk(html, strict) {
  const main = [];
  const rest = [];
  let line = '';
  let lineInMain = false;
  let title = '';
  let heading = '';
  let refresh = null;
  let inHeading = false;
  let skip = null; // { tag, depth } of the element being left out
  let region = null; // the same for <main> or a side box, whose text always counts
  let articles = 0;

  const flush = () => {
    if (line.trim()) (lineInMain ? main : rest).push(line);
    line = '';
  };
  const text = (value) => {
    if (skip || !value) return;
    if (!line) lineInMain = region !== null;
    line += value;
    if (inHeading) heading += value;
  };

  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { text(html.slice(i)); break; }
    text(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    const next = html[lt + 1] ?? '';
    if (next === '!' || next === '?') {
      const end = html.indexOf('>', lt);
      if (end < 0) break;
      i = end + 1;
      continue;
    }
    const closing = next === '/';
    const nameAt = /[a-zA-Z][a-zA-Z0-9:-]{0,40}/y;
    nameAt.lastIndex = lt + (closing ? 2 : 1);
    const tag = nameAt.exec(html)?.[0].toLowerCase();
    if (!tag) { text('<'); i = lt + 1; continue; }
    const { attrs, end } = readTag(html, nameAt.lastIndex);
    i = end;

    if (closing) {
      if (skip) {
        if (tag === skip.tag && --skip.depth === 0) skip = null;
        continue;
      }
      if (!INLINE.has(tag)) { if (CELL.has(tag)) text(' '); else flush(); }
      if (region && tag === region.tag && --region.depth === 0) region = null;
      if (tag === 'article' && articles) articles -= 1;
      if (tag === 'h1') inHeading = false;
      continue;
    }

    if (RAW.has(tag)) {
      if (html[end - 2] === '/' && tag === 'svg') continue;
      const close = new RegExp(`</${tag}`, 'gi');
      close.lastIndex = end;
      const m = close.exec(html);
      if (tag === 'title' && !title) title = html.slice(end, m?.index ?? end + 300).slice(0, 300);
      if (!m) break;
      const gt = html.indexOf('>', m.index);
      if (gt < 0) break;
      i = gt + 1;
      continue;
    }

    const isMain = tag === 'main' || attrs.role === 'main';
    // An end tag was forgotten before the main part: stop leaving out.
    if (skip && isMain) skip = null;
    if (skip) {
      if (tag === skip.tag) skip.depth += 1;
      continue;
    }
    if (tag === 'meta' && attrs['http-equiv']?.toLowerCase() === 'refresh') {
      const m = /^\s{0,5}(\d{1,3})\s{0,5}[;,]\s{0,5}url\s{0,5}=\s{0,5}["']?([^"']{1,2000})/i.exec(attrs.content ?? '');
      if (m && Number(m[1]) <= 5) refresh ??= entities(m[2]).trim();
    }
    if (!INLINE.has(tag)) { if (CELL.has(tag)) text(' '); else flush(); }
    if (VOID.has(tag)) continue;
    if (strict && !isMain && isSkipped(tag, attrs, region !== null || articles > 0)) {
      skip = { tag, depth: 1 };
      continue;
    }
    if (region) { if (tag === region.tag) region.depth += 1; }
    else if (isMain || tag === 'aside') region = { tag, depth: 1 };
    if (tag === 'article') articles += 1;
    if (tag === 'h1') inHeading = !heading;
  }
  flush();
  const size = (lines) => lines.reduce((sum, l) => sum + l.length, 0);
  return {
    lines: size(main) >= 200 ? main : [...rest, ...main],
    title: tidy(entities(title)),
    heading: tidy(entities(heading.slice(0, 300))),
    refresh,
  };
}

// ---------- Which lines matter ----------

const MONTH = '(?:jan(?:uar|uary)?|jän(?:ner)?|feb(?:ruar|ruary)?|m[aä]r(?:ch|z)?|apr(?:il)?|ma[iy]|june?|juni|july?|juli'
  + '|aug(?:ust)?|sept?(?:ember)?|o[ck]t(?:ober)?|nov(?:ember)?|de[cz](?:ember)?)';
const DATE = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\. ?\\d{1,2}\\.(?: ?\\d{2,4})?|\\d{1,2}/\\d{1,2}/\\d{2,4}`
  + `|\\d{1,2}(?:st|nd|rd|th)?\\.? ?(?:of )?${MONTH}(?!\\p{L})(?:[.,]? ?\\d{4})?`
  + `|(?<!\\p{L})${MONTH}\\.? \\d{1,4}(?:st|nd|rd|th)?(?!\\p{L})(?:, ?\\d{4})?)`;
const HAS_DATE = new RegExp(DATE, 'iu');
const HAS_FEE = /(?:€|(?<!\p{L})eur(?:os?)?) ?\d|\d(?:[.,]?-{1,2})? ?(?:€|eur(?:os?)?(?!\p{L}))/iu;
const HAS_WORD = new RegExp([
  'frist', 'bewerbungs(?:zeitraum|schluss|ende|phase|start)', 'einschreib', 'deadline', 'closing date', 'cut-?off date',
  'application (?:period|window|phase|dates?)', 'apply (?:by|until|from|between)', 'gebühr', 'semesterbeitrag',
  'semester (?:fee|contribution)', 'tuition', '(?<!\\p{L})fees?(?!\\p{L})', 'kostenlos', 'free of charge',
].join('|'), 'iu');
export const hasDateOrFee = (line) => HAS_DATE.test(line) || HAS_FEE.test(line);
const isKey = (line) => hasDateOrFee(line) || HAS_WORD.test(line);

// Parts that change by themselves: "Stand: 12.10.2026", "Last updated on ...", "Heute ist ...", "12 days left".
const VOLATILE = new RegExp([
  '(?<!\\p{L})(?:stand|last (?:updated?|modified|changed?|edited|revised)|page updated|zuletzt (?:geändert|aktualisiert|bearbeitet)'
    + '|letzte (?:änderung|aktualisierung|bearbeitung)|(?:zuletzt )?abgerufen|(?:last )?accessed|retrieved|today is'
    + `|heute ist|gedruckt|printed) ?:? ?(?:(?:am|on|vom|der|the) )?(?:\\p{L}{2,10},? )?${DATE}(?:,? ?(?:um |at |- )?\\d{1,2}[:.]\\d{2}(?::\\d{2})?(?: ?(?:uhr|am|pm)(?!\\p{L}))?)?`,
  '\\d{1,4} (?:days?|hours?) (?:left|remaining|to go)',
  '(?<!\\p{L})noch \\d{1,4} (?:tage?|stunden?)(?!\\p{L})',
  '(?:©|copyright) ?(?:\\d{4}(?: ?- ?\\d{4})?)?',
].join('|'), 'giu');

/** Long paragraphs become sentences, so a report shows the sentence that changed. "15. Juli" stays together. */
function cut(line) {
  if (line.length <= 200) return [line];
  return line.split(/(?<=[^\d\s][.!?]) (?=\p{Lu})/u).flatMap((s) => {
    const parts = [];
    for (let i = 0; i < s.length; i += MAX_LINE) parts.push(s.slice(i, i + MAX_LINE));
    return parts;
  });
}

/**
 * The comparable content of an HTML page: a hash of the whole main text, and the lines with dates, fees or deadline
 * words. A short line keeps the line before it ("Application deadline > 15 July"), or nobody could tell what it is about.
 */
export function readHtml(html) {
  let page = walk(html, true);
  const clean = (list) => list.map((l) => tidy(tidy(entities(l)).replace(VOLATILE, ''))).filter((l) => /[\p{L}\p{N}]/u.test(l));
  let lines = clean(page.lines);
  let chars = lines.join('\n').length;
  if (chars < THIN) {
    // Perhaps the main text was left out because of a class name: better compare too much than nothing.
    const everything = walk(html, false);
    const all = clean(everything.lines);
    if (all.join('\n').length > 3 * THIN) {
      page = everything;
      lines = all;
      chars = lines.join('\n').length;
    }
  }
  const parts = lines.flatMap(cut);
  const keys = [];
  parts.forEach((part, i) => {
    if (keys.length >= MAX_KEY_LINES || !isKey(part)) return;
    const before = parts[i - 1];
    keys.push(part.length < 40 && before && before.length < 60 ? `${before} > ${part}` : part);
  });
  return {
    title: page.title,
    heading: page.heading,
    refresh: page.refresh,
    text: lines.join('\n'),
    content: { kind: 'html', hash: sha256(lines.join('\n')), chars, lines: keys },
  };
}

/** What changed between two contents. Rank 1: a line with a date or fee. Rank 2: a deadline word, or a file. Rank 3: other. */
export function compare(before, after) {
  const minus = (a, b) => {
    const count = new Map();
    for (const l of b) count.set(l, (count.get(l) ?? 0) + 1);
    return a.filter((l) => { const n = count.get(l) ?? 0; count.set(l, n - 1); return n <= 0; });
  };
  const first = (list) => [...list.filter(hasDateOrFee), ...list.filter((l) => !hasDateOrFee(l))];
  const removed = first(minus(before.lines, after.lines));
  const added = first(minus(after.lines, before.lines));
  const all = [...removed, ...added];
  const rank = all.some(hasDateOrFee) ? 1 : all.length || after.kind !== 'html' || before.kind !== 'html' ? 2 : 3;
  return { rank, removed, added };
}
