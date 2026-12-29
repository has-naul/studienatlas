// Gets the main text of a web page, so that two weeks can be compared. Used by check-pages.mjs.
// When a rule in this file changes, raise RULES: the texts stored before are then not compared with the new ones.
//
// Two things are compared. The main text is chosen by guesses (class names, <main>, size), so it can miss a part.
// The key lines do not depend on that guess: a fee, or a date near a deadline word, counts wherever it stands on the
// page. Only the menus and the footer of the site itself are never read.

import { createHash } from 'node:crypto';

export const RULES = 7;
/** Below this many characters a page is taken as empty (for example built in the browser by a script). */
export const THIN = 100;
const MAX_LINE = 400;
/** So many lines below a label such as "Application deadline" belong to it. */
const LABEL_REACH = 8;
/** Lines after these are stored as fingerprints only. */
const MAX_KEY_LINES = 300;
/** More other dates than this are only counted and fingerprinted together. */
const MAX_MINOR_LINES = 2000;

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
  'label', 'mark', 'q', 's', 'strike', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'tt', 'u', 'var', 'wbr',
]);
const CELL = new Set(['td', 'th']);
const SKIP = new Set(['nav', 'footer', 'dialog', 'select', 'object', 'canvas', 'video', 'audio']);
const SKIP_ROLES = new Set(['navigation', 'banner', 'contentinfo', 'search', 'dialog', 'alertdialog', 'menu', 'menubar']);
// Only elements that always have an end tag can be left out by their class or id.
const BOXES = new Set(['div', 'section', 'ul', 'ol', 'dl', 'article']);
const SKIP_NAMES = new RegExp([
  'cookie', 'consent',
  '^(?:nav|navbar|navigation|menu|submenu|breadcrumbs?|footer|news|newsletter|aktuelles|neuigkeiten)(?:[-_]|$)',
  '[-_](?:nav|navbar|navigation|menu|submenu|breadcrumbs?|footer|news|newsletter|aktuelles)$',
  '^(?:site-header|topbar|skip-?links?|socials?|social-(?:media|links|share)|share|share-.*|sharing)$',
].join('|'));
const MENU_NAMES = /^(?:nav|navbar|navigation|menu|submenu)(?:[-_]|$)|[-_](?:nav|navbar|navigation|menu|submenu)$/;
const NOT_A_BOX = /^(?:has|with|no|without|is|hide|show|js|layout)[-_]/;
/** With this many characters the main part is used alone. */
const ENOUGH = 200;
const MAX_BOXES = 20;

/** Menus and the footer of the site. The same elements inside the content are only kept out of the main text. */
const isChrome = (tag, { role }) => tag === 'nav' || tag === 'footer'
  || ['navigation', 'contentinfo', 'menu', 'menubar'].includes(role);

const isSkipped = (tag, attrs, inContent) => SKIP.has(tag) || SKIP_ROLES.has(attrs.role) || (tag === 'header' && !inContent);

/** The class names or id that speak against a box; empty when there are none. */
const badNames = (tag, attrs) => (!BOXES.has(tag) ? [] : `${attrs.class ?? ''} ${attrs.id ?? ''}`.slice(0, 1000).toLowerCase()
  .split(/\s+/).filter((name) => name && !NOT_A_BOX.test(name) && SKIP_NAMES.test(name)));

/** A box in the main part is judged by its content, because a class name alone can be wrong. */
function looksLeftOut(box) {
  if (box.heading) return false;
  return !box.isMenu || !(box.key || (box.plain > box.linked && box.plain >= 40));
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
    if (['class', 'id', 'role', 'http-equiv', 'content', 'href'].includes(name)) attrs[name] ??= m[2] ?? m[3] ?? m[4] ?? '';
    i = one.lastIndex;
  }
  return { attrs, end: html.length };
}

/** What names the lines below it, with its level. */
const HEADS = { h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6, summary: 7, caption: 7, dt: 8 };

/**
 * All lines of the page in their order. `inText` marks the main text; lines with the same `group` stand together.
 * With `strict` off, everything is main text.
 */
