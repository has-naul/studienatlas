import { describe, expect, it } from 'vitest';
import type { FilterState, Program, SortKey, StudentProfile } from '../src/types';
import {
  evaluateEligibility,
  filterPrograms,
  formatDate,
  formatEuro,
  hasActiveProfile,
  intakeSeason,
  normalizeSearch,
  parseRankNumber,
  shortDegree,
  sortPrograms,
} from '../src/utils/programs';
import { summaryLine } from '../src/rules/text';
import { basePrograms } from './helpers';

const noFilters: FilterState = {
  query: '', showClosed: false, category: [], intake: [], route: [], restricted: [], vpd: [], exam: [], city: [],
  tuition: [], fee: [], ielts: [], gre: [], deadlineBy: '',
};
const noProfile: StudentProfile = {
  germanGpa: '', ielts: '', hasGre: 'any', maxTuition: '', intake: 'all',
  preferNoNc: false, preferNoVpd: false, eligibleOnly: false,
};
const byId = (id: string) => basePrograms.find((p) => p.id === id)!;
const countWith = (f: Partial<FilterState>, p: Partial<StudentProfile> = {}) =>
  filterPrograms(basePrograms, { ...noFilters, ...f }, { ...noProfile, ...p }).length;
const program = (over: Partial<Program>): Program => ({
  ...byId('9129'), ...over,
});

describe('data', () => {
  it('loads 283 programs with unique text ids', () => {
    expect(basePrograms).toHaveLength(283);
    expect(new Set(basePrograms.map((p) => p.id)).size).toBe(283);
    expect(basePrograms.every((p) => typeof p.id === 'string')).toBe(true);
  });
});

describe('format', () => {
  it('writes money, dates, degrees and ranks', () => {
    expect(formatEuro(null)).toBe('Unknown');
    expect(formatEuro(0)).toBe('Free (€0)');
    expect(formatEuro(3000)).toBe('€3,000');
    expect(formatEuro(1500.5)).toBe('€1,500.50');
    expect(formatDate(null)).toBe('Unknown');
    expect(formatDate('soon')).toBe('soon');
    expect(formatDate('2027-03-15')).toBe('15 Mar 2027');
    expect(shortDegree('Master of Science')).toBe('M.Sc.');
    expect(shortDegree('')).toBe('M.Sc.');
    expect(shortDegree('Master of Fine Arts')).toBe('Master of Fine Arts');
    expect(parseRankNumber('=101-110')).toBe(101);
    expect(parseRankNumber(null)).toBeNull();
    expect(normalizeSearch('Straße MÜNCHEN')).toBe('strasse munchen');
  });

  it('names the intake', () => {
    expect(intakeSeason(program({ intakeMonths: [3, 10] }))).toBe('Winter & Summer');
    expect(intakeSeason(program({ intakeMonths: [9] }))).toBe('Winter');
    expect(intakeSeason(program({ intakeMonths: [4] }))).toBe('Summer');
    expect(intakeSeason(program({ intakeMonths: [] }))).toBe('Unknown');
    expect(intakeSeason(program({ deadline_status: 'retired' }))).toBe('Program replaced');
  });
});

describe('deadlines', () => {
  it('shows the next date when the last one has passed', () => {
    expect(summaryLine(byId('10532').next, 'non_eu'))
      .toBe('15 Jun 2027 · Opening date unknown · Winter 2027/28 start');
  });

  it('leaves passed and later dates out of the deadline filter', () => {
    expect(countWith({ deadlineBy: '2026-12-28' })).toBe(4); // no general date for non-EU: to be checked
    expect(countWith({ deadlineBy: '2026-12-31' })).toBe(9);
    expect(countWith({ deadlineBy: '2027-01-15' })).toBe(54);
  });
});

