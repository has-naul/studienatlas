#!/usr/bin/env node
// Builds data/programs.json from two checks. The format is described in docs/data-format.md.
//
//   node scripts/convert-data.mjs --data <folder> [--old data/studienatlas_masters.json]
//     [--out data/programs.json] [--report <file>]
//
// Files in the folder:
//   2026-12-29/programs.json                                 first check, with the old data filled in
//   2026-12-29-second-check/evidence-second-check.jsonl      second check
//   2026-12-29-second-check/resolutions.jsonl                third reading where the two disagreed
//   2026-12-29-second-check/contrib_res.jsonl                the same for semester contributions
//   2026-12-29-second-check/categories.jsonl, categories-second-opinion.jsonl
//   2026-12-30-selection-check/*.jsonl                       interview, GRE, NC, credits, route and VPD
//   2026-12-30-gap-check/ and its second-reading/            the other fields that no check had confirmed, world ranks
//   2026-12-30-selection-check/second-reading/*.jsonl        a second agent on these answers
//
// --report writes counts, conflicts and all changes against the old data.
// Decisions made by hand are in convert-decisions.mjs.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  CLOSING_TIMES, CONTRIBUTION_NOTES, FEE_NOTES, INTAKES, LIMITED, NEWER_CONTRIBUTION, REWORDED,
  SPLIT_BY_DEGREE, SRH_PROGRAMS, START_TERMS, UNSETTLED,
  COMING_CONTRIBUTION, EARLIER_EU, EARLIER_FOR_ALL, KEPT_AS_RELATED, LMU_PROGRAMS, MERGED, ONE_TIME, ONE_TIME_OPENING, REMOVED, SELECTION_FIXES, SRH_MAYBE,
  CITIES, HEILBRONN_FEE, SRH_DEADLINES, TUITION_NOTES,
} from './convert-decisions.mjs';

const { values: args } = parseArgs({
  options: {
    data: { type: 'string' },
    old: { type: 'string', default: 'data/studienatlas_masters.json' },
    out: { type: 'string', default: 'data/programs.json' },
    report: { type: 'string' },
  },
});
if (!args.data) throw new Error('Give the folder with the checks: --data <folder>');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const readLines = (name) =>
  readFileSync(join(args.data, '2026-12-29-second-check', name), 'utf8')
    .split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sentences = (...parts) => parts.filter(Boolean).join(' ') || null;

const firstCheck = readJson(join(args.data, '2026-12-29', 'programs.json'));
const secondById = byId(readLines('evidence-second-check.jsonl'));
const oldById = byId(readJson(args.old).programs);
const categories = byId(readLines('categories.jsonl'));
const secondOpinions = byId(readLines('categories-second-opinion.jsonl'));
const resolutions = new Map(readLines('resolutions.jsonl').map((r) => [`${r.id} ${r.field}`, r]));
const contributions = new Map(readLines('contrib_res.jsonl').flatMap((r) => r.ids.map((id) => [id, r])));

const limits = new Map(Object.entries(LIMITED).flatMap(([limit, keys]) => keys.map((key) => [key, limit])));
const unused = new Set([...limits.keys(), ...resolutions.keys()]);

// ---------------------------------------------------------------------------
// Start terms

/** "WS 2027/28", "September 2027", "Fall 2027" -> "2027-winter"; "SoSe 2027" -> "2027-summer" */
function startTerm(text, intake = null) {
  if (!text) return null;
  const match = /^([A-Za-z]+)?\s*(20\d\d)/.exec(text);
  const season = !match ? null
    : !match[1] ? intake
      : /^(WS|WiSe|Winter|Fall|Autumn|August|September|October)$/i.test(match[1]) ? 'winter'
        : /^(SS|SoSe|Summer|Spring|March|April)$/i.test(match[1]) ? 'summer' : null;
  if (!season && intake) throw new Error(`Unknown start term: ${text}`);
  return season && `${match[2]}-${season}`;
}

/** Place of a closing day in its application season: early rounds in the year before come first. */
const season = (intake, md) => (Number(md.slice(0, 2)) - (intake === 'winter' ? 10 : 5) + 12) % 12;
const bySeason = (a, b) =>
  season(a.intake, a.closes_md) - season(b.intake, b.closes_md) || a.closes_md.localeCompare(b.closes_md);

// ---------------------------------------------------------------------------
// Deadlines. Worked out for each intake once for non-EU and once for EU applicants;
// records that turn out the same for both become one record for "all".

const INTAKE_NAMES = ['winter', 'summer'];
const GROUPS = ['non_eu', 'eu'];
const yearIssues = [];

/** The checkers' shouted words, as normal text. */
const plain = (note) => note
  ?.replace(/(^|[.;] )(DEADLINE )?CONFLICT: /g, '$1Official pages disagree: ')
  .replace(/\b(ALREADY CLOSED|PASSED)\b/g, (words) => words.toLowerCase());

function deadlineRecord(id, intake, group, values) {
  const { closes_md, closes_date = null } = values;
  const oneTime = `${id} ${intake} ${closes_date}`;
  const opening = `${id} ${intake} ${group}`;
  const start_term = closes_date
    ? START_TERMS[`${id} ${intake} ${closes_date}`] ?? values.start_term ?? null : null;
  return {
    intake,
    group,
    limited_to: values.limited_to ?? null,
    opens_md: opening in ONE_TIME_OPENING ? null : values.opens_md ?? null,
    opens_date: null,
    closes_md,
    closes_date,
    basis: closes_date ? 'stated' : 'expected',
    ...(oneTime in ONE_TIME && { later_years_md: ONE_TIME[oneTime] }),
    start_term,
    ...CLOSING_TIMES[`${id} ${intake} ${closes_md}`],
    note: sentences(plain(values.note), ONE_TIME_OPENING[opening]),
    source_url: values.source_url ?? null,
    confidence: values.confidence,
  };
}

