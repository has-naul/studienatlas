#!/usr/bin/env node
// Checks the program data before a release. The format is described in docs/data-format.md.
//
//   npm run check-data [file]      (default: data/programs.json)
//
// Errors stop the release (exit code 1). Warnings are only printed.
// When src/data/schema.ts changes, change FIELDS and CHOICES below too.

import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Allowed values, the same as the types in src/data/schema.ts (compared in tests/check-data.test.ts). */
export const CHOICES = {
  confidence: ['checked_twice', 'checked_once', 'not_confirmed'],
  intake: ['winter', 'summer'],
  applicantGroup: ['all', 'non_eu', 'eu'],
  limit: ['german_degree', 'no_visa_needed', 'scholarship', 'early_bird', 'other'],
  basis: ['stated', 'expected'],
  cefr: ['A1', 'A2', 'B1', 'B2', 'B2+', 'C1', 'C2'],
  route: [
    'Uni portal without VPD', 'VPD + Uni own portal', 'Uni-assist', 'Uni-assist + VPD',
    'Uni portal + conditional uni-assist',
  ],
  vpd: ['Yes', 'No', 'Conditional'],
  category: [
    'Computer Science', 'Artificial Intelligence and Machine Learning', 'Data Science and Analytics',
    'Cybersecurity', 'Software Engineering and Web', 'Information Systems and Business Informatics',
    'Human-Computer Interaction, Media and Games', 'Computer Engineering and Embedded Systems',
    'Robotics and Autonomous Systems', 'Bio-, Health and Geoinformatics',
  ],
  programGroup: ['core', 'related', 'review'],
  proposal: ['keep', 'relabel', 'remove'],
  gre: ['Not required', 'Conditional', 'Required'],
  restricted: ['NC', 'No-NC'],
  gradeRule: ['Points', 'No minimum'],
  interview: ['None', 'Interview', 'Written / Online test', 'Test + Interview'],
  gpaType: ['Fixed cutoff', 'Points / Aptitude', 'No fixed min', 'Check site'],
  gpaFlexibility: ['strict', 'alternative_route', 'tiered'],
};

// Above these amounts (EUR) a fee is taken for a typing mistake.
const MAX_TUITION = 25_000; // per semester
const MAX_CONTRIBUTION = 1_000; // per semester
const MAX_APPLICATION_FEE = 500;
const OLD_CHECK_DAYS = 200;
// A release with far fewer programs or deadlines than now means that data was lost.
const MIN_PROGRAMS = 265;
const MIN_SHARE_KNOWN = 0.8;
const MIN_LIMITED_DEADLINES = 80;

// ---------------------------------------------------------------------------
// Checks for one value. Each gets the value and `report(where, problem)`.

const show = (value) => {
  const text = JSON.stringify(value) ?? 'nothing';
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
};

const text = (v, report) => {
  if (typeof v !== 'string') report('', `should be text, but is ${show(v)}`);
  else if (!v.trim()) report('', 'is empty');
};

const yesNo = (v, report) => {
  if (typeof v !== 'boolean') report('', `should be true or false, but is ${show(v)}`);
};

const number = (min, max, unit = '') => (v, report) => {
  if (typeof v === 'string') report('', `should be a number, but is the text ${show(v)}`);
  else if (typeof v !== 'number') report('', `should be a number, but is ${show(v)}`);
  else if (v < min || v > max) report('', `is ${v}${unit}, outside the possible range ${min} to ${max}`);
};

const wholeNumber = (v, report) => {
  if (!Number.isInteger(v) || v < 1) report('', `should be a whole number, but is ${show(v)}`);
};

const exactly = (wanted) => (v, report) => {
  if (v !== wanted) report('', `should be ${show(wanted)}, but is ${show(v)}`);
};

const oneOf = (choices) => (v, report) => {
  if (!choices.includes(v)) report('', `${show(v)} is not one of the allowed values: ${choices.join(', ')}`);
};

const pattern = (regex, example) => (v, report) => {
  if (typeof v !== 'string' || !regex.test(v)) report('', `should look like ${example}, but is ${show(v)}`);
};