describe('filters', () => {
  it.each<[Partial<FilterState>, number]>([
    [{ query: 'berlin' }, 13],
    [{ query: 'munchen' }, 16],
    [{ query: 'MÜNCHEN' }, 16],
    [{ query: 'TUMonline data' }, 2],
    [{ intake: ['winter'] }, 266],
    [{ intake: ['summer'] }, 172],
    [{ intake: ['winter', 'summer'] }, 282],
    [{ route: ['Uni-assist'] }, 73],
    [{ route: ['Uni-assist', 'VPD + Uni own portal'] }, 135],
    [{ restricted: ['NC'] }, 75],
    [{ vpd: ['Conditional'] }, 40],
    [{ exam: ['Test + Interview'] }, 18],
    [{ city: ['Berlin', 'Aachen'] }, 21],
    [{ city: ['Atlantis'] }, 0],
    [{ tuition: ['0'] }, 160],
    [{ tuition: ['1500'] }, 11],
    [{ tuition: ['3000'] }, 39],
    [{ tuition: ['6000'] }, 6],
    [{ tuition: ['12000'] }, 26],
    [{ tuition: ['over12000'] }, 25],
    [{ tuition: ['unknown'] }, 16],
    [{ fee: ['0'] }, 32],
    [{ fee: ['75'] }, 159],
    [{ fee: ['over75'] }, 8],
    [{ fee: ['unknown'] }, 84],
    [{ ielts: ['6'] }, 143],
    [{ ielts: ['6.5'] }, 229],
    [{ ielts: ['7'] }, 278],
    [{ ielts: ['na'] }, 4],
    [{ gre: ['Conditional'] }, 46],
    [{ gre: ['Required'] }, 0],
    [{ restricted: ['NC'], vpd: ['Yes'], city: ['Aalen'] }, 3],
  ])('%j finds %i', (filters, expected) => {
    expect(countWith(filters)).toBe(expected);
  });
});

describe('sorting', () => {
  const first = (key: SortKey, dir: 1 | -1) =>
    sortPrograms(basePrograms, key, dir, noProfile).slice(0, 3).map((p) => p.id);

  it.each<[SortKey, string[], string[]]>([
    ['university', ['9129', '10532', '11240'], ['9962', '6119', '4195']],
    ['name', ['6318', '6527', '9988'], ['4655', '4384', '3827']],
    ['intake', ['4556', '4399', '9841'], ['9129', '10532', '11240']],
    ['route', ['3613', '9894', '9892'], ['9129', '10532', '11240']],
    ['vpd', ['4399', '4632', '4724'], ['9129', '10532', '11240']],
    ['restricted', ['9129', '10532', '9737'], ['11240', '4238', '8265']],
    ['ielts', ['7055', '8911', '7945'], ['11013', '4600', '6399']],
    ['gre', ['9129', '10532', '11240'], ['8911', '11051', '7657']],
    ['gpa', ['6445', '5351', '3903'], ['4632', '9043', '9042']],
    ['exam', ['9995', '10470', '8265'], ['9024', '7691', '5378']],
    ['tuition', ['4238', '8265', '4660'], ['7169', '9643', '9642']],
    ['fee', ['11013', '9040', '3747'], ['11178', '7945', '7944']],
    ['qs', ['6527', '10676', '9617'], ['3629', '9666', '4486']],
    ['the', ['6527', '10676', '9617'], ['8322', '4785', '10451']],
    ['deadline', ['4399', '9043', '9042'], ['9673', '11291', '11089']],
  ])('by %s, both directions', (key, up, down) => {
    expect(first(key, 1)).toEqual(up);
    expect(first(key, -1)).toEqual(down);
  });

  it('puts programs without a value last in both directions', () => {
    for (const dir of [1, -1] as const) {
      expect(sortPrograms(basePrograms, 'deadline', dir, noProfile).at(-1)!.deadline).toBeNull();
      expect(sortPrograms(basePrograms, 'ielts', dir, noProfile).at(-1)!.ielts).toBeNull();
    }
  });
});