function limitOf(id, d) {
  const key = `${id} ${d.intake} ${d.group} ${d.closes_md}`;
  const found = [`${key} ${d.opens_md}`, key].find((k) => limits.has(k));
  unused.delete(found);
  return limits.get(found) ?? null;
}

/** Both checks give the same closing days: match the records and compare the rest. */
function agreedDeadlines(id, intake, group, first, second, conflicts) {
  const free = [...second];
  const take = (test) => {
    const i = free.findIndex(test);
    return i < 0 ? null : free.splice(i, 1)[0];
  };
  // The closest matches first, so that two routes with the same closing day are not mixed up.
  const partner = new Map();
  for (const fields of [['closes_date', 'opens_md'], ['opens_md'], ['closes_date'], []]) {
    for (const a of first.filter((d) => !partner.has(d))) {
      const b = take((x) => ['closes_md', ...fields].every((field) => x[field] === a[field]));
      if (b) partner.set(a, b);
    }
  }
  return first.map((a) => {
    const b = partner.get(a);
    const values = { ...a, limited_to: limitOf(id, a), start_term: startTerm(a.start_term, intake), confidence: 'checked_twice' };
    if (!b) return deadlineRecord(id, intake, group, values); // two routes that close on the same day
    values.note ??= b.note;
    values.opens_md ??= b.opens_md;
    const bTerm = startTerm(b.start_term, intake);
    if (a.closes_date && b.closes_date && a.closes_date !== b.closes_date) {
      // One check read a page of the past cycle, the other the new one.
      const newer = a.closes_date > b.closes_date ? { ...a, start_term: values.start_term } : { ...b, start_term: bTerm };
      Object.assign(values, {
        closes_date: newer.closes_date, start_term: newer.start_term, note: newer.note,
        source_url: newer.source_url, confidence: 'checked_once',
      });
      yearIssues.push({ id, intake, group, options: [a.closes_date, b.closes_date], used: newer.closes_date });
    } else {
      if (Boolean(a.closes_date) !== Boolean(b.closes_date)) values.confidence = 'checked_once'; // the year was read once
      values.closes_date ??= b.closes_date;
      values.start_term ??= bTerm;
    }
    if (a.opens_md && b.opens_md && a.opens_md !== b.opens_md) {
      values.opens_md = null;
      conflicts.push({
        field: `deadlines.${intake}.${group}.opens`,
        options: [a, b].map((d) => ({ value: d.opens_md, source_url: d.source_url })),
        note: `Two checks give different opening days. Both say it closes on ${a.closes_md}.`,
      });
    }
    return deadlineRecord(id, intake, group, values);
  });
}

/** A third reading settled it: its records replace all others. */
function settledDeadlines(id, intake, group, resolution, first, second) {
  return resolution.value.map((r) => {
    const matches = [...second, ...first].filter((d) => d.closes_md === r.closes_md
      && !(r.closes_date && d.closes_date && r.closes_date !== d.closes_date));
    return deadlineRecord(id, intake, group, {
      ...r,
      start_term: startTerm(matches.find((d) => d.start_term)?.start_term, intake),
      confidence: matches.some((d) => !r.closes_date || d.closes_date) ? 'checked_twice' : 'checked_once',
    });
  });
}

/** Official pages contradict each other: show the earliest date and leave the choice to a person. */
function unsettledDeadlines(id, intake, group, resolution, first, second, conflicts) {
  const { field } = resolution;
  const choice = UNSETTLED[`${id} ${field}`] ?? {};
  const option = (list) => ({
    value: [...new Set(list.map((d) => d.closes_date ?? d.closes_md))], source_url: list[0]?.source_url ?? null,
  });
  const options = [option(first), option(second)];
  if (choice.closes_md) options.push({ value: [choice.closes_md], source_url: resolution.source_url });
  conflicts.push({ field, options, note: resolution.reason });

  const all = [...first, ...second];
  const isOpen = (d) => !choice.limits?.[d.closes_md];
  const earliest = choice.closes_md
    ? { closes_md: choice.closes_md, source_url: resolution.source_url }
    : all.filter(isOpen).sort(bySeason)[0];
  return [
    deadlineRecord(id, intake, group, {
      ...earliest,
      start_term: startTerm(earliest.start_term, intake),
      limited_to: choice.limited_to,
      note: choice.note ?? 'Official pages disagree',
      confidence: 'checked_once',
    }),
    ...Object.entries(choice.limits ?? {}).map(([day, limited_to]) => deadlineRecord(id, intake, group, {
      ...all.find((d) => d.closes_md === day), start_term: null, limited_to, confidence: 'checked_once',
    })),
  ];
}

/** Days from one day of the year to the next time the other one comes. */
const daysBetween = (from, to) =>
  ((Date.parse(`2027-${to}`) - Date.parse(`2027-${from}`)) / 86_400_000 + 365) % 365;

