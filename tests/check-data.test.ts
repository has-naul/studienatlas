import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHOICES, checkData, checkSize } from '../scripts/check-data.mjs';
import type {
  ApplicantGroup, ApplicationRoute, Category, CefrLevel, Confidence, Deadline, DeadlineLimit, Fact, Fee,
  Intake, OldData, Program, ProgramGroup, ProgramsFile, Review, ReviewProposal,
  VpdStatus,
} from '../src/data/schema';

// Made-up data only: data/programs.json changes with every check.
const TODAY = '2026-12-29';
const PAGE = 'https://uni.example/master';

const fact = <T>(value: T | null, confidence: Confidence = value === null ? 'not_confirmed' : 'checked_once'): Fact<T> =>
  ({ value, confidence, source_url: null });
const fee = (over: Partial<Fee> = {}): Fee => ({
  group: 'all', amount_eur: 100, valid_from: null, valid_to: null, note: null, source_url: null,
  confidence: 'checked_once', ...over,
});
const deadline = (over: Partial<Deadline> = {}): Deadline => ({
  intake: 'winter', group: 'all', limited_to: null, opens_md: '04-01', opens_date: '2027-04-01',
  closes_md: '07-15', closes_date: '2027-07-15', basis: 'stated', start_term: '2027-winter',
  note: null, source_url: PAGE, confidence: 'checked_once', ...over,
});
const oldData: OldData = {
  portal_name: null, daad_url: null, contact_email: null, qs_rank: null, the_rank: null,
  academic_requirements: null, english_details: null, gpa_type: null, gpa_flexibility: null,
  min_gpa_direct: null, gpa_details: null, vpd_details: null, restriction_details: null,
  interview_details: null, tuition_label: null, deadline: null,
};
const program = (over: Partial<Program> = {}): Program => ({
  id: 1, name: 'Test Science', track: null, university: 'Example University', cities: ['Teststadt'],
  degree: 'Master of Science', url: PAGE, portal_url: null, still_offered: true, category: null,
  extra_categories: [], group: null, last_checked: '2026-12-01', deadlines: [deadline()],
  tuition: [fee({ amount_eur: 0 })], semester_contribution: [fee()],
  application_fee: [fee({ amount_eur: null, confidence: 'not_confirmed' })],
  intakes: fact<Intake[]>(['winter']), duration_semesters: fact(4), ects: fact(120), languages: fact('English'),
  english_level: fact<CefrLevel>('C1'), ielts: fact(6.5), german_level: fact<CefrLevel | 'none'>('none'),
  min_gpa: fact(2.5), gpa_note: fact<string>(null), grade_rule: fact<'Points'>('Points'),
  english_proof: fact<string>(null), subject_credits: fact<string>(null),
  gre: fact<'Required'>('Required'), restricted: fact<'NC'>('NC'), interview: fact<'None'>('None'),
  route: fact<ApplicationRoute>('Uni-assist'), route_note: fact<string>(null), vpd: fact<VpdStatus>('No'),
  route_eu: fact<ApplicationRoute>(null), vpd_eu: fact<VpdStatus>(null),
  portal: fact(PAGE), contact: fact<string>(null), ranks: null,
  sources: [PAGE], notes: null, conflicts: [], old_data: oldData, ...over,
});
const file = (...programs: unknown[]): ProgramsFile => ({
  format_version: 1, checked_on: '2026-12-29', source_commit: 'abc1234', programs: programs as Program[],
});

const errors = (...programs: unknown[]) => checkData(file(...programs), TODAY).errors;
const warnings = (...programs: unknown[]) => checkData(file(...programs), TODAY).warnings;
/** A program with values that TypeScript would refuse. */
const broken = (over: Record<string, unknown>) => ({ ...program(), ...over });
const brokenDeadline = (over: Record<string, unknown>) => broken({ deadlines: [{ ...deadline(), ...over }] });