function walk(html, strict) {
  const all = [];
  let line = '';
  let plainLine = ''; // the same without the text of links
  let lineInMain = false;
  let title = '';
  let heading = '';
  let refresh = null;
  let inHeading = false;
  let skip = null; // { tag, depth } of the menu or footer that is not read
  let part = null; // the same for an element that is left out of the main text
  let level = 0; // of the open heading, see HEADS
  let buttons = 0;
  let region = null; // the same for <main> or a side box, whose text always counts
  let articles = 0;
  let inLink = false;
  const tables = []; // open tables, innermost last
  const open = {}; // open elements that can be a box, by tag
  const boxes = []; // open boxes of the main part with a suspicious name, innermost last
  const closed = [];

  const flush = () => {
    if (line.trim()) {
      const box = boxes.at(-1);
      if (box && !box.key && !buttons) box.key = isKey(tidy(entities(plainLine)));
      all.push({ text: line, table: tables.at(-1), box, part, level, main: lineInMain, button: buttons > 0, unread: skip });
    }
    line = '';
    plainLine = '';
  };
  const text = (value) => {
    if (!value) return;
    if (!line) lineInMain = region !== null;
    line += value;
    if (!inLink) plainLine += value;
    if (boxes.length && !buttons && !part && !skip) {
      const { length } = value.trim();
      boxes.at(-1)[inLink ? 'linked' : 'plain'] += length;
      boxes.at(-1).size += length;
    }
    if (inHeading) heading += value;
  };
  const closeBoxes = (from) => {
    flush();
    while (boxes.length > from) {
      const box = boxes.pop();
      box.out = looksLeftOut(box);
      closed.push(box);
      const parent = boxes.at(-1);
      if (!parent) continue;
      parent.size += box.size;
      if (box.out) continue;
      parent.linked += box.linked;
      parent.plain += box.plain;
      parent.key ||= box.key;
      parent.heading ||= box.heading;
    }
  };

  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { text(html.slice(i)); break; }
    text(html.slice(i, lt));
    const empty = /<!--(?:-?>)/y; // "<!-->" is a whole comment
    empty.lastIndex = lt;
    if (empty.test(html)) { i = empty.lastIndex; continue; }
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

    // A date that is struck out is no longer valid, so moving the line through it is a change.
    if (['s', 'del', 'strike'].includes(tag)) text('~');
    if (closing) {
      if (!INLINE.has(tag)) { if (CELL.has(tag)) text(' '); else flush(); }
      if (skip) {
        if (tag === skip.tag && --skip.depth === 0) skip = null;
        continue;
      }
      if (tag === 'a') inLink = false;
      if (tag === 'table') tables.pop();
      if (HEADS[tag]) level = 0;
      if (tag === 'button' && buttons) buttons -= 1;
      if (part) {
        if (tag === part.tag && --part.depth === 0) part = null;
        continue;
      }
      if (open[tag]) {
        open[tag] -= 1;
        const at = boxes.findLastIndex((box) => box.tag === tag);
        if (at >= 0 && boxes[at].level > open[tag]) closeBoxes(at);
      }
      if (region && tag === region.tag && --region.depth === 0) { closeBoxes(0); region = null; }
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
    if (!INLINE.has(tag)) { if (CELL.has(tag)) text(' '); else flush(); }
    // An end tag was forgotten before the main part: stop leaving out.
    if (isMain) { skip = null; part = null; buttons = 0; level = 0; }
    if (skip) {
      if (tag === skip.tag) skip.depth += 1;
      continue;
    }
    if (tag === 'meta' && attrs['http-equiv']?.toLowerCase() === 'refresh') {
      const m = /^\s{0,5}(\d{1,3})\s{0,5}[;,]\s{0,5}url\s{0,5}=\s{0,5}["']?([^"']{1,2000})/i.exec(attrs.content ?? '');
      if (m && Number(m[1]) <= 5) refresh ??= entities(m[2]).trim();
    }
    if (VOID.has(tag)) continue;
    const inContent = region !== null || articles > 0;
    if (strict && !isMain && !inContent && isChrome(tag, attrs)) {
      skip = { tag, depth: 1 };
      continue;
    }
    if (tag === 'a') inLink = attrs.href !== undefined;
    if (tag === 'table') tables.push({});
    if (HEADS[tag]) level = HEADS[tag];
    if (tag === 'button' && strict) buttons += 1;
    if (part) {
      if (tag === part.tag) part.depth += 1;
      continue;
    }
    if (strict && !isMain && isSkipped(tag, attrs, inContent)) {
      part = { tag, depth: 1 };
      continue;
    }
    if (BOXES.has(tag)) open[tag] = (open[tag] ?? 0) + 1;
    const names = strict && !isMain ? badNames(tag, attrs) : [];
    if (names.length && !region?.isMain) {
      open[tag] -= 1;
      part = { tag, depth: 1 };
      continue;
    }
    if (names.length && boxes.length < MAX_BOXES) {
      boxes.push({
        tag, level: open[tag], parent: boxes.at(-1), isMenu: names.every((name) => MENU_NAMES.test(name)),
        linked: 0, plain: 0, size: 0, key: false, heading: false, out: false,
      });
    }
    if (region) { if (tag === region.tag) region.depth += 1; }
    else if (isMain || tag === 'aside') region = { tag, depth: 1, isMain };
    if (tag === 'article') articles += 1;
    if (tag === 'h1') {
      inHeading = !heading;
      if (boxes.length) boxes.at(-1).heading = true;
    }
  }
  closeBoxes(0);
  // A menu that is still open at the end has lost its end tag and may have swallowed content.
  // Of other menus and footers only what is about deadlines or fees is listed, with the lines below it. It is no finding.
  let stated = -99;
  const isStated = (l, i) => {
    if (NEAR.test(l.text)) stated = i;
    return hasFee(l.text) || (HAS_DATE.test(l.text) && SAME_LINE.test(l.text)) || (i - stated <= LABEL_REACH && all[stated].unread === l.unread);
  };
  const lines = all.filter((l, i) => !l.unread || l.unread === skip || isStated(l, i));
  const main = lines.filter((l) => l.main && !l.part && !l.unread);
  const size = (list) => list.reduce((sum, l) => sum + (l.button ? 0 : l.text.length), 0);
  // A box that holds the main text is kept, whatever its name is. Outer boxes were closed after the inner ones.
  const isIn = () => {
    closed.toReversed().forEach((box) => { box.gone = box.parent?.gone ?? (box.out ? box : undefined); });
    return main.filter((l) => !l.box?.gone);
  };
  const sure = size(isIn());
  for (const box of closed) if (sure < ENOUGH || box.size > sure) box.out = false;
  const enough = size(isIn()) >= ENOUGH;
  return {
    lines: lines.map(({ text: value, table, button, level: heads, ...l }) => {
      const group = l.unread ?? l.part ?? l.box?.gone ?? (l.main || !enough ? 'text' : 'rest');
      return { text: value, table, level: heads, group, isListed: Boolean(l.unread) && l.unread !== skip, inText: group === 'text' && !button };
    }),
    title: tidy(entities(title)),
    heading: tidy(entities(heading.slice(0, 300))),
    refresh,
  };
}

// ---------- Which lines matter ----------

const MONTH = '(?:jan(?:uar|uary)?|jän(?:ner)?|feb(?:ruar|ruary)?|m[aä]r(?:ch|z)?|apr(?:il)?|ma[iy]|june?|juni|july?|juli'
  + '|aug(?:ust)?|sept?(?:ember)?|o[ck]t(?:ober)?|nov(?:ember)?|de[cz](?:ember)?)';
const DATE = `(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}-\\d{1,2}-\\d{4}|(?:mid|early|late|end of|beginning of|mitte|anfang|ende)[ -]${MONTH}(?!\\p{L})(?: ?\\d{4})?|\\d{1,2}\\. ?\\d{1,2}\\.(?: ?\\d{2,4})?|\\d{1,2}/\\d{1,2}/\\d{2,4}`
  + `|\\d{1,2}(?: ?(?:st|nd|rd|th))?\\.?[ -]?(?:of )?${MONTH}(?!\\p{L})(?:[.,]?[ -]?\\d{4})?`
  + `|(?<!\\p{L})${MONTH}[.,]? \\d{1,4}(?: ?(?:st|nd|rd|th))?(?!\\p{L})(?:, ?\\d{4})?)`;
const HAS_DATE = new RegExp(DATE, 'iu');
const HAS_MONTH = new RegExp(`(?<!\\p{L})${MONTH}(?!\\p{L})`, 'iu');
/** Looks like a day without being sure: "15.07", "15/07", a day or a month alone in its line. */
const LOOSE = new RegExp(`(?<![\\d.,/])\\d{1,2}[./]\\d{1,2}(?![\\d./,]|\\.\\d)|^(?:\\d{1,2}(?:st|nd|rd|th|\\.)?|${MONTH}\\.?)$`, 'iu');
const HAS_FEE = /(?:€|(?<!\p{L})eur(?:os?)?) ?\d|\d(?:[.,]?-{1,2})? ?(?:€|eur(?:os?)?(?!\p{L}))/iu;
const HAS_WORD = new RegExp([
  'frist', '(?:anmelde|einsende|annahme|melde)schluss', 'due date', 'registration (?:closes|ends|period)', 'bewerbungs(?:zeitraum|schluss|ende|phase|start)', 'einschreib', 'deadline', 'closing date', 'cut-?off date',
  'application (?:period|window|phase|dates?)', 'apply (?:by|until|from|between)', 'gebühr', 'semesterbeitrag',
  'semester (?:fee|contribution)', 'tuition', '(?<!\\p{L})fees?(?!\\p{L})', 'kostenlos', 'free of charge',
].join('|'), 'iu');
// For a date outside the main text: words nearby that make it a deadline, and words that do so only in the same line.
const NEAR = new RegExp(`${HAS_WORD.source}|(?<!\\p{L})applications?(?!\\p{L})|(?<!\\p{L})apply(?! (?:now|online|here)(?! (?:until|by|from|before|between)))|bewerb|admission|zulassung`
  + '|immatrikul|enrol|key dates|important dates|wichtige termine', 'iu');
const SAME_LINE = /semester|(?:winter|summer|spring|fall|autumn) (?:term|intake)|intake|anmeld|regist(?:er|ration)|applicants?|submit|documents|portal|clos(?:es?|ing)|open (?:until|till)|geöffnet|schließt|unterlagen|(?<!\p{L})(?:non-)?eu(?!\p{L})|spätestens|no later than/iu;
const EURO = '(?:€|(?<!\\p{L})eur(?:os?)?(?!\\p{L}))';
const HAS_EURO = new RegExp(EURO, 'iu');
// The currency stands in a heading and the amount below it: "Fee (EUR) > Non-EU 1500".
// The currency stands in the line, away from the amount: "Tuition fee (EUR): 1,500".
const HAS_FEE_BESIDE = new RegExp(`${EURO}[)\\]]?[^\\d]{0,60}\\d`, 'iu');
const FEE_WORD = /gebühr|beitrag|(?<!\p{L})(?:fees?|costs?|kosten|tuition)(?!\p{L})/iu;
const IS_FREE = /kostenlos|gebührenfrei|keine (?:studien)?gebühr|free of charge|no (?:tuition|fees?)/iu;
const HAS_FEE_BELOW = new RegExp(`${EURO}[^>]{0,150} > .{0,500}\\d`, 'iu');
const EURO_HEADING = new RegExp(`[(\\[/] ?${EURO}|(?<!\\p{L})in ${EURO}`, 'iu');
const isEuroHeading = (line) => HAS_EURO.test(line) && (!/\d/.test(line) || EURO_HEADING.test(line));
export const hasDateOrFee = (line) => HAS_DATE.test(line) || HAS_FEE.test(line) || HAS_FEE_BESIDE.test(line) || HAS_FEE_BELOW.test(line);
const hasFee = (line) => HAS_FEE.test(line) || HAS_FEE_BESIDE.test(line) || HAS_FEE_BELOW.test(line);
const isKey = (line) => hasDateOrFee(line) || HAS_WORD.test(line);

// ---------- Parts that change by themselves ----------

const TIME = '(?:(?:,? ?(?:um |at |- ?)?|T)\\d{1,2}[:.]\\d{2}(?::\\d{2})?(?: ?(?:uhr|am|pm)(?!\\p{L}))?)?';
/** "Last updated on ...": group 1 is a phrase that is clear anywhere, group 2 one that must begin its sentence. */
const STAMP = new RegExp('(?<!\\p{L})(?:'
  + '(last (?:updated?|modified|modification|changed?|edited|revised)|page (?:updated|generated)|zuletzt (?:geändert|aktualisiert|bearbeitet)'
  + '|letzte (?:änderung|aktualisierung|bearbeitung)|druckdatum)'
  + '|(stand|as of|datum|updated|aktualisiert|(?:zuletzt )?abgerufen|(?:last )?accessed|retrieved|today(?: is|:)|heute(?: ist|:)|gedruckt|printed))'
  + ` ?(?:am|on)?:? ?(?:(?:by|von) [^.:;\\d]{1,60}? (?=on |am ))?(?:(?:am|on|vom|der|the) )?(?:\\p{L}{2,10},? )?(?:${DATE}|\\d{1,2}\\.\\d{1,2}\\.\\d{2})${TIME}`, 'giu');
const UNIT = '(?:months?|weeks?|days?|hours?|minutes?|monaten?|wochen?|tagen?|stunden?|minuten?)(?!\\p{L})';
const SPAN = `(?<![\\d.,])\\d{1,4} ${UNIT}(?:,? (?:and |und )?\\d{1,4} ${UNIT}){0,3}`;
const COUNT = '(?<![\\d.,])\\d{1,9}(?:[.,]\\d{3}){0,3}(?![.,]?\\d)';
const VIEWS = '(?:page ?views?|views?|visits|visitors?|seitenaufrufe|aufrufe|besucher(?:innen)?)';
const COUNTER = new RegExp([
  // Not "3 months until the start of the semester", which is a rule.
  `${SPAN} (?:left|remaining|to go|until|till|bis|ago)(?!\\p{L})(?! (?:(?:the|zum|zu) )?(?:start|begin|semester|vorlesung|studien|lecture))`,
  `(?<!\\p{L})(?:noch|vor) ${SPAN}(?! nach)`,
  `(?<!\\p{L})(?:closes?|closing|ends?|ending|starts?|opens?|expires?|endet|schließt|beginnt|startet|öffnet) in ${SPAN}`,
  `${COUNT} ${VIEWS}(?!\\p{L})`,
  `(?<!\\p{L})${VIEWS} ?:? ?${COUNT}`,
  `(?<!\\p{L})viewed ${COUNT} times`,
  `${COUNT} ?(?:mal|x) (?:gelesen|aufgerufen|angesehen)`,
].join('|'), 'giu');
const IS_VIEWS = new RegExp(`${VIEWS}|viewed|gelesen|aufgerufen|angesehen`, 'iu');
const COPYRIGHT = /(?:©|copyright) ?(?:\d{4}(?: ?- ?\d{4})?)?/giu;
const ALL_DATES = new RegExp(DATE, 'giu');

/** `isBelow`: the line stands below a deadline heading. Takes out dates of the last update, countdowns and view counters. In doubt a part stays: noise is better than a miss. */
function steady(line, isBelow) {
  const isAboutDeadline = NEAR.test(line) || HAS_FEE.test(line);
  const short = line.replace(STAMP, (all, clear, unclear, at) => {
    // What the sentence says before it, without a date that is already complete: "Deadline updated: 31 May" stays.
    const before = line.slice(Math.max(0, at - 300), at).replace(ALL_DATES, '|').split(/[|.!?]/).at(-1);
    const isStart = !/[\p{L}\d]/u.test(before.split(/[,;:(·•-]/).at(-1));
    return NEAR.test(before) || NEAR.test(all) || (unclear && (!isStart || isBelow || isAboutDeadline)) ? all : '';
  }).replace(COPYRIGHT, '');
  // A counter must not take a year or an amount with it.
  if (hasFee(short)) return short;
  const dates = (text) => (text.match(ALL_DATES) ?? []).join('|');
  // "Fee for visitors: 150" is no counter.
  const bare = short.replace(COUNTER, (all) => (FEE_WORD.test(short) && IS_VIEWS.test(all) ? all : ''));
  return dates(bare) === dates(short) ? bare : short;
}

const MONTHS = ['jan|jän', 'feb', 'm[aä]r', 'apr', 'ma[iy]', 'jun', 'jul', 'aug', 'sep', 'o[ck]t', 'nov', 'de[cz]'];

/** Matches a line that is only the date of `today` (or a day before or after, for other time zones), with a time or not. */
function currentDate(today) {
  const dates = [-1, 0, 1].flatMap((step) => {
    const [y, m, d] = new Date(Date.parse(today) + step * 86_400_000).toISOString().slice(0, 10).split('-').map(Number);
    const name = `(?:${MONTHS[m - 1]})\\p{L}*`;
    const year = `(?:${y}|${y % 100})`;
    return [`${y}-0?${m}-0?${d}`, `0?${d}\\. ?0?${m}\\. ?${year}`, `0?${d}[/-]0?${m}[/-]${year}`, `0?${m}/0?${d}/${year}`,
      `0?${d}(?:st|nd|rd|th|\\.)? (?:of )?${name}(?:[.,]* ${y})?`, `${name}\\.? 0?${d}(?:st|nd|rd|th)?(?:,? ${y})?`];
  });
  return new RegExp(`^(?:(?:mon|tue|wed|thu|fri|sat|sun|mo|di|mi|do|fr|sa|so)(?:\\p{L}*(?:day|tag|woch))?[.,]* )?(?:${dates.join('|')})${TIME}$`, 'iu');
}

/** Short stand-in for a line. The first digit is its rank: 1 with a date or fee, 2 without. */
const fingerprint = (line) => `${hasDateOrFee(line) ? 1 : 2}${sha256(line).slice(0, 12)}`;

/** Long paragraphs become sentences, so a report shows the sentence that changed. "15. Juli" stays together. */
function cut(line) {
  if (line.length <= 200) return [line];
  return line.split(/(?<=[^\d\s][.!?]) (?=\p{Lu})/u).flatMap((s) => {
    const parts = [];
    for (let i = 0; i < s.length; i += MAX_LINE) parts.push(s.slice(i, i + MAX_LINE));
    return parts;
  });
}

/** Marks what stands below a heading, or just below a label, about deadlines: "Bewerbungsfrist > Winter > ...". */
function markLabels(parts) {
  const heads = [];
  let label = -99;
  parts.forEach((part, i) => {
    if (part.table && NEAR.test(part.text)) part.table.near = true;
    if (part.level) { heads.length = part.level; heads[part.level] = NEAR.test(part.text); }
    part.below = Boolean(part.table?.near) || heads.includes(true) || i - label <= LABEL_REACH;
    if (NEAR.test(part.text) && !hasDateOrFee(part.text)) label = i;
  });
}

/** Marks the dates that belong to a deadline: below a label, a word in the line itself, or up to three lines away in the same part. */
function markDeadlines(parts) {
  const groups = new Map();
  for (const part of parts) {
    if (!groups.has(part.group)) groups.set(part.group, []);
    groups.get(part.group).push(part);
  }
  for (const list of groups.values()) {
    const words = list.map((part) => NEAR.test(part.text));
    list.forEach((part, i) => {
      part.near = part.below || SAME_LINE.test(part.text) || words.slice(Math.max(0, i - 3), i + 4).includes(true);
    });
  }
}

/**
 * The lines with dates, fees or deadline words. Outside the main text only fees, and dates that belong to a deadline.
 * `minor` gets every other line that may hold a date, so that a change there is never dropped without a word.
 */
function keyLines(parts) {
  markDeadlines(parts);
  const keys = [];
  const minor = [];
  const last = new Map(); // the line before, in the same group
  // A short line alone does not say what it is about, so it keeps the line before it.
  const named = (part, before) => (part.length < 40 && before && before.length < 60 ? `${before} > ${part}` : part);
  for (const { text: part, raw, isFirst, table, group, inText, near, below: isBelow, isAside, isListed } of parts) {
    const before = last.get(group);
    if (inText || group !== 'text') last.set(group, part);
    const heading = table?.heading ?? (before && isEuroHeading(before) ? before : undefined);
    if (table && isEuroHeading(part)) table.heading ??= part;
    const isLoose = LOOSE.test(part);
    if (isListed) { if (isFirst) minor.push(...cut(raw)); continue; }
    // Something was taken out of this line. If that held a date or a number about a deadline, a change of it still
    // has to show somewhere.
    if (raw !== part && isFirst && (HAS_DATE.test(raw) || (/\d/.test(raw) && (NEAR.test(raw) || (isAside && !IS_VIEWS.test(raw)))))) minor.push(...cut(raw));
    if (isAside) { if (raw === part) minor.push(named(raw, before)); }
    else if (heading && /\d/.test(part) && !hasDateOrFee(part)) keys.push(`${heading.length <= 150 ? heading : '(EUR)'} > ${part}`);
    else if (group === 'text' ? isKey(part) || (near && isLoose)
      : hasFee(part) || (near && (HAS_DATE.test(part) || isLoose)) 
        || (HAS_WORD.test(part) && (/\d/.test(part) || HAS_MONTH.test(part) || IS_FREE.test(part)))
        // The amount or period stands alone below its label: "Tuition fees > EU: none > Non-EU: 1,500".
        || (isBelow && part.length < 60 && /\d/.test(part))) {
      keys.push(named(part, before));
    } else if (raw === part && (HAS_DATE.test(raw) || isLoose || (group !== 'text' && (near || NEAR.test(part) || HAS_MONTH.test(part))))) {
      minor.push(named(raw, before));
    }
  }
  return { keys, minor };
}

/**
 * The comparable content of an HTML page: a hash of the main text and the key lines, the key lines, and the minor lines.
 * A short line keeps the line before it ("Application deadline > 15 July"), or nobody could tell what it is about.
 */
export function readHtml(html, today) {
  let page = walk(html, true);
  const isToday = today ? currentDate(today) : null;
  const clean = (list) => {
    const marked = list.map((l) => ({ ...l, raw: tidy(entities(l.text)) }));
    markLabels(marked.map((l) => Object.assign(l, { text: l.raw })));
    return marked.map((l) => {
      const text = tidy(steady(l.raw, l.below));
      // Nothing is left, or it is the current date, printed by itself. Below a deadline heading it is a deadline.
      return { ...l, text, isAside: !/[\p{L}\p{N}]/u.test(text) || (!l.below && Boolean(isToday?.test(text))) };
    }).filter((l) => /[\p{L}\p{N}]/u.test(l.raw));
  };
  const join = (list) => list.filter((l) => l.inText && !l.isAside).map((l) => l.text).join('\n');
  let lines = clean(page.lines);
  let chars = join(lines).length;
  if (chars < THIN) {
    // Perhaps the main text was left out because of a class name: better compare too much than nothing.
    const everything = walk(html, false);
    const all = clean(everything.lines);
    if (join(all).length > 3 * THIN) {
      page = everything;
      lines = all;
      chars = join(lines).length;
    }
  }
  const { keys, minor } = keyLines(lines.flatMap((l) => cut(l.text).map((text, i) => ({ ...l, text, raw: l.text === l.raw ? text : l.raw, isFirst: i === 0 }))));
  const text = join(lines);
  const rest = minor.splice(MAX_MINOR_LINES);
  if (rest.length) minor.push(`${rest.length} more lines, not shown here. Fingerprint ${sha256(rest.join('\n')).slice(0, 12)}`);
  const more = keys.slice(MAX_KEY_LINES).map(fingerprint);
  return {
    title: page.title,
    heading: page.heading,
    refresh: page.refresh,
    text,
    content: {
      kind: 'html', hash: sha256([text, ...keys].join('\n')), chars, lines: keys.slice(0, MAX_KEY_LINES),
      ...(more.length && { more }), minor,
    },
  };
}

/** The entries of `a` that `b` does not have, or has fewer times. An entry is [id, text]. */
function minus(a, b) {
  const count = new Map();
  for (const [id] of b) count.set(id, (count.get(id) ?? 0) + 1);
  return a.filter(([id]) => { const n = count.get(id) ?? 0; count.set(id, n - 1); return n <= 0; });
}

/** The lines that are most likely about a deadline first, because the issue shows only a few. */
const likelyFirst = (list) => [...list.filter((l) => NEAR.test(l)), ...list.filter((l) => !NEAR.test(l))];

/** What changed between two lists of minor lines. The same lines in another order count too. */
export function compareMinor(before, after) {
  const pairs = (list) => list.map((l) => [l, l]);
  const lines = (list) => list.map(([l]) => l);
  const removed = lines(minus(pairs(before), pairs(after)));
  const added = lines(minus(pairs(after), pairs(before)));
  if (removed.length || added.length) return { removed: likelyFirst(removed), added: likelyFirst(added) };
  const moved = (list, other) => list.filter((l, i) => l !== other[i]);
  return { removed: moved(before, after), added: moved(after, before) };
}

/**
 * What changed between two contents. Rank 1: a line with a date or fee. Rank 2: a deadline word, or a file. Rank 3: other.
 * `hidden` counts changed lines of a long page of which only the fingerprint is stored.
 */
export function compare(before, after) {
  const all = (c) => [...c.lines.map((l) => [fingerprint(l), l]), ...(c.more ?? []).map((id) => [id])];
  const gone = minus(all(before), all(after));
  const come = minus(all(after), all(before));
  const changed = [...gone, ...come];
  const shown = (list) => list.filter(([, l]) => l !== undefined).sort(([a], [b]) => Number(a[0]) - Number(b[0])).map(([, l]) => l);
  const rank = changed.some(([id]) => id[0] === '1') ? 1
    : changed.length || after.kind !== 'html' || before.kind !== 'html' ? 2 : 3;
  return { rank, removed: shown(gone), added: shown(come), hidden: changed.filter(([, l]) => l === undefined).length };
}