function mergeDeadlines(id, first, second, conflicts) {
  const result = [];
  for (const intake of INTAKE_NAMES) {
    const found = {};
    const issues = { non_eu: [], eu: [] };
    for (const group of GROUPS) {
      const view = (list) => list.filter((d) => d.intake === intake && ['all', group].includes(d.group));
      const [a, b] = [view(first), view(second)];
      const key = `${id} deadlines.${intake}.${group}`;
      const resolution = resolutions.get(key);
      unused.delete(key);
      const days = (list) => [...new Set(list.map((d) => d.closes_md))].sort();
      if (!resolution) {
        if (!same(days(a), days(b))) throw new Error(`${key}: the checks differ and nothing settles it`);
        found[group] = agreedDeadlines(id, intake, group, a, b, issues[group]);
      } else if (resolution.needs_person || resolution.verdict === 'unclear') {
        found[group] = unsettledDeadlines(id, intake, group, resolution, a, b, issues[group]);
      } else {
        found[group] = settledDeadlines(id, intake, group, resolution, a, b);
      }
    }
    // A settled answer for one group may name a limited date that holds for everyone.
    for (const [group, other] of [GROUPS, [...GROUPS].reverse()]) {
      const resolution = resolutions.get(`${id} deadlines.${intake}.${group}`);
      for (const [i, r] of (resolution?.value ?? []).entries()) {
        if (r.group !== 'all' || !['german_degree', 'other'].includes(r.limited_to)) continue;
        const known = found[other].some((d) => d.closes_md === r.closes_md && d.limited_to === r.limited_to);
        if (!known) found[other].push({ ...found[group][i], group: other });
      }
    }
    if (SPLIT_BY_DEGREE.includes(id)) {
      found.eu.push(...found.non_eu.filter((d) => !d.limited_to).map((d) => ({ ...d, group: 'eu' })));
      issues.eu.push(...issues.non_eu.map((c) => ({ ...c, field: c.field.replace('non_eu', 'eu') })));
    }
    const earlier = EARLIER_EU[`${id} ${intake}`];
    for (const group of earlier ? GROUPS : []) {
      if (group === 'non_eu' && !EARLIER_FOR_ALL.includes(`${id} ${intake}`)) continue;
      const [day, later, why, page = null] = earlier;
      const i = found[group].findIndex((d) => d.closes_md === later && !d.limited_to);
      if (i < 0) throw new Error(`${id} ${intake}: no ${group} deadline on ${later}`);
      const before = found[group][i];
      // Without an address, the page with the earlier day is only named in the note.
      issues[group].push({
        field: `deadlines.${intake}.${group}`, note: why,
        options: [{ value: [day], source_url: page }, { value: [later], source_url: before.source_url }],
      });
      const opensAfterwards = before.opens_md && daysBetween(before.opens_md, day) > 270;
      found[group][i] = {
        ...before, closes_md: day, closes_date: null, basis: 'expected', start_term: null, source_url: page ?? before.source_url,
        ...(opensAfterwards && { opens_md: null, opens_date: null }),
        note: `Official pages disagree. ${why}`, confidence: 'checked_once',
      };
    }
    result.push(...joinGroups(found.non_eu, found.eu, (d) => ({ ...d, group: 'all' })).sort(bySeason));
    conflicts.push(...joinGroups(issues.non_eu, issues.eu, (c) => ({ ...c, field: c.field.replace(/non_eu|eu/, 'all') })));
  }
  return result;
}

function joinGroups(nonEu, eu, forAll) {
  const rest = [...eu];
  const joined = nonEu.map((x) => {
    const i = rest.findIndex((y) => same(forAll(x), forAll(y)));
    if (i < 0) return x;
    rest.splice(i, 1);
    return forAll(x);
  });
  return [...joined, ...rest];
}

// ---------------------------------------------------------------------------
// Facts and fees

const fact = (value, confidence, source_url = null, note = null) => {
  const known = value !== null && value !== undefined;
  return {
    value: known ? value : null,
    confidence: known ? confidence : 'not_confirmed',
    source_url: known ? source_url : null,
    ...(note && { note }),
  };
};

/** If a check opened only one page, that page is the source of every value. */
const onlySource = (check) => (check.sources.length === 1 ? check.sources[0] : null);

/**
 * One value from two checks. `a` and `b` are what the checks read (null = nothing), `old` is the old value.
 * Returns { value, confidence, source_url, conflict }.
 */
function mergeValue(id, field, first, second, a, b, old = null, isSame = same) {
  const key = `${id} ${field}`;
  const resolution = resolutions.get(key);
  unused.delete(key);
  const options = [{ value: a, source_url: onlySource(first) }, { value: b, source_url: onlySource(second) }];
  if (resolution) {
    if (resolution.needs_person || resolution.verdict === 'unclear') {
      return { value: null, conflict: { field, options, note: resolution.reason } };
    }
    const { value, source_url } = resolution;
    return { value, source_url, confidence: [a, b].some((v) => same(v, value)) ? 'checked_twice' : 'checked_once' };
  }
  if (a === null && b === null) return { value: old, confidence: 'not_confirmed', source_url: null };
  if (b === null) return { value: a, confidence: 'checked_once', source_url: options[0].source_url };
  if (a === null) return { value: b, confidence: 'checked_once', source_url: options[1].source_url };
  if (isSame(a, b)) {
    return { value: a, confidence: 'checked_twice', source_url: options[0].source_url ?? options[1].source_url };
  }
  return { value: null, conflict: { field, options, note: null } };
}

function fee(group, amount_eur, confidence, extra = {}) {
  const record = {
    group, amount_eur: amount_eur ?? null, valid_from: null, valid_to: null, note: null, source_url: null,
    confidence: amount_eur === null || amount_eur === undefined ? 'not_confirmed' : confidence,
    ...extra,
  };
  // "Free" is only written when an official page says so.
  if (record.amount_eur === 0 && record.confidence === 'not_confirmed') {
    record.amount_eur = null;
    record.note = sentences(record.note, 'The old data said 0 EUR; no official page confirms it yet.');
  }
  return record;
}