describe('data check', () => {
  it('accepts a correct file without errors or warnings', () => {
    // Required<> makes `npm run typecheck` fail here when the schema gets another optional field.
    const allDeadlineFields: Required<Deadline> = {
      ...deadline(), closes_time: '15:00', time_zone: 'Etc/GMT-2', later_years_md: '07-01',
    };
    const allFactFields: Required<Fact<number>> = { ...fact(9), note: 'At least 6.0 in each part' };
    const review: Required<Review> = {
      proposal: 'keep', second_opinion: null, reason: 'Little computing', cs_share: null, source_url: PAGE,
    };
    const second: Required<Program> = {
      ...program({ id: 2, cities: ['Musterburg'], ielts: allFactFields, min_gpa: fact(4) }),
      review,
      deadlines: [
        allDeadlineFields,
        deadline({ opens_md: null, opens_date: null, closes_md: '02-29', closes_date: null, basis: 'expected' }),
      ],
    };
    expect(checkData(file(program(), second), TODAY)).toEqual({ errors: [], warnings: [] });
  });

  it.each<[string, unknown, string]>([
    ['a missing field', broken({ university: undefined }), 'university is missing'],
    ['an empty name', broken({ name: ' ' }), 'name is empty'],
    ['a missing nested field', broken({ old_data: { ...oldData, qs_rank: undefined } }), 'old_data.qs_rank is missing'],
    ['a number as text', broken({ semester_contribution: [{ ...fee(), amount_eur: '97 EUR' }] }),
      'semester_contribution #1.amount_eur should be a number, but is the text "97 EUR"'],
    ['a fact number as text', broken({ ects: fact('120') }), 'ects.value should be a number, but is the text "120"'],
    ['text as yes/no', broken({ still_offered: 'yes' }), 'still_offered should be true or false, but is "yes"'],
    ['a value outside a list', broken({ cities: 'Berlin' }), 'cities should be a list, but is "Berlin"'],
    ['an empty list of cities', broken({ cities: [] }), 'cities is an empty list'],
    ['an unknown category', broken({ category: 'Cooking' }), 'category "Cooking" is not one of the allowed values'],
    ['an unknown confidence', broken({ gre: { ...fact('Required'), confidence: 'sure' } }), 'gre.confidence "sure" is not one of'],
    ['an unknown intake', broken({ intakes: fact(['autumn']) }), 'intakes.value #1 "autumn" is not one of'],
    ['an impossible date', broken({ last_checked: '2026-02-30' }), 'last_checked "2026-02-30" is not a possible date'],
    ['a badly written date', broken({ last_checked: '29.12.2026' }), 'last_checked should be a date like "2027-07-15"'],
    ['an impossible closing day', brokenDeadline({ closes_md: '02-30', closes_date: null, basis: 'expected' }),
      'deadlines #1.closes_md "02-30" is not a possible day'],
    ['an impossible closing date', brokenDeadline({ closes_md: '02-29', closes_date: '2027-02-29' }),
      'deadlines #1.closes_date "2027-02-29" is not a possible date'],
    ['two different closing days', brokenDeadline({ closes_md: '07-31' }),
      'deadlines #1.closes_date "2027-07-15" does not match closes_md "07-31"'],
    ['opening after closing', brokenDeadline({ opens_md: '08-01', opens_date: '2027-08-01' }),
      'deadlines #1.opens_date opens on 2027-08-01, after it closes on 2027-07-15'],
    ['a stated date without a year', brokenDeadline({ closes_date: null }), 'deadlines #1.basis is "stated", but'],
    ['an expected date with a year', brokenDeadline({ basis: 'expected' }), 'deadlines #1.basis is "expected", but'],
    ['a bad closing time', brokenDeadline({ closes_time: '25:00' }), 'deadlines #1.closes_time should look like "15:00"'],
    ['a bad time zone', brokenDeadline({ time_zone: 'Berlin' }), 'deadlines #1.time_zone should be a time zone'],
    ['a bad start term', brokenDeadline({ start_term: 'WS 2027' }), 'deadlines #1.start_term should look like "2027-winter"'],
    ['a deadline without a source', brokenDeadline({ source_url: null }), 'deadlines #1.source_url is missing'],
    ['a twice-checked deadline without a source', brokenDeadline({ source_url: null, confidence: 'checked_twice' }),
      '(confidence: checked_twice)'],
    ['a deadline without a check date', broken({ last_checked: null }), 'last_checked should be a date'],
    ['a web address without http', broken({ url: 'www.uni.example' }), 'url should be a web address'],
    ['a script address', broken({ portal_url: 'javascript:alert(1)' }), 'portal_url should be a web address'],
    ['a bad source', broken({ sources: ['ftp://uni.example'] }), 'sources #1 should be a web address'],
    ['an unknown value marked checked', broken({ ielts: fact(null, 'checked_once') }), 'ielts has no value but is marked checked_once'],
    ['an unknown fee marked checked', broken({ tuition: [fee({ amount_eur: null })] }), 'tuition #1.amount_eur has no value but is marked'],
    ['a negative fee', broken({ tuition: [fee({ amount_eur: -1 })] }), 'tuition #1.amount_eur is -1 EUR, outside'],
    ['an absurd tuition', broken({ tuition: [fee({ amount_eur: 150_000 })] }), 'tuition #1.amount_eur is 150000 EUR, outside'],
    ['an absurd application fee', broken({ application_fee: [fee({ amount_eur: 7500 })] }), 'application_fee #1.amount_eur is 7500'],
    ['an IELTS score above 9', broken({ ielts: fact(65) }), 'ielts.value is 65, outside the possible range 4 to 9'],
    ['a GPA below 1.0', broken({ min_gpa: fact(0.9) }), 'min_gpa.value is 0.9, outside the possible range 1 to 4'],
    ['a GPA above 4.0', broken({ min_gpa: fact(4.1) }), 'min_gpa.value is 4.1, outside the possible range 1 to 4'],
  ])('stops on %s', (_, bad, expected) => {
    const found = errors(bad);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatch(/^Program 1 \(/);
    expect(found[0]).toContain(expected);
  });

  it('stops on a repeated id and on the same program under two ids', () => {
    expect(errors(program(), program({ name: 'Other' }))).toEqual(['Program 1 (Other): id is used twice, also by "Test Science"']);
    expect(errors(program(), program({ id: 2, name: 'TEST  science ', university: 'example university' })))
      .toEqual([expect.stringContaining('name is the same program as 1')]);
    expect(errors(program(), program({ id: 2, cities: ['Musterburg'] }))).toEqual([]);
    expect(errors(program(), program({ id: 2, university: 'Other University' }))).toEqual([]);
  });

  it('stops on a file without programs or in another format', () => {
    expect(checkData(file(), TODAY).errors).toEqual(['File: programs is an empty list']);
    expect(checkData([], TODAY).errors).toHaveLength(1);
    expect(checkData({ ...file(program()), format_version: 2 }, TODAY).errors).toEqual(['File: format_version should be 1, but is 2']);
    expect(errors(null)).toEqual(['Program at position 1: should be a record with fields, but is null']);
  });

  it('only warns about passed deadlines, open conflicts, old checks and unknown fields', () => {
    const past = deadline({ opens_md: null, opens_date: null, closes_md: '12-28', closes_date: '2026-12-28' });
    const conflict = { field: 'ects', options: [{ value: 90, source_url: null }, { value: 120, source_url: PAGE }], note: null };
    const all = { ...program({ deadlines: [past], conflicts: [conflict], last_checked: '2026-06-11' }), colour: 'red' };
    expect(errors(all)).toEqual([]);
    expect(warnings(all)).toEqual([
      expect.stringContaining('colour is not a known field'),
      expect.stringContaining('every deadline with a stated year has passed'),
      expect.stringContaining('sources disagree on "ects"'),
      expect.stringContaining('was last checked 201 days ago'),
    ]);
    const open = deadline({ closes_md: '12-29', closes_date: TODAY, opens_md: null, opens_date: null });
    expect(warnings(program({ deadlines: [past, open], last_checked: '2026-06-12' }))).toEqual([]);
  });

  // `npm run typecheck` fails here when a value is added to or removed from the schema.
  it('knows the same allowed values as src/data/schema.ts', () => {
    type Value<K extends 'gre' | 'restricted' | 'interview' | 'grade_rule'> = NonNullable<Program[K]['value']>;
    const schema = {
      confidence: { checked_twice: 1, checked_once: 1, not_confirmed: 1 } satisfies Record<Confidence, 1>,
      intake: { winter: 1, summer: 1 } satisfies Record<Intake, 1>,
      applicantGroup: { all: 1, non_eu: 1, eu: 1 } satisfies Record<ApplicantGroup, 1>,
      limit: { german_degree: 1, no_visa_needed: 1, scholarship: 1, early_bird: 1, other: 1 } satisfies Record<DeadlineLimit, 1>,
      basis: { stated: 1, expected: 1 } satisfies Record<Deadline['basis'], 1>,
      cefr: { A1: 1, A2: 1, B1: 1, B2: 1, 'B2+': 1, C1: 1, C2: 1 } satisfies Record<CefrLevel, 1>,
      route: {
        'Uni portal without VPD': 1, 'VPD + Uni own portal': 1, 'Uni-assist': 1, 'Uni-assist + VPD': 1,
        'Uni portal + conditional uni-assist': 1,
      } satisfies Record<ApplicationRoute, 1>,
      vpd: { Yes: 1, No: 1, Conditional: 1 } satisfies Record<VpdStatus, 1>,
      category: {
        'Computer Science': 1, 'Artificial Intelligence and Machine Learning': 1, 'Data Science and Analytics': 1,
        Cybersecurity: 1, 'Software Engineering and Web': 1, 'Information Systems and Business Informatics': 1,
        'Human-Computer Interaction, Media and Games': 1, 'Computer Engineering and Embedded Systems': 1,
        'Robotics and Autonomous Systems': 1, 'Bio-, Health and Geoinformatics': 1,
      } satisfies Record<Category, 1>,
      programGroup: { core: 1, related: 1, review: 1 } satisfies Record<ProgramGroup, 1>,
      proposal: { keep: 1, relabel: 1, remove: 1 } satisfies Record<ReviewProposal, 1>,
      gre: { 'Not required': 1, Conditional: 1, Required: 1 } satisfies Record<Value<'gre'>, 1>,
      restricted: { NC: 1, 'No-NC': 1 } satisfies Record<Value<'restricted'>, 1>,
      gradeRule: { Points: 1, 'No minimum': 1 } satisfies Record<Value<'grade_rule'>, 1>,
      interview: {
        None: 1, Interview: 1, 'Written / Online test': 1, 'Test + Interview': 1,
      } satisfies Record<Value<'interview'>, 1>,
      gpaType: {
        'Fixed cutoff': 1, 'Points / Aptitude': 1, 'No fixed min': 1, 'Check site': 1,
      } satisfies Record<NonNullable<OldData['gpa_type']>, 1>,
      gpaFlexibility: { strict: 1, alternative_route: 1, tiered: 1 } satisfies Record<NonNullable<OldData['gpa_flexibility']>, 1>,
    };
    expect(CHOICES).toEqual(Object.fromEntries(Object.entries(schema).map(([name, values]) => [name, Object.keys(values)])));
  });
});

describe('lost, repeated and impossible data', () => {
  it.each([
    ['a far closing year', { closes_md: '07-15', closes_date: '2072-07-15', opens_date: null }, 'more than two years away'],
    ['a start term that does not fit', { start_term: '2031-winter' }, 'does not fit the closing date'],
  ])('refuses %s', (_, over, message) => {
    expect(errors(brokenDeadline(over)).join()).toContain(message);
  });

  it('refuses a stated date when the same day has passed again since', () => {
    // Like program 8353: a summer deadline without a start term, typed as 2025 instead of 2026.
    const on = (closes_date: string) => errors(program({ deadlines: [deadline({
      intake: 'summer', opens_md: null, opens_date: null, closes_md: closes_date.slice(5), closes_date, start_term: null,
    })] }));
    expect(on('2025-12-15')).toEqual([expect.stringContaining('2025-12-15 is more than a year ago; is the year right?')]);
    expect(on('2025-12-28')).toHaveLength(1);
    expect(on('2025-12-29')).toEqual([]);
    expect(on('2026-12-15')).toEqual([]);
  });

  it('warns when no link leads to the page that gives the shown day', () => {
    const conflict = (shown: string | null, field = 'deadlines.winter.eu') =>
      ({ field, options: [{ value: ['07-15'], source_url: shown }, { value: ['09-15'], source_url: PAGE }], note: null });
    const found = (c: ReturnType<typeof conflict>, over: Partial<Deadline> = {}) =>
      warnings(program({ deadlines: [deadline({ group: 'eu', ...over })], conflicts: [c] })).filter((w) => w.includes('has no link'));
    expect(found(conflict(null))).toEqual([expect.stringContaining('shown closing day 07-15 has no link (winter, eu)')]);
    expect(found(conflict(null, 'deadlines.winter.all'))).toHaveLength(1);
    expect(found(conflict(PAGE))).toEqual([]);
    expect(found(conflict(null, 'deadlines.winter.non_eu'))).toEqual([]);
    expect(found(conflict(null, 'deadlines.winter.eu.opens'))).toEqual([]);
    expect(found(conflict(null), { limited_to: 'german_degree' })).toEqual([]);
  });

  it('refuses a repeated deadline, overlapping fees and a check date in the future', () => {
    expect(errors(program({ deadlines: [deadline(), deadline()] })).join()).toContain('same deadline');
    expect(errors(program({ tuition: [fee({ amount_eur: 0 }), fee({ group: 'eu', amount_eur: 500 })] })).join()).toContain('same students');
    expect(errors(program({ last_checked: '2099-01-01' })).join()).toContain('in the future');
    expect(errors(program({ tuition: [fee({ amount_eur: 0, confidence: 'not_confirmed' })] })).join()).toContain('must be null');
    expect(errors(program({ tuition: [fee({ valid_from: '2027-winter', valid_to: '2027-summer' })] })).join()).toContain('after it ends');
  });

  it('accepts two fees one after the other', () => {
    expect(errors(program({ tuition: [fee({ valid_to: '2027-summer' }), fee({ valid_from: '2027-winter' })] }))).toEqual([]);
  });

  it('warns when two programs share a page and a city', () => {
    expect(warnings(program(), program({ id: 2, name: 'Test Science (MSc)' })).join()).toContain('is it the same program?');
  });

  it('refuses a file that lost programs or deadlines', () => {
    const many = (over: Partial<Program>) => file(...Array.from({ length: 270 }, () =>
      program({ deadlines: [deadline(), deadline({ limited_to: 'scholarship' })], ...over })));
    expect(checkSize(many({}))).toEqual([]);
    expect(checkSize(many({ deadlines: [] })).join()).toContain('data may be lost');
    expect(checkSize(many({ deadlines: [deadline()] })).join()).toContain('the marks may be lost');
    expect(checkSize(many({ tuition: [] })).join()).toContain('a known tuition');
    expect(checkSize(file(program())).join()).toContain('only 1 programs');
  });
});

describe('release', () => {
  it('ends with exit code 1 for a broken file and 0 for a correct one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'check-data-'));
    const run = (content: string) => {
      const path = join(dir, 'programs.json');
      writeFileSync(path, content);
      return spawnSync(process.execPath, ['scripts/check-data.mjs', path], { encoding: 'utf8' });
    };
    try {
      const others = Array.from({ length: 270 }, (_, i) =>
        program({ id: i + 2, name: `Course${i}`, url: `${PAGE}/${i}`, deadlines: [deadline(), deadline({ limited_to: 'scholarship' })] }));
      expect(run(JSON.stringify(file(program(), ...others))).status).toBe(0);
      expect(run(JSON.stringify(file(program()))).stderr).toContain('only 1 programs');
      const bad = run(JSON.stringify(file(broken({ ects: fact('120') }), ...others)));
      expect(bad.status).toBe(1);
      expect(bad.stderr).toBe('ERROR    Program 1 (Test Science): ects.value should be a number, but is the text "120"\n');
      expect(run('{ not json').status).toBe(1);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it('runs the type check, the tests and the data check before the build', () => {
    const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8');
    const commands = [...workflow.matchAll(/^\s+run: (.+)$/gm)].map((m) => m[1]);
    expect(commands).toEqual(['npm ci', 'npm run typecheck', 'npm test', 'npm run check-data', 'npm run build']);
    expect(workflow).not.toContain('continue-on-error');
    expect(workflow).toMatch(/^ {4}needs: build$/m);
  });
});