describe('matching', () => {
  const tally = (over: Partial<StudentProfile>) => {
    const out = { eligible: 0, check: 0, ineligible: 0, neutral: 0 };
    for (const p of basePrograms) out[evaluateEligibility(p, { ...noProfile, ...over }).status]++;
    return [out.eligible, out.check, out.ineligible, out.neutral];
  };

  // One value alone is never a full match: the others are unknown.
  it.each<[Partial<StudentProfile>, number[]]>([
    [{}, [0, 0, 0, 283]],
    [{ germanGpa: '2.5' }, [0, 249, 34, 0]],
    [{ ielts: '6.5' }, [0, 221, 62, 0]],
    [{ hasGre: 'no' }, [0, 270, 13, 0]],
    [{ hasGre: 'yes' }, [0, 270, 13, 0]],
    [{ maxTuition: '0' }, [0, 170, 113, 0]],
    [{ maxTuition: '3000' }, [0, 214, 69, 0]],
    [{ intake: 'summer' }, [0, 160, 123, 0]],
    [{ preferNoNc: true }, [0, 199, 84, 0]],
    [{ preferNoVpd: true }, [0, 248, 35, 0]],
  ])('%j gives match/check/mismatch/none %j', (profile, expected) => {
    expect(tally(profile)).toEqual(expected);
  });

  it('knows whether a profile is filled in', () => {
    expect(hasActiveProfile(noProfile)).toBe(false);
    expect(hasActiveProfile({ ...noProfile, eligibleOnly: true })).toBe(false);
    expect(hasActiveProfile({ ...noProfile, hasGre: 'no' })).toBe(true);
  });

  it('gives reasons', () => {
    const p = program({
      min_gpa: 2.5, gpa_flexibility: 'strict', ielts: 7, tuition: 3000,
      vpd_required: 'Yes', restricted: 'NC', gre: 'Required', intakeMonths: [10],
    });
    const result = evaluateEligibility(p, {
      germanGpa: '3.0', ielts: '6.5', hasGre: 'no', maxTuition: '1500', intake: 'summer',
      preferNoNc: true, preferNoVpd: true, eligibleOnly: false,
    });
    expect(result.status).toBe('ineligible');
    expect(result.requirements.filter((r) => r.state === 'not_met').map((r) => [r.label, r.yours, r.program]))
      .toEqual([
        ['Intake', 'Summer', 'Winter'],
        ['German grade', '3.0', '2.5 or better'],
        ['IELTS', '6.5', '7.0 or higher'],
        ['GRE', 'No GRE score', 'Required (not confirmed)'],
        ['Tuition', 'Up to €1,500 per year', '€3,000 per year'],
        ['Admission limit (NC)', 'No NC', 'NC'],
        ['VPD', 'No VPD', 'Required'],
      ]);
  });

  it('treats the limits of a tiered GPA rule as included', () => {
    const { record } = byId('9129');
    const p = program({
      min_gpa: 2.5, min_gpa_direct: 1.8, gpa_flexibility: 'tiered', gpa_detail: null,
      record: { ...record, german_level: { value: 'none', confidence: 'checked_twice', source_url: null } },
    });
    const status = (germanGpa: string) => evaluateEligibility(p, { ...noProfile, germanGpa, ielts: '7.5', hasGre: 'yes' }).status;
    expect(['1.7', '1.8', '1.9', '2.5', '2.6'].map(status))
      .toEqual(['eligible', 'eligible', 'check', 'check', 'ineligible']);
  });

  it('hides only mismatches when asked', () => {
    expect(countWith({}, { ielts: '6.5', eligibleOnly: true })).toBe(221);
    expect(countWith({}, { eligibleOnly: true })).toBe(283);
  });

  it('never matches a replaced program', () => {
    expect(byId('4556').deadline_status).toBe('retired');
    expect(evaluateEligibility(byId('4556'), { ...noProfile, hasGre: 'yes' }).status).toBe('ineligible');
  });

  it('never matches a program that is closed for applications', () => {
    expect(byId('9841').next.label).toBe('closed');
    expect(evaluateEligibility(byId('9841'), { ...noProfile, hasGre: 'yes' }).status).toBe('ineligible');
  });
});