const BEFORE = { valid_to: '2027-summer' };
const AFTER = { valid_from: '2027-winter' };

function mergeTuition(first, second, old, conflicts) {
  const { id } = first;
  const official = first.field_status.tuition_non_eu_per_semester === 'official';
  const read = (field, a) => {
    const merged = mergeValue(id, field, first, second, a ?? null, second[field], null);
    if (merged.conflict) conflicts.push(merged.conflict);
    const page = merged.value === a ? first.tuition_source : second.tuition_source;
    return { ...merged, source_url: resolutions.get(`${id} ${field}`)?.source_url ?? page ?? second.tuition_source };
  };
  const nonEu = read('tuition_non_eu_per_semester', official ? first.tuition_non_eu_per_semester : null);
  const eu = read('tuition_eu_per_semester', first.tuition_eu_per_semester);
  const record = (group, x, extra) =>
    fee(group, x.value, x.confidence, { source_url: x.value === null ? null : x.source_url, ...extra });

  // TUM: new students pay more from winter 2027/28. The program pages now show the new amount.
  const tum = /^WS 2027\/28: (\d+) EUR/.exec(second.tuition_applies_from ?? '');
  if (tum) {
    return [
      record('non_eu', nonEu, BEFORE),
      fee('non_eu', Number(tum[1]), 'checked_once', { ...AFTER, source_url: second.tuition_source }),
      record('eu', eu),
    ];
  }
  // TUM Earth Oriented Space Science: the first check saw the old fee, the second the new one.
  if (id === 3777) {
    return [
      fee('non_eu', first.tuition_non_eu_per_semester, 'checked_twice', { ...BEFORE, source_url: first.tuition_source }),
      record('non_eu', nonEu, AFTER),
      record('eu', eu),
    ];
  }
  // TUM Information Systems: both checks saw only the new fee.
  if (id === 10359) {
    return [
      fee('non_eu', old.tuition_semester, 'not_confirmed', {
        ...BEFORE, note: 'From the old data. The program page shows only the fee from winter 2027/28.',
      }),
      record('non_eu', nonEu, AFTER),
      record('eu', eu),
    ];
  }
  // TUM Information Engineering: see t14.json.
  if (id === 9595) {
    return [
      fee('non_eu', null, 'not_confirmed', {
        note: 'No TUM page states an amount, now or from winter 2027/28. The program page lists only the 97 EUR semester fee. Ask TUM before you apply.',
        source_url: 'https://www.tum.de/en/studies/degree-programs/detail/information-engineering-master-of-science-msc',
      }),
      record('eu', eu),
    ];
  }
  // Lübeck Artificial Intelligence: a fee is planned from winter 2027/28, for everyone.
  if (id === 9003) {
    return [
      fee('all', 0, 'checked_twice', { ...BEFORE, note: 'Only the semester contribution is due.', source_url: nonEu.source_url }),
      fee('all', 2500, 'checked_twice', {
        ...AFTER, note: 'Planned, not final: up to 2,500 EUR, including the semester contribution.', source_url: nonEu.source_url,
      }),
    ];
  }
  if (SRH_PROGRAMS.includes(id)) {
    const present = { ...BEFORE, note: 'Only with admission by 10 January 2027. After that a new fee applies, which is not published yet.' };
    const coming = { ...AFTER, note: 'A new fee applies to admission from 11 January 2027. The amount is not published yet.' };
    return [
      record('non_eu', nonEu, present), fee('non_eu', null, 'not_confirmed', coming),
      record('eu', eu, present), fee('eu', null, 'not_confirmed', coming),
    ];
  }
  if (LMU_PROGRAMS.includes(id)) {
    return [
      record('non_eu', nonEu, BEFORE),
      fee('non_eu', null, 'not_confirmed', {
        ...AFTER, note: 'The press reports that LMU plans tuition for non-EU students from winter 2027/28. No official page confirms it. Ask LMU before you apply.',
      }),
      record('eu', eu),
    ];
  }
  if (SRH_MAYBE.includes(id)) {
    const extra = { ...BEFORE, note: 'Other SRH programs change their fee for admission from 11 January 2027. It may apply here too.' };
    const coming = { ...AFTER, note: extra.note };
    return [
      record('non_eu', nonEu, extra), fee('non_eu', null, 'not_confirmed', coming),
      record('eu', eu, extra), fee('eu', null, 'not_confirmed', coming),
    ];
  }
  // Furtwangen: a new fee for everyone who starts from 2027.
  if (id === 9890) {
    const extra = { valid_from: '2027-summer', note: 'For semesters 1 and 2. The thesis semester costs 2,000 EUR.' };
    return [record('non_eu', nonEu, extra), record('eu', eu, extra)];
  }
  if (nonEu.value === null) return [fee('non_eu', old.tuition_semester, 'not_confirmed'), record('eu', eu)];
  const note = first.tuition_note;
  return [
    record('non_eu', nonEu, { valid_from: startTerm(note), note }),
    record('eu', eu, TUITION_NOTES[`${id} eu`] ? { note: TUITION_NOTES[`${id} eu`] } : {}),
  ];
}

const termName = (term) => {
  const [year, intake] = [Number(term.slice(0, 4)), term.slice(5)];
  return intake === 'winter' ? `winter ${year}/${String(year + 1).slice(2)}` : `summer ${year}`;
};

