#!/usr/bin/env node
// Builds data/programs.json. The format is described in docs/data-format.md.
//
//   node scripts/convert-data.mjs --check <first-check.json> [--old data/studienatlas_masters.json]
//     [--second <second-check.json>] [--categories <file>] [--conflicts <file>] [--out data/programs.json]
//
// --second      same layout as the first check
// --categories  [{ "id": 1, "category": "...", "extra_categories": [], "group": "core" }]
// --conflicts   [{ "id": 1, "conflicts": [{ "field", "options", "note" }] }]; replaces the
//               conflicts found automatically for that program ([] = all settled)

import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    check: { type: 'string' },
    old: { type: 'string', default: 'data/studienatlas_masters.json' },
    second: { type: 'string' },
    categories: { type: 'string' },
    conflicts: { type: 'string' },
    out: { type: 'string', default: 'data/programs.json' },
  },
});
if (!args.check) throw new Error('Give the first check with --check <file>');

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const byId = (rows) => new Map(rows.map((row) => [row.id, row]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------------------
// Facts that the check states only in free text. Reviewed by hand on 2026-12-29.

// Deadlines that do not apply to everyone in their group. Key: id, intake, group, closing day
// (and opening day where two records close on the same day).
const LIMITED = {
  german_degree: [
    '6274 winter eu 08-01', '6274 summer eu 02-01', '3903 winter eu 09-15', '3799 winter eu 05-15',
    '3799 summer eu 11-15', '10332 winter eu 09-15', '9626 winter all 06-15 06-01', '11277 winter eu 08-01',
    '9043 summer eu 02-26', '9043 winter eu 08-21', '9042 summer eu 02-26', '9042 winter eu 08-21',
    '9046 summer eu 02-26', '9046 winter eu 08-21', '10334 winter all 07-15', '3614 winter all 07-15',
    '3614 summer all 01-15', '11087 winter all 07-15', '9061 winter eu 09-15', '4427 winter eu 07-15',
    '4427 summer eu 01-15', '4429 winter eu 07-15', '4429 summer eu 01-15', '5625 summer all 02-15',
    '5625 winter all 08-15', '5616 summer all 02-15', '5616 winter all 08-15', '8353 winter all 07-15',
    '8353 summer all 01-15', '4162 winter all 08-31', '11031 winter eu 05-15', '11031 winter eu 07-15',
  ],
  no_visa_needed: ['8406 winter all 05-15', '8406 winter all 09-30'],
  scholarship: ['7169 winter non_eu 01-15', '7169 winter eu 02-15', '11188 winter all 01-07'],
  early_bird: ['7169 winter all 12-01'],
  // German residence permit; already studying in Germany; advanced entry; one track; one-off date
  other: [
    '4632 winter all 09-15', '4632 summer all 03-31', '7670 winter eu 07-15', '11006 summer non_eu 11-01',
    '11006 summer eu 01-15', '10470 summer all 01-15', '3799 summer eu 12-15',
  ],
};
const limits = new Map(
  Object.entries(LIMITED).flatMap(([limit, keys]) => keys.map((key) => [key, limit])),
);
const usedLimits = new Set();

// Closing times other than 23:59 in Germany. Etc/GMT-2 is the IANA name for UTC+2.
const CLOSING_TIMES = {
  '10527 winter all 01-05': { closes_time: '15:00', time_zone: 'Etc/GMT-2' },
  '11188 winter all 01-07': { closes_time: '18:00' },
};

const TUM_FEES_PAGE = 'https://www.tum.de/en/studies/fees/tuition';

// ---------------------------------------------------------------------------
// Small helpers

const fact = (value, confidence, source_url = null) =>
  value === null || value === undefined
    ? { value: null, confidence: 'not_confirmed', source_url: null }
    : { value, confidence, source_url };

/** "WS 2027/28" -> "2027-winter", "SS 2027" -> "2027-summer", "Fall 2027" -> "2027-winter" */
function startTerm(text, intake = null) {
  const match = /^(WS|SS|Fall|Autumn)?\s*(\d{4})/.exec(text ?? '');
  if (!match) {
    if (text && intake) throw new Error(`Unknown start term: ${text}`);
    return null;
  }
  const season = match[1] ? (match[1] === 'SS' ? 'summer' : 'winter') : intake;
  return season && `${match[2]}-${season}`;
}

function fee(group, amount_eur, confidence, extra = {}) {
  const record = {
    group, amount_eur, valid_from: null, valid_to: null, note: null, source_url: null,
    confidence: amount_eur === null ? 'not_confirmed' : confidence,
    ...extra,
  };
  // "Free" is only written when an official page says so.
  if (record.amount_eur === 0 && record.confidence === 'not_confirmed') {
    record.amount_eur = null;
    record.note = [record.note, 'The old data said 0 EUR; no official page confirms it yet.']
      .filter(Boolean).join(' ');
  }
  return record;
}

// ---------------------------------------------------------------------------
// One check + the old data -> one program

function convertDeadline(id, d) {
  const key = `${id} ${d.intake} ${d.group} ${d.closes_md}`;
  const limitKey = [`${key} ${d.opens_md}`, key].find((k) => limits.has(k));
  if (limitKey) usedLimits.add(limitKey);
  return {
    intake: d.intake,
    group: d.group,
    limited_to: limits.get(limitKey) ?? null,
    opens_md: d.opens_md ?? null,
    opens_date: d.opens_date ?? null,
    closes_md: d.closes_md,
    closes_date: d.closes_date ?? null,
    basis: d.closes_date ? 'stated' : 'expected',
    start_term: startTerm(d.start_term, d.intake),
    ...CLOSING_TIMES[key],
    note: d.note ?? null,
    source_url: d.source_url ?? null,
    confidence: 'checked_once',
  };
}

function convertTuition(p, old, confidence) {
  const nonEu = p.tuition_non_eu_per_semester ?? null;
  const eu = p.tuition_eu_per_semester ?? null;
  const note = p.tuition_note ?? null;
  const source_url = p.tuition_source ?? null;
  const euRecord = fee('eu', eu, 'checked_once', { source_url: eu === null ? null : source_url });
  const before = { valid_to: '2027-summer' };
  const after = { valid_from: '2027-winter' };

  // TUM: the new fee was matched to each program by its current rate.
  const tumNew = p.tuition_non_eu_per_semester_from_ws_2027_28;
  if (tumNew) {
    return [
      fee('non_eu', nonEu, confidence, { ...before, source_url }),
      fee('non_eu', tumNew, 'checked_once', {
        ...after,
        note: 'TUM charges 4,600 or 6,800 EUR from winter 2027/28. The amount for this program was matched from its current fee.',
        source_url: TUM_FEES_PAGE,
      }),
      euRecord,
    ];
  }
  // TUM Information Systems: the page already shows only the new fee.
  if (p.id === 10359 && nonEu === 6800) {
    return [
      fee('non_eu', old.tuition_semester, 'not_confirmed', {
        ...before, note: 'From the old data. The program page shows only the fee from winter 2027/28.',
      }),
      fee('non_eu', nonEu, confidence, { ...after, source_url }),
      euRecord,
    ];
  }
  // Lübeck Artificial Intelligence: a fee is planned from winter 2027/28, for everyone.
  if (p.id === 9003 && nonEu === 2500 && eu === 2500) {
    return [
      fee('all', 0, confidence, { ...before, note: 'Only the semester contribution is due.', source_url }),
      fee('all', nonEu, confidence, {
        ...after, note: 'Planned: up to 2,500 EUR, including the semester contribution.', source_url,
      }),
    ];
  }
  return [
    fee('non_eu', nonEu, confidence, {
      valid_from: startTerm(note), note, source_url: confidence === 'not_confirmed' ? null : source_url,
    }),
    euRecord,
  ];
}

function convertProgram(p, old) {
  // If the check opened only one page, that page is the source of every value.
  const onlySource = p.sources.length === 1 ? p.sources[0] : null;
  const status = (field) => (p.field_status[field] === 'official' ? 'checked_once' : 'not_confirmed');
  const rated = (field) =>
    fact(p[field], status(field), status(field) === 'checked_once' ? onlySource : null);
  const checked = (value) => fact(value, 'checked_once', onlySource);
  const carried = (value) => fact(value, 'not_confirmed');
  const sourceOf = (field) => ({ source_url: status(field) === 'checked_once' ? onlySource : null });

  const oldIntakes = [
    ...(old.intakeMonths.some((m) => m >= 9) ? ['winter'] : []),
    ...(old.intakeMonths.some((m) => m < 9) ? ['summer'] : []),
  ];

  return {
    id: p.id,
    name: p.name,
    track: p.track ?? null,
    university: p.university,
    cities: [p.city],
    degree: p.degree,
    url: p.url,
    portal_url: p.portal_url ?? null,
    still_offered: p.still_offered,
    category: null,
    extra_categories: [],
    group: null,
    last_checked: p.checked_on,

    deadlines: p.deadlines.map((d) => convertDeadline(p.id, d)),
    tuition: convertTuition(p, old, status('tuition_non_eu_per_semester')),
    semester_contribution: [
      fee('all', p.semester_contribution_eur, status('semester_contribution_eur'),
        sourceOf('semester_contribution_eur')),
    ],
    // The check looked at the fee for non-EU applicants only.
    application_fee: [
      fee('non_eu', p.application_fee_eur, status('application_fee_eur'), sourceOf('application_fee_eur')),
      fee('eu', null, 'not_confirmed'),
    ],

    intakes: p.intakes
      ? checked([...p.intakes].sort().reverse())
      : carried(oldIntakes.length ? oldIntakes : null),
    duration_semesters: rated('duration_semesters'),
    ects: rated('ects'),
    languages: checked(p.languages),
    english_level: checked(p.english_level),
    ielts: rated('english_ielts'),
    german_level: checked(p.german_required),
    min_gpa: rated('min_gpa_german'),
    gpa_note: checked(p.gpa_note),
    subject_credits: carried(old.subject_ects),
    gre: rated('gre'),
    restricted: rated('restricted'),
    interview: carried(old.exam_interview),

    route: carried(old.application_route),
    route_note: checked(p.application_route_note),
    vpd: rated('vpd_required'),
    route_eu: fact(null),
    vpd_eu: fact(null),

    sources: p.sources,
    notes: p.notes ?? null,
    conflicts: [],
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
      deadline: p.old_deadline_unconfirmed ?? null,
    },
  };
}

// ---------------------------------------------------------------------------
// Two checks -> one program. Agreement raises confidence; disagreement keeps the
// first value and adds a conflict. A value found by only one check stays checked_once.

const isChecked = (record) => record.confidence !== 'not_confirmed';
// Free text is never worded the same twice, so a different wording is not a conflict.
const TEXT_FACTS = ['languages', 'gpa_note', 'route_note'];

function mergeRecords(first, second, field, describe, conflicts) {
  const merged = [];
  const groups = Map.groupBy([...first.map((r) => [r, 0]), ...second.map((r) => [r, 1])],
    ([r]) => field(r));
  for (const [name, rows] of groups) {
    const a = rows.filter(([, side]) => side === 0).map(([r]) => r);
    const b = rows.filter(([, side]) => side === 1).map(([r]) => r);
    const aChecked = a.filter(isChecked);
    const bChecked = b.filter(isChecked);
    if (!aChecked.length) {
      merged.push(...(bChecked.length ? bChecked : a.length ? a : b));
      continue;
    }
    const bValues = bChecked.map(describe);
    const aValues = aChecked.map(describe);
    merged.push(...a.map((r) =>
      isChecked(r) && bValues.some((v) => same(v, describe(r))) ? { ...r, confidence: 'checked_twice' } : r));
    const differs = bValues.some((v) => !aValues.some((w) => same(v, w)))
      || aValues.some((v) => !bValues.some((w) => same(v, w)));
    if (bChecked.length && differs) {
      const option = (list) => ({ value: list.map(describe), source_url: list[0].source_url });
      conflicts.push({ field: name, options: [option(aChecked), option(bChecked)], note: null });
    }
  }
  return merged;
}

function mergePrograms(a, b) {
  const conflicts = [];
  const out = { ...a, last_checked: a.last_checked > b.last_checked ? a.last_checked : b.last_checked };
  for (const [field, x] of Object.entries(a)) {
    const y = b[field];
    if (!x || typeof x !== 'object' || !('confidence' in x) || !isChecked(y)) continue;
    if (!isChecked(x)) out[field] = y;
    else if (same(x.value, y.value)) out[field] = { ...x, confidence: 'checked_twice' };
    else if (!TEXT_FACTS.includes(field)) {
      const option = ({ value, source_url }) => ({ value, source_url });
      conflicts.push({ field, options: [option(x), option(y)], note: null });
    }
  }
  if (a.still_offered !== b.still_offered) {
    conflicts.push({
      field: 'still_offered',
      options: [a, b].map((p) => ({ value: p.still_offered, source_url: p.url })),
      note: null,
    });
  }
  out.deadlines = mergeRecords(a.deadlines, b.deadlines,
    (d) => `deadlines.${d.intake}.${d.group}`, (d) => d.closes_md, conflicts);
  for (const name of ['tuition', 'semester_contribution', 'application_fee']) {
    out[name] = mergeRecords(a[name], b[name],
      (f) => `${name}.${f.group}`, (f) => [f.amount_eur, f.valid_from, f.valid_to], conflicts);
  }
  out.sources = [...new Set([...a.sources, ...b.sources])];
  out.notes = [...new Set([a.notes, b.notes].filter(Boolean))].join(' ') || null;
  out.conflicts = conflicts;
  return out;
}

// ---------------------------------------------------------------------------
// Build, check and write

const check = readJson(args.check);
const second = args.second ? readJson(args.second) : null;
const oldById = byId(readJson(args.old).programs);
const secondById = byId(second?.programs ?? []);
const categories = byId(args.categories ? readJson(args.categories) : []);
const conflicts = byId(args.conflicts ? readJson(args.conflicts) : []);

const programs = check.programs.map((p) => {
  const old = oldById.get(p.id);
  if (!old) throw new Error(`Program ${p.id} is not in the old data`);
  let program = convertProgram(p, old);
  if (secondById.has(p.id)) program = mergePrograms(program, convertProgram(secondById.get(p.id), old));
  const chosen = categories.get(p.id);
  if (chosen) {
    program.category = chosen.category ?? null;
    program.extra_categories = chosen.extra_categories ?? [];
    program.group = chosen.group ?? null;
  }
  if (conflicts.has(p.id)) program.conflicts = conflicts.get(p.id).conflicts;
  return program;
});

const ids = new Set(programs.map((p) => p.id));
if (ids.size !== programs.length) throw new Error('A program id appears twice');
for (const [name, rows] of Object.entries({ old: oldById, second: secondById, categories, conflicts })) {
  if (name === 'old' && ids.size !== rows.size) throw new Error('A program from the old data is missing');
  for (const id of rows.keys()) if (!ids.has(id)) throw new Error(`Unknown id ${id} in ${name}`);
}
for (const key of limits.keys()) {
  if (!usedLimits.has(key)) console.warn(`Check the LIMITED list: no deadline matches "${key}"`);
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
  checked_on: [check.checked_on, second?.checked_on].filter(Boolean).sort().at(-1),
  source_commit: check.source_commit,
  programs,
};
writeFileSync(args.out, `${format(file)}\n`);

const count = (list) => programs.reduce((sum, p) => sum + list(p).length, 0);
console.log(`${args.out}: ${programs.length} programs, ${count((p) => p.deadlines)} deadlines, `
  + `${count((p) => p.tuition)} tuition records, ${count((p) => p.conflicts)} conflicts`);