const url = (v, report) => {
  const parsed = typeof v === 'string' && !/\s/.test(v) && URL.canParse(v) ? new URL(v) : null;
  if (!parsed || !/^https?:\/\//i.test(v)) report('', `should be a web address starting with http:// or https://, but is ${show(v)}`);
};

const timeZone = (v, report) => {
  try {
    if (typeof v !== 'string') throw new RangeError();
    new Intl.DateTimeFormat('en', { timeZone: v });
  } catch {
    report('', `should be a time zone such as "Europe/Berlin", but is ${show(v)}`);
  }
};

const isDate = (v) => {
  if (typeof v !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(v);
};

const date = (v, report) => {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) {
    report('', `should be a date like "2027-07-15", but is ${show(v)}`);
  } else if (!isDate(v)) report('', `${show(v)} is not a possible date`);
};

const monthDay = (v, report) => {
  if (typeof v !== 'string' || !/^\d\d-\d\d$/.test(v)) {
    report('', `should be a month and day like "07-15", but is ${show(v)}`);
  } else if (!isDate(`2028-${v}`)) report('', `${show(v)} is not a possible day`); // 2028 has a 29 February
};

const orNull = (check) => (v, report) => {
  if (v !== null) check(v, report);
};

const optional = (check) => Object.assign((v, report) => check(v, report), { optional: true });

const listOf = (check, { notEmpty = false } = {}) => (v, report) => {
  if (!Array.isArray(v)) {
    report('', `should be a list, but is ${show(v)}`);
    return;
  }
  if (notEmpty && v.length === 0) report('', 'is an empty list');
  v.forEach((item, i) => check(item, (where, problem, level) => report(` #${i + 1}${where}`, problem, level)));
};

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const record = (fields, extra = () => {}) => (v, report) => {
  if (!isRecord(v)) {
    report('', `should be a record with fields, but is ${show(v)}`);
    return;
  }
  for (const [name, check] of Object.entries(fields)) {
    if (v[name] !== undefined) check(v[name], (where, problem, level) => report(`.${name}${where}`, problem, level));
    else if (!check.optional) report(`.${name}`, 'is missing');
  }
  for (const name of Object.keys(v)) {
    if (!Object.hasOwn(fields, name)) report(`.${name}`, 'is not a known field; is the name misspelled?', 'warning');
  }
  extra(v, report);
};

// ---------------------------------------------------------------------------
// The format

const isChecked = (r) => r.confidence === 'checked_once' || r.confidence === 'checked_twice';
const startTerm = pattern(/^20\d\d-(winter|summer)$/, '"2027-winter"');

const fact = (check) =>
  record(
    {
      value: orNull(check),
      confidence: oneOf(CHOICES.confidence),
      source_url: orNull(url),
      note: optional(text),
    },
    (f, report) => {
      if (f.value === null && isChecked(f)) {
        report('', `has no value but is marked ${f.confidence}; an unknown value must be not_confirmed`);
      }
    },
  );

const fees = (max) =>
  listOf(record(
    {
      group: oneOf(CHOICES.applicantGroup),
      amount_eur: orNull(number(0, max, ' EUR')),
      valid_from: orNull(startTerm),
      valid_to: orNull(startTerm),
      note: orNull(text),
      source_url: orNull(url),
      confidence: oneOf(CHOICES.confidence),
    },
    (f, report) => {
      if (f.amount_eur === null && isChecked(f)) {
        report('.amount_eur', `has no value but is marked ${f.confidence}; an unknown value must be not_confirmed`);
      }
    },
  ));

const deadline = record(
  {
    intake: oneOf(CHOICES.intake),
    group: oneOf(CHOICES.applicantGroup),
    limited_to: orNull(oneOf(CHOICES.limit)),
    opens_md: orNull(monthDay),
    opens_date: orNull(date),
    closes_md: monthDay,
    closes_date: orNull(date),
    basis: oneOf(CHOICES.basis),
    later_years_md: optional(orNull(monthDay)),
    start_term: orNull(startTerm),
    closes_time: optional(pattern(/^([01]\d|2[0-3]):[0-5]\d$/, '"15:00"')),
    time_zone: optional(timeZone),
    note: orNull(text),
    source_url: orNull(url),
    confidence: oneOf(CHOICES.confidence),
  },
  (d, report) => {
    for (const side of ['opens', 'closes']) {
      const [full, day] = [d[`${side}_date`], d[`${side}_md`]];
      if (isDate(full) && typeof day === 'string' && full.slice(5) !== day) {
        report(`.${side}_date`, `${show(full)} does not match ${side}_md ${show(day)}`);
      }
    }
    if (isDate(d.opens_date) && isDate(d.closes_date) && d.opens_date > d.closes_date) {
      report('.opens_date', `opens on ${d.opens_date}, after it closes on ${d.closes_date}`);
    }
    if (d.later_years_md !== undefined && d.closes_date === null) {
      report('.later_years_md', 'only makes sense beside a one-time closes_date');
    }
    if (d.basis === 'stated' && d.closes_date === null) {
      report('.basis', 'is "stated", but closes_date has no year');
    } else if (d.basis === 'expected' && isDate(d.closes_date)) {
      report('.basis', 'is "expected", but closes_date gives the year; it should be "stated"');
    }
    if (d.source_url === null) {
      report('.source_url', `is missing: a deadline must name the page it was read on (confidence: ${d.confidence})`);
    }
  },
);

const conflict = record({
  field: text,
  options: listOf(record({
    value: () => {},
    source_url: orNull(url),
  }), { notEmpty: true }),
  note: orNull(text),
});

const gpa = number(1, 4);
const nullableText = orNull(text);

const program = record({
  id: wholeNumber,
  name: text,
  track: nullableText,
  university: text,
  cities: listOf(text, { notEmpty: true }),
  degree: text,
  url,
  portal_url: orNull(url),
  still_offered: yesNo,
  category: orNull(oneOf(CHOICES.category)),
  extra_categories: listOf(oneOf(CHOICES.category)),
  group: orNull(oneOf(CHOICES.programGroup)),
  review: optional(record({
    proposal: oneOf(CHOICES.proposal),
    second_opinion: orNull(oneOf(CHOICES.proposal)),
    reason: text,
    cs_share: orNull(text),
    source_url: orNull(url),
  })),
  last_checked: date,

  deadlines: listOf(deadline),
  tuition: fees(MAX_TUITION),
  semester_contribution: fees(MAX_CONTRIBUTION),
  application_fee: fees(MAX_APPLICATION_FEE),

  intakes: fact(listOf(oneOf(CHOICES.intake), { notEmpty: true })),
  duration_semesters: fact(number(1, 12)),
  ects: fact(number(30, 300)),
  languages: fact(text),
  english_level: fact(oneOf(CHOICES.cefr)),
  ielts: fact(number(4, 9)),
  german_level: fact(oneOf([...CHOICES.cefr, 'none'])),
  min_gpa: fact(gpa),
  gpa_note: fact(text),
  grade_rule: fact(oneOf(CHOICES.gradeRule)),
  english_proof: fact(text),
  subject_credits: fact(text),
  gre: fact(oneOf(CHOICES.gre)),
  restricted: fact(oneOf(CHOICES.restricted)),
  interview: fact(oneOf(CHOICES.interview)),
  route: fact(oneOf(CHOICES.route)),
  route_note: fact(text),
  vpd: fact(oneOf(CHOICES.vpd)),
  route_eu: fact(oneOf(CHOICES.route)),
  vpd_eu: fact(oneOf(CHOICES.vpd)),

  portal: fact(url),
  contact: fact(text),
  ranks: orNull(record({ qs: nullableText, the: nullableText, qs_url: orNull(url), the_url: orNull(url) })),

  sources: listOf(url),
  notes: nullableText,
  conflicts: listOf(conflict),
  old_data: record({
    portal_name: nullableText,
    daad_url: orNull(url),
    contact_email: nullableText,
    qs_rank: nullableText,
    the_rank: nullableText,
    academic_requirements: nullableText,
    english_details: nullableText,
    gpa_type: orNull(oneOf(CHOICES.gpaType)),
    gpa_flexibility: orNull(oneOf(CHOICES.gpaFlexibility)),
    min_gpa_direct: orNull(gpa),
    gpa_details: nullableText,
    vpd_details: nullableText,
    restriction_details: nullableText,
    interview_details: nullableText,
    tuition_label: nullableText,
    deadline: orNull(date),
  }),
});

const fileHead = record({
  format_version: exactly(1),
  checked_on: date,
  source_commit: text,
  programs: () => {}, // checked one by one below
});

// ---------------------------------------------------------------------------
// The whole file

const list = (v) => (Array.isArray(v) ? v : []);
const squash = (v) => String(v).normalize('NFKC').toLowerCase().replace(/\s+/g, '');

function programWarnings(p, today, warn) {
  const stated = list(p.deadlines).map((d) => d?.closes_date).filter(isDate).sort();
  if (stated.length && stated.at(-1) < today) {
    warn('.deadlines', `every deadline with a stated year has passed (the last was ${stated.at(-1)})`);
  }
  for (const c of list(p.conflicts)) warn('.conflicts', `sources disagree on ${show(c?.field)}; a person has to decide`);
  for (const d of list(p.deadlines).filter(isRecord)) {
    // Matched like conflictsOf in src/rules/deadlines.ts.
    if (d.limited_to && d.limited_to !== 'no_visa_needed') continue;
    const naming = list(p.conflicts)
      .filter((c) => [d.group, 'all'].some((group) => c?.field === `deadlines.${d.intake}.${group}`))
      .flatMap((c) => list(c.options))
      .filter((o) => [o?.value].flat().some((day) => String(day).slice(-5) === d.closes_md));
    if (naming.length && !naming.some((o) => o.source_url)) {
      warn('.conflicts', `official pages disagree, and the page that gives the shown closing day ${d.closes_md} has no link (${d.intake}, ${d.group})`);
    }
  }
  if (isDate(p.last_checked)) {
    const days = Math.round((Date.parse(today) - Date.parse(p.last_checked)) / 86_400_000);
    if (days > OLD_CHECK_DAYS) warn('.last_checked', `was last checked ${days} days ago, on ${p.last_checked}`);
  }
}

/** Dates and repeats that need today's date or the whole program. */
function programErrors(p, today, report) {
  if (isDate(p.last_checked) && p.last_checked > today) report('.last_checked', `${p.last_checked} is in the future`);
  const thisYear = Number(today.slice(0, 4));
  const seen = new Set();
  list(p.deadlines).filter(isRecord).forEach((d, i) => {
    const at = `.deadlines #${i + 1}`;
    for (const side of ['opens_date', 'closes_date']) {
      const year = isDate(d[side]) ? Number(d[side].slice(0, 4)) : thisYear;
      if (Math.abs(year - thisYear) > 2) report(`${at}.${side}`, `${d[side]} is more than two years away; is the year right?`);
    }
    if (isDate(d.closes_date) && /^20\d\d-/.test(d.start_term ?? '')) {
      const gap = Number(d.start_term.slice(0, 4)) - Number(d.closes_date.slice(0, 4));
      if (gap < 0 || gap > 1) report(`${at}.start_term`, `${d.start_term} does not fit the closing date ${d.closes_date}`);
    }
    // The same day has passed again since then, so this is a wrong year or a page nobody updates.
    if (isDate(d.closes_date) && `${Number(d.closes_date.slice(0, 4)) + 1}${d.closes_date.slice(4)}` < today) {
      report(`${at}.closes_date`, `${d.closes_date} is more than a year ago; is the year right? The program must be checked again`);
    }
    const key = JSON.stringify([d.intake, d.group, d.limited_to, d.opens_md, d.closes_md]);
    if (seen.has(key)) report(at, 'is the same deadline as an earlier one');
    seen.add(key);
  });
  for (const field of ['tuition', 'semester_contribution', 'application_fee']) {
    const fees = list(p[field]).filter(isRecord);
    fees.forEach((f, i) => {
      if (f.valid_from && f.valid_to && f.valid_from > f.valid_to) report(`.${field} #${i + 1}`, `starts in ${f.valid_from}, after it ends in ${f.valid_to}`);
      if (f.amount_eur === 0 && f.confidence === 'not_confirmed') report(`.${field} #${i + 1}`, 'says 0 EUR, but no official page confirms it; an unknown fee must be null');
    });
    fees.forEach((f, i) => fees.slice(0, i).forEach((g) => {
      const sameGroup = f.group === g.group || f.group === 'all' || g.group === 'all';
      const apart = (x, y) => x.valid_to && y.valid_from && x.valid_to < y.valid_from;
      if (sameGroup && !apart(f, g) && !apart(g, f)) report(`.${field} #${i + 1}`, 'covers the same students and time as an earlier fee');
    }));
  }
}

/** For the real file only: is a large part of the data gone? */
export function checkSize(file) {
  const programs = list(file?.programs);
  const errors = [];
  if (programs.length < MIN_PROGRAMS) errors.push(`File: only ${programs.length} programs; at least ${MIN_PROGRAMS} are expected`);
  if (!programs.length) return errors;
  const hasFee = (p, field) => list(p?.[field]).some((f) => typeof f?.amount_eur === 'number');
  const expected = {
    'a deadline for non-EU students': (p) => list(p?.deadlines).some((d) => d?.group !== 'eu'),
    'a deadline for EU students': (p) => list(p?.deadlines).some((d) => d?.group !== 'non_eu'),
    'a known tuition': (p) => hasFee(p, 'tuition'),
    'a known semester contribution': (p) => hasFee(p, 'semester_contribution'),
    'a known length': (p) => p?.duration_semesters?.value != null,
    'known intakes': (p) => p?.intakes?.value != null,
  };
  for (const [what, test] of Object.entries(expected)) {
    const found = programs.filter(test).length;
    if (found / programs.length < MIN_SHARE_KNOWN) {
      errors.push(`File: only ${found} of ${programs.length} programs have ${what}; data may be lost`);
    }
  }
  const limited = programs.flatMap((p) => list(p?.deadlines)).filter((d) => d?.limited_to).length;
  if (limited < MIN_LIMITED_DEADLINES) {
    errors.push(`File: only ${limited} deadlines are marked as limited to some students; the marks may be lost`);
  }
  return errors;
}

/** Checks the parsed file. `today` is "YYYY-MM-DD". Returns two lists of plain-English lines. */
export function checkData(file, today) {
  const errors = [];
  const warnings = [];
  const reporter = (who) => (where, problem, level = 'error') =>
    (level === 'error' ? errors : warnings).push(`${who}: ${where.replace(/^\./, '')} ${problem}`.replace(/: {2,}/, ': '));

  fileHead(file, reporter('File'));
  if (!isRecord(file)) return { errors, warnings };
  if (file.programs !== undefined && !Array.isArray(file.programs)) {
    errors.push(`File: programs should be a list, but is ${show(file.programs)}`);
  } else if (file.programs?.length === 0) errors.push('File: programs is an empty list');

  const seenIds = new Map();
  const seenPrograms = new Map();
  const seenPlaces = new Map();
  list(file.programs).forEach((p, i) => {
    const who = isRecord(p) ? `Program ${p.id ?? `at position ${i + 1}`} (${p.name ?? 'no name'})` : `Program at position ${i + 1}`;
    const report = reporter(who);
    program(p, report);
    if (!isRecord(p)) return;
    programErrors(p, today, report);
    if (typeof p.url === 'string') {
      const place = JSON.stringify([p.url, p.cities, String(p.name).split(/[ (,]/)[0]]);
      if (seenPlaces.has(place)) report('.url', `is also used by program ${seenPlaces.get(place)}, in the same city; is it the same program?`, 'warning');
      else seenPlaces.set(place, p.id);
    }
    programWarnings(p, today, (where, problem) => report(where, problem, 'warning'));

    if (p.id !== undefined) {
      const id = String(p.id);
      if (seenIds.has(id)) report('.id', `is used twice, also by ${show(seenIds.get(id).name)}`);
      else seenIds.set(id, p);
    }
    if (typeof p.name !== 'string' || typeof p.university !== 'string') return;
    const keys = new Set(list(p.cities).map((city) => JSON.stringify([p.name, p.university, city].map(squash))));
    const twin = [...keys].map((key) => seenPrograms.get(key)).find(Boolean);
    if (twin) report('.name', `is the same program as ${twin.id}: same name, university and city`);
    for (const key of keys) if (!seenPrograms.has(key)) seenPrograms.set(key, p);
  });
  return { errors, warnings };
}

function main(path) {
  let file;
  try {
    file = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    console.error(`ERROR    ${path} cannot be read: ${error.message}`);
    return 1;
  }
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date());
  const { errors, warnings } = checkData(file, today);
  errors.push(...checkSize(file));
  if (isDate(file?.checked_on) && file.checked_on > today) errors.push(`File: checked_on ${file.checked_on} is in the future`);
  for (const line of warnings) console.log(`WARNING  ${line}`);
  for (const line of errors) console.error(`ERROR    ${line}`);
  console.log(`${path}: ${list(file?.programs).length} programs, ${errors.length} errors, ${warnings.length} warnings. `
    + (errors.length ? 'Fix the errors before a release.' : 'Good to release.'));
  return errors.length ? 1 : 0;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv[2] ?? 'data/programs.json');
}