function mergeContribution(first, second, conflicts) {
  const { id } = first;
  const field = 'semester_contribution_eur';
  const a = first.field_status[field] === 'official' ? first[field] : null;
  const b = second[field];
  const settled = contributions.get(id);
  const merged = mergeValue(id, field, first, second, a, b);
  const extraNote = CONTRIBUTION_NOTES[id];
  if (settled && !NEWER_CONTRIBUTION[id]) {
    const term = /^20\d\d-/.test(settled.term) ? settled.term : null;
    const confidence = [a, b].includes(settled.amount_eur) ? 'checked_twice' : 'checked_once';
    return [fee('all', settled.amount_eur, confidence, {
      valid_from: term, note: sentences(term && `Amount for ${termName(term)}.`, extraNote), source_url: settled.source_url,
    })];
  }
  if (merged.conflict) conflicts.push(merged.conflict);
  const term = NEWER_CONTRIBUTION[id] ?? null;
  if (merged.value !== null || merged.conflict) {
    return [fee('all', merged.value, merged.confidence, {
      valid_from: term, note: sentences(term && `Amount for ${termName(term)}.`, extraNote), source_url: merged.source_url ?? null,
    })];
  }
  // Only the old data has something. It is often a sentence, for example "~355 EUR/semester (incl. ticket)".
  const text = first[field];
  const amount = typeof text === 'string' ? /^~?(\d+(?:\.\d+)?) EUR\/semester/.exec(text)?.[1] : text;
  return [fee('all', amount === undefined || amount === null ? null : Number(amount), 'not_confirmed', {
    note: typeof text === 'string' ? `Old data: ${text}` : null,
  })];
}

// ---------------------------------------------------------------------------
// One program

const sameWords = (a, b) => {
  const words = (text) => text.split(/,| and /).map((w) => w.trim().toLowerCase()).sort();
  return same(words(a), words(b));
};
const winterFirst = (list) => list && [...list].sort().reverse();

function buildProgram(first, second, old) {
  const { id } = first;
  const conflicts = [];
  const official = (field) => (first.field_status[field] === 'official' ? first[field] : null);

  const settle = (field, a, b, oldValue, isSame) => {
    const merged = mergeValue(id, field, first, second, a, b, oldValue, isSame);
    if (merged.conflict) conflicts.push(merged.conflict);
    const reworded = REWORDED[`${id} ${field}`];
    return reworded
      ? fact(reworded.value, 'checked_twice', merged.source_url, reworded.note)
      : fact(merged.value, merged.confidence, merged.source_url);
  };
  // The first check's file already holds the old value where the check found nothing.
  const rated = (field, secondField = field) => settle(secondField, official(field), second[secondField], first[field]);
  const read = (field, isSame) => settle(field, first[field], second[field], null, isSame);
  // Free text is never worded the same twice: keep the first, and never call it a conflict.
  const text = (field) => (first[field]
    ? fact(first[field], 'checked_once', onlySource(first)) : fact(second[field], 'checked_once', onlySource(second)));
  const carried = (value) => fact(value, 'not_confirmed');

  const oldIntakes = INTAKE_NAMES.filter((name) => old.intakeMonths.some((m) => (m >= 9) === (name === 'winter')));
  const intakes = INTAKES[id]
    ? fact(INTAKES[id].value, INTAKES[id].confidence, null, INTAKES[id].note)
    : settle('intakes', winterFirst(first.intakes), winterFirst(second.intakes), oldIntakes.length ? oldIntakes : null);

  const deadlines = mergeDeadlines(id, first.deadlines, second.deadlines, conflicts);
  const tuition = mergeTuition(first, second, old, conflicts);
  let semester_contribution = mergeContribution(first, second, conflicts);
  const coming = COMING_CONTRIBUTION[id];
  if (coming) {
    const [now] = semester_contribution;
    semester_contribution = [
      { ...now, valid_to: '2027-summer' },
      { ...now, amount_eur: coming, valid_from: '2027-winter', valid_to: null, confidence: 'checked_once', note: 'Announced for winter 2027/28.' },
    ];
  }
  const applicationFee = rated('application_fee_eur');

  const chosen = categories.get(id);
  const opinion = secondOpinions.get(id);
  const kept = {
    languages: first.languages && second.languages && !sameWords(first.languages, second.languages)
      ? text('languages') : read('languages', sameWords),
    english_level: read('english_level'),
    ielts: rated('english_ielts', 'ielts'),
    german_level: read('german_required'),
    min_gpa: rated('min_gpa_german'),
    gre: rated('gre'),
    restricted: rated('restricted'),
    vpd: rated('vpd_required'),
    duration_semesters: rated('duration_semesters'),
    ects: rated('ects'),
  };
  unused.delete(`${id} still_offered`);

  return {
    id,
    name: first.name,
    track: first.track ?? null,
    university: first.university,
    cities: [first.city],
    degree: first.degree,
    url: first.url,
    portal_url: first.portal_url ?? null,
    still_offered: first.still_offered,
    category: chosen.category,
    extra_categories: chosen.extra_categories,
    group: KEPT_AS_RELATED.includes(String(id)) ? 'related' : chosen.group,
    ...(chosen.proposal && {
      review: {
        proposal: chosen.proposal,
        second_opinion: opinion?.proposal ?? null,
        reason: chosen.reason,
        cs_share: chosen.cs_share,
        source_url: chosen.source_url,
      },
    }),
    last_checked: first.checked_on,

    deadlines,
    tuition,
    semester_contribution,
    // The checks looked at the fee for non-EU applicants only.
    application_fee: [
      fee('non_eu', applicationFee.value, applicationFee.confidence, {
        note: FEE_NOTES[`${id} application_fee`] ?? null, source_url: applicationFee.source_url,
      }),
      fee('eu', null, 'not_confirmed'),
    ],

    intakes,
    duration_semesters: kept.duration_semesters,
    ects: kept.ects,
    languages: kept.languages,
    english_level: kept.english_level,
    ielts: kept.ielts,
    german_level: kept.german_level,
    min_gpa: kept.min_gpa,
    gpa_note: text('gpa_note'),
    grade_rule: fact(null),
    english_proof: carried(old.english_requirement_detail),
    subject_credits: carried(old.subject_ects),
    gre: kept.gre,
    restricted: kept.restricted,
    interview: carried(old.exam_interview),

    route: carried(old.application_route),
    route_note: text('application_route_note'),
    vpd: kept.vpd,
    route_eu: fact(null),
    vpd_eu: fact(null),

    portal: fact(first.portal_url ?? null, 'not_confirmed', null, old.portal_name ?? null),
    contact: carried(old.contact_email),
    ranks: null,

    sources: [...new Set([...first.sources, ...second.sources])],
    notes: plain(sentences(first.notes, second.notes)),
    conflicts,
    old_data: {
      portal_name: old.portal_name ?? null,
      daad_url: old.daad_url ?? null,
      contact_email: old.contact_email ?? null,
      qs_rank: old.qs_rank ?? null,
      the_rank: old.the_rank ?? null,
      academic_requirements: old.academic_requirements ?? null,
      english_details: old.english_requirement_detail ?? null,
      gpa_type: old.gpa_type ?? null,
      gpa_flexibility: old.gpa_flexibility ?? null,
      min_gpa_direct: old.min_gpa_direct ?? null,
      gpa_details: old.gpa_detail ?? null,
      vpd_details: old.vpd_detail ?? null,
      restriction_details: old.restriction_detail ?? null,
      interview_details: old.exam_interview_detail ?? null,
      tuition_label: old.tuition_label ?? null,
      deadline: deadlines.length ? null : first.old_deadline_unconfirmed ?? null,
    },
  };
}

// ---------------------------------------------------------------------------
// Build, check and write

const ids = new Set(firstCheck.programs.map((p) => p.id));
if (ids.size !== firstCheck.programs.length) throw new Error('A program id appears twice');
for (const [name, rows] of Object.entries({ old: oldById, second: secondById, categories })) {
  if (ids.size !== rows.size || [...ids].some((id) => !rows.has(id))) throw new Error(`Other programs in: ${name}`);
}
for (const id of secondOpinions.keys()) if (!ids.has(id)) throw new Error(`Unknown id ${id} in second opinions`);

const allPrograms = firstCheck.programs.map((p) => buildProgram(p, secondById.get(p.id), oldById.get(p.id)));
for (const [from, to] of Object.entries(MERGED)) {
  const [gone, kept] = [from, to].map((id) => allPrograms.find((p) => String(p.id) === id));
  // Two entries may only become one if they say the same about everything but the city.
  const facts = ({ id: _, cities: _c, notes: _n, old_data: { daad_url: _d, ...old }, ...rest }) => JSON.stringify([rest, old]);
  if (facts(gone) !== facts(kept)) throw new Error(`${from} and ${to} differ in more than the city`);
  kept.cities = [...new Set([...kept.cities, ...gone.cities])];
}
const programs = allPrograms.filter((p) => !REMOVED.includes(String(p.id)) && !Object.hasOwn(MERGED, p.id));
applySelectionCheck();
applyGapCheck();
const removed = allPrograms.filter((p) => REMOVED.includes(String(p.id)))
  .map(({ id, name, university, review }) => ({ id, name, university, reason: review.reason }));
for (const key of unused) console.warn(`Not used, please check: "${key}"`);

function readCheck(folder) {
  const rowsIn = (path) => readdirSync(path).filter((name) => /^[0-9A-Z]+\.jsonl$/.test(name)).sort()
    .flatMap((name) => readFileSync(join(path, name), 'utf8').split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line)));
  const path = join(args.data, folder);
  return {
    answers: byId(rowsIn(path)),
    reviews: new Map(rowsIn(join(path, 'second-reading')).map((r) => [`${r.id} ${r.field}`, r])),
  };
}

/** The words of the checks of 30 December 2026 for the routes. */
function routeName(value) {
  return {
  'University portal': 'Uni portal without VPD',
  'Uni-assist': 'Uni-assist',
  'VPD, then university portal': 'VPD + Uni own portal',
  'University portal, uni-assist for some': 'Uni portal + conditional uni-assist',
  }[value];
}

/** The other fields that no check had confirmed. Values that were confirmed before stay as they are. */
function applyGapCheck() {
  const { answers, reviews } = readCheck('2026-12-30-gap-check');
  const ranks = new Map(readFileSync(join(args.data, '2026-12-30-gap-check', 'rank.jsonl'), 'utf8')
    .split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line)).map((r) => [r.university, r]));

  for (const p of programs) {
    const { facts } = answers.get(p.id);
    const result = (field) => {
      const found = facts[field];
      const review = reviews.get(`${p.id} ${field}`);
      if (!found || review?.verdict === 'unsupported') return fact(null);
      const isWrong = review?.verdict === 'wrong';
      if (isWrong && review.correct_value === null) throw new Error(`No correct value for ${p.id} ${field}`);
      return fact(isWrong ? review.correct_value : found.value, review && !isWrong ? 'checked_twice' : 'checked_once',
        isWrong ? review.url : found.url, review?.correct_detail ?? found.detail);
    };
    const take = (field, next) => {
      if (next.value !== null && p[field].confidence === 'not_confirmed') p[field] = next;
    };

    take('portal', result('portal'));
    if (p.portal.confidence !== 'not_confirmed') p.portal_url = p.portal.value;
    take('contact', result('contact_email'));
    take('english_proof', result('english_tests'));
    for (const field of ['ielts', 'english_level', 'german_level', 'ects', 'duration_semesters', 'vpd_eu']) take(field, result(field));
    const routeEu = result('route_eu');
    take('route_eu', { ...routeEu, value: routeName(routeEu.value) ?? null });

    const grade = result('min_gpa');
    if (typeof grade.value === 'number') take('min_gpa', grade);
    else if (grade.value && p.min_gpa.confidence === 'not_confirmed') {
      p.grade_rule = grade;
      p.min_gpa = fact(null);
    }

    const isHeilbronn = HEILBRONN_FEE.ids.includes(p.id);
    const setFee = (list, group, field) => {
      const found = result(field);
      const at = list.findIndex((f) => f.group === group && (f.amount_eur === null || f.confidence === 'not_confirmed') && !f.valid_from);
      if (at < 0) return;
      if (isHeilbronn && field.startsWith('application_fee')) list[at] = fee(group, null, 'not_confirmed', { note: HEILBRONN_FEE.note });
      else if (found.value !== null) list[at] = { ...list[at], amount_eur: found.value, note: found.note ?? null, source_url: found.source_url, confidence: found.confidence };
    };
    setFee(p.application_fee, 'non_eu', 'application_fee');
    setFee(p.application_fee, 'eu', 'application_fee_eu');
    setFee(p.semester_contribution, 'all', 'semester_contribution');
    setFee(p.tuition, 'non_eu', 'tuition_non_eu');
    setFee(p.tuition, 'eu', 'tuition_eu');

    // The portal shows its dates by citizenship; they were read as an applicant from outside the EU.
    if (SRH_DEADLINES.ids.includes(p.id)) {
      const { url } = facts.deadlines;
      const last = { limited_to: null, opens_md: null, opens_date: null, basis: 'stated', note: SRH_DEADLINES.note, source_url: url, confidence: 'checked_twice' };
      p.deadlines = [
        { intake: 'summer', group: 'non_eu', ...last, closes_md: '03-31', closes_date: '2027-03-31', start_term: '2027-summer' },
        { intake: 'winter', group: 'non_eu', ...last, closes_md: '09-30', closes_date: '2027-09-30', start_term: '2027-winter' },
      ];
    }
    p.cities = CITIES[p.id] ?? p.cities;
    const rank = ranks.get(p.university);
    if (!rank) throw new Error(`No ranks for ${p.university}`);
    p.ranks = { qs: rank.qs, the: rank.the, qs_url: rank.qs_url, the_url: rank.the_url };

    p.sources = [...new Set([...p.sources, ...['portal', 'contact', 'english_proof', 'min_gpa', 'grade_rule', 'ielts', 'english_level',
      'german_level', 'ects', 'duration_semesters', 'route_eu', 'vpd_eu'].map((field) => p[field].source_url).filter(Boolean)])];
  }
}

/**
 * How applicants are selected and where they apply, from the check of 30 December 2026.
 * Fields that the first two checks had confirmed stay as they are. Where the official pages say nothing,
 * an old value that would calm the student ("None", "Not required", "No-NC", VPD "No") is dropped, and an
 * old warning (an interview, NC, a conditional GRE) stays, marked as not confirmed.
 */
function applySelectionCheck() {
  const { answers, reviews } = readCheck('2026-12-30-selection-check');
  const CALMING = { interview: 'None', gre: 'Not required', restricted: 'No-NC', vpd: 'No' };

  const answerFor = (id, field, found) => {
    const key = `${id} ${field}`;
    const review = reviews.get(key);
    const fix = SELECTION_FIXES[key];
    if (fix) return fact(fix.value, 'checked_once', review?.url ?? found?.url, fix.detail);
    if (!found || review?.verdict === 'unsupported') return fact(null);
    const isWrong = review?.verdict === 'wrong';
    if (isWrong && !review.correct_value) throw new Error(`No correct value for ${key}`);
    const value = isWrong ? review.correct_value : found.value;
    return fact(
      field.startsWith('route') ? routeName(value) : value,
      review && !isWrong ? 'checked_twice' : 'checked_once',
      isWrong ? review.url : found.url,
      review?.correct_detail ?? found.detail,
    );
  };

  for (const p of programs) {
    const answer = answers.get(p.id);
    if (!answer) throw new Error(`Program ${p.id} is missing in the selection check`);
    for (const [field, found] of Object.entries(answer.facts)) {
      if (p[field].confidence !== 'not_confirmed') continue;
      const next = answerFor(p.id, field, found);
      const isWarning = p[field].value !== null && p[field].value !== CALMING[field];
      if (next.value !== null || !isWarning) p[field] = next;
    }
    p.sources = [...new Set([...p.sources, ...['interview', 'gre', 'restricted', 'subject_credits', 'route', 'vpd', 'route_eu', 'vpd_eu']
      .map((field) => p[field].source_url).filter(Boolean)])];
  }
}

/** Indented JSON, with each small record on one line so that changes are easy to review. */
function format(value, indent = '') {
  const isNested = (v) => v !== null && typeof v === 'object';
  if (!isNested(value)) return JSON.stringify(value);
  const items = Array.isArray(value) ? value.map((v) => ['', v])
    : Object.entries(value).map(([k, v]) => [`${JSON.stringify(k)}: `, v]);
  const [open, close] = Array.isArray(value) ? '[]' : '{}';
  const small = 'confidence' in value || items.length === 0
    || (Array.isArray(value) && !value.some(isNested) && JSON.stringify(value).length < 100);
  if (small) return open + items.map(([k, v]) => k + JSON.stringify(v)).join(', ') + close;
  const inner = `${indent} `;
  return `${open}\n${items.map(([k, v]) => inner + k + format(v, inner)).join(',\n')}\n${indent}${close}`;
}

const file = {
  format_version: 1,
  checked_on: firstCheck.checked_on,
  source_commit: firstCheck.source_commit,
  programs,
};
writeFileSync(args.out, `${format(file)}\n`);
// So that a student who saved one of them can be told why it is gone.
writeFileSync(join(dirname(args.out), 'removed-programs.json'), `${JSON.stringify(removed, null, 2)}\n`);
// So that saved shortlists, notes and links with the old number keep working.
writeFileSync(join(dirname(args.out), 'merged-programs.json'), `${JSON.stringify(MERGED, null, 2)}\n`);
const count = (list) => programs.reduce((sum, p) => sum + list(p).length, 0);
console.log(`${args.out}: ${programs.length} programs, ${count((p) => p.deadlines)} deadlines, `
  + `${count((p) => p.tuition)} tuition records, ${count((p) => p.conflicts)} conflicts`);

if (args.report) writeFileSync(args.report, `${JSON.stringify(buildReport(), null, 1)}\n`);

// ---------------------------------------------------------------------------
// Report for the person who reviews the draft

function buildReport() {
  const counts = {};
  const add = (field, confidence) => {
    counts[field] ??= { checked_twice: 0, checked_once: 0, not_confirmed: 0 };
    counts[field][confidence] += 1;
  };
  const changes = [];
  const today = file.checked_on;
  const nextClosing = (d) => {
    if (d.closes_date >= today) return d.closes_date;
    const thisYear = `${today.slice(0, 4)}-${d.closes_md}`;
    return thisYear >= today ? thisYear : `${Number(today.slice(0, 4)) + 1}-${d.closes_md}`;
  };

  for (const p of programs) {
    const old = oldById.get(p.id);
    const row = (field, from, to, record, extra = {}) => changes.push({
      id: p.id, program: p.name, university: p.university, field, old: from, new: to,
      confidence: record.confidence, source_url: record.source_url, ...extra,
    });
    for (const [field, value] of Object.entries(p)) {
      if (value && typeof value === 'object' && 'confidence' in value) add(field, value.confidence);
    }
    for (const field of ['deadlines', 'tuition', 'semester_contribution', 'application_fee']) {
      for (const record of p[field]) {
        add(field === 'deadlines' ? field : `${field}.${record.group}`, record.confidence);
      }
    }

    const oldIntakes = INTAKE_NAMES.filter((name) => old.intakeMonths.some((m) => (m >= 9) === (name === 'winter')));
    const facts = [
      ['ielts', old.ielts], ['ects', old.ects], ['duration_semesters', old.duration], ['gre', old.gre],
      ['vpd', old.vpd_required], ['restricted', old.restricted], ['min_gpa', old.min_gpa],
      ['intakes', oldIntakes.length ? oldIntakes : null],
    ];
    for (const [field, from] of facts) if (!same(from ?? null, p[field].value)) row(field, from ?? null, p[field].value, p[field]);

    const [applicationFee] = p.application_fee;
    if (old.fee !== applicationFee.amount_eur) row('application_fee.non_eu', old.fee, applicationFee.amount_eur, applicationFee);
    for (const f of p.tuition.filter((x) => x.group !== 'eu' && x.amount_eur !== old.tuition_semester)) {
      row('tuition_per_semester.non_eu', old.tuition_semester, f.amount_eur, f, { valid_from: f.valid_from, valid_to: f.valid_to });
    }
    const [contribution] = p.semester_contribution;
    const oldAmount = /\d[\d,]*(?:\.\d+)?/.exec(old.semester_contribution ?? '')?.[0].replace(',', '');
    if ((oldAmount ? Number(oldAmount) : null) !== contribution.amount_eur) {
      row('semester_contribution', old.semester_contribution, contribution.amount_eur, contribution);
    }

    // The old data has one date for everyone; the new data has dates for each intake and group.
    for (const group of GROUPS) {
      const usable = p.deadlines.filter((d) => ['all', group].includes(d.group)
        && (!d.limited_to || (group === 'eu' && d.limited_to === 'no_visa_needed')));
      const next = usable.map((d) => [nextClosing(d), d]).sort(([a], [b]) => a.localeCompare(b))[0];
      if (old.deadline === (next?.[0] ?? null)) continue;
      row(`next_deadline.${group}`, old.deadline, next?.[0] ?? null,
        next?.[1] ?? { confidence: 'not_confirmed', source_url: null }, {
          intake: next?.[1].intake ?? null,
          basis: next ? (next[1].closes_date === next[0] ? 'stated' : 'expected') : null,
          old_day_is_still_a_deadline: usable.some((d) => d.closes_md === old.deadline?.slice(5)),
        });
    }
  }
  const changesPerField = {};
  for (const { field } of changes) changesPerField[field] = (changesPerField[field] ?? 0) + 1;
  return {
    built_from: 'data/programs.json', checked_on: today, programs: programs.length,
    units: 'tuition and contribution: EUR per semester (old: tuition_semester); application fee: EUR once',
    counts_per_confidence: counts,
    changes_per_field: changesPerField,
    conflicts: programs.flatMap((p) => p.conflicts.map((c) => ({ id: p.id, program: p.name, university: p.university, ...c }))),
    different_years: yearIssues,
    changes,
  };
}
