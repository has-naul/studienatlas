import { describe, expect, it } from 'vitest';
import type { FilterState, Program, SortKey, StudentProfile } from '../src/types';
import {
  applicationDeadlines,
  basePrograms,
  daysUntil,
  evaluateEligibility,
  filterPrograms,
  formatDate,
  formatEuro,
  formatProgramDeadline,
  hasActiveProfile,
  intakeSeason,
  normalizeSearch,
  parseRankNumber,
  shortDegree,
  sortPrograms,
} from '../src/utils/programs';

const noFilters: FilterState = {
  query: '', intake: [], route: [], restricted: [], vpd: [], exam: [], city: [],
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
  ...byId('9129'), application_deadlines: undefined, ...over,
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
    expect(formatEuro(null)).toBe('—');
    expect(formatEuro(0)).toBe('Free (€0)');
    expect(formatEuro(3000)).toBe('€3,000');
    expect(formatEuro(1500.5)).toBe('€1,500.50');
    expect(formatDate(null)).toBe('Rolling / Check');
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
    expect(intakeSeason(program({ intakeMonths: [], intakeMonth: null }))).toBe('Check site');
    expect(intakeSeason(program({ deadline_status: 'retired' }))).toBe('Program replaced');
  });
});

describe('deadlines', () => {
  it('counts whole days from today', () => {
    expect(daysUntil('2026-12-29')).toBe(0);
    expect(daysUntil('2027-01-15')).toBe(17);
    expect(daysUntil('2026-12-15')).toBe(-14);
    expect(daysUntil(null)).toBeNull();
  });

  it('labels a single date with the intake only when the program has one intake', () => {
    expect(applicationDeadlines(program({ deadline: '2027-03-15', intakeMonths: [10] })))
      .toEqual([{ date: '2027-03-15', intake: 'winter' }]);
    expect(applicationDeadlines(program({ deadline: '2027-03-15', intakeMonths: [3, 10] })))
      .toEqual([{ date: '2027-03-15', intake: null }]);
    expect(formatProgramDeadline(program({ deadline: '2027-03-15', intakeMonths: [10] })))
      .toBe('15 Mar 2027 · Winter');
    expect(formatProgramDeadline(program({ deadline_status: 'retired' }))).toBe('Program replaced');
    expect(formatProgramDeadline(program({ deadline_status: 'unpublished' })))
      .toBe('Date to be confirmed');
  });

  // Existing fault, fixed in T3: a date that has passed is shown like an open one.
  it('shows a passed date with no sign that it has passed', () => {
    expect(formatProgramDeadline(byId('10532'))).toBe('15 Dec 2026');
  });

  // Existing fault, fixed in T3: the first date is shown even when a later one is still open.
  it('shows the first of several dates even when it has passed', () => {
    expect(applicationDeadlines(byId('6274')).some((d) => d.date >= '2026-12-29')).toBe(true);
    expect(formatProgramDeadline(byId('6274')))
      .toBe('1 Dec 2026 · Summer · International bachelor’s');
  });

  // Existing fault, fixed in T3: "on or before" also returns dates that have already passed.
  it('matches passed dates in the deadline filter', () => {
    expect(countWith({ deadlineBy: '2026-12-28' })).toBeGreaterThan(0);
    expect(countWith({ deadlineBy: '2026-12-31' })).toBe(60);
    expect(countWith({ deadlineBy: '2027-01-15' })).toBe(113);
  });
});

describe('filters', () => {
  it.each<[Partial<FilterState>, number]>([
    [{ query: 'berlin' }, 13],
    [{ query: 'munchen' }, 16],
    [{ query: 'MÜNCHEN' }, 16],
    [{ query: 'TUMonline data' }, 2],
    [{ intake: ['winter'] }, 267],
    [{ intake: ['summer'] }, 168],
    [{ intake: ['winter', 'summer'] }, 282],
    [{ route: ['Uni-assist'] }, 73],
    [{ route: ['Uni-assist', 'VPD + Uni own portal'] }, 135],
    [{ restricted: ['NC'] }, 76],
    [{ vpd: ['Conditional'] }, 3],
    [{ exam: ['Test + Interview'] }, 18],
    [{ city: ['Berlin', 'Aachen'] }, 21],
    [{ city: ['Atlantis'] }, 0],
    [{ tuition: ['0'] }, 183],
    [{ tuition: ['1500'] }, 11],
    [{ tuition: ['3000'] }, 39],
    [{ tuition: ['6000'] }, 8],
    [{ tuition: ['12000'] }, 37],
    [{ tuition: ['over12000'] }, 14],
    [{ fee: ['0'] }, 111],
    [{ fee: ['75'] }, 161],
    [{ fee: ['over75'] }, 11],
    [{ ielts: ['6'] }, 141],
    [{ ielts: ['6.5'] }, 225],
    [{ ielts: ['7'] }, 273],
    [{ ielts: ['na'] }, 9],
    [{ gre: ['Conditional'] }, 61],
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
    ['vpd', ['10374', '10372', '3960'], ['9129', '10532', '11240']],
    ['restricted', ['9129', '10532', '9737'], ['11240', '4238', '8265']],
    ['ielts', ['7055', '7945', '7944'], ['11013', '4600', '6399']],
    ['gre', ['9129', '10532', '11240'], ['10360', '9024', '7691']],
    ['gpa', ['6445', '5244', '10470'], ['10360', '6274', '9024']],
    ['exam', ['9995', '10470', '8265'], ['9024', '7691', '5378']],
    ['tuition', ['10470', '4238', '8265'], ['7169', '9643', '9642']],
    ['fee', ['9995', '9646', '8406'], ['11083', '8977', '11178']],
    ['qs', ['6527', '10676', '9617'], ['3629', '9666', '4486']],
    ['the', ['6527', '10676', '9617'], ['8322', '4785', '10451']],
    // Existing fault, fixed in T3: passed dates come first when sorting by deadline.
    ['deadline', ['9941', '6236', '9909'], ['9841', '9890', '3737']],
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

  it.each<[Partial<StudentProfile>, number[]]>([
    [{}, [0, 0, 0, 283]],
    [{ germanGpa: '2.5' }, [181, 83, 19, 0]],
    [{ ielts: '6.5' }, [225, 9, 49, 0]],
    [{ hasGre: 'no' }, [222, 61, 0, 0]],
    [{ hasGre: 'yes' }, [283, 0, 0, 0]],
    [{ maxTuition: '0' }, [173, 11, 99, 0]],
    [{ maxTuition: '3000' }, [223, 1, 59, 0]],
    [{ intake: 'summer' }, [168, 0, 115, 0]],
    [{ preferNoNc: true }, [207, 0, 76, 0]],
    [{ preferNoVpd: true }, [220, 3, 60, 0]],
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
      min_gpa: 2.5, gpa_flexibility: 'strict', ielts: 7, tuition: 3000, tuition_min_annual: null,
      vpd_required: 'Yes', restricted: 'NC', gre: 'Required', intakeMonths: [10],
    });
    expect(evaluateEligibility(p, {
      germanGpa: '3.0', ielts: '6.5', hasGre: 'no', maxTuition: '1500', intake: 'summer',
      preferNoNc: true, preferNoVpd: true, eligibleOnly: false,
    })).toEqual({
      status: 'ineligible',
      passedCount: 0,
      totalChecked: 7,
      reasons: [
        'Needs German GPA ≤ 2.5 (yours: 3.0)',
        'Needs IELTS 7.0 (yours: 6.5)',
        'GRE required',
        'Tuition or fees of €3,000/yr exceed budget',
        'Only offers Winter intake',
        'Admission restricted (NC)',
        'Requires uni-assist VPD',
      ],
    });
  });

  it('treats the limits of a tiered GPA rule as included', () => {
    const p = program({ min_gpa: 2.5, min_gpa_direct: 1.8, gpa_flexibility: 'tiered', gpa_detail: null });
    const status = (germanGpa: string) => evaluateEligibility(p, { ...noProfile, germanGpa }).status;
    expect(['1.7', '1.8', '1.9', '2.5', '2.6'].map(status))
      .toEqual(['eligible', 'eligible', 'check', 'check', 'ineligible']);
  });

  it('hides only mismatches when asked', () => {
    expect(countWith({}, { ielts: '6.5', eligibleOnly: true })).toBe(234);
    expect(countWith({}, { eligibleOnly: true })).toBe(283);
  });

  // Existing fault, fixed in T6: a program that no longer exists is a full match.
  it('matches a replaced program', () => {
    expect(byId('4556').deadline_status).toBe('retired');
    expect(evaluateEligibility(byId('4556'), { ...noProfile, hasGre: 'yes' }))
      .toEqual({ status: 'eligible', reasons: ['Matches all set criteria'], passedCount: 1, totalChecked: 1 });
  });

  // Existing fault, fixed in T6: a program whose only deadline has passed is a full match.
  it('matches a program that is closed for applications', () => {
    expect(applicationDeadlines(byId('10532')).every((d) => d.date < '2026-12-29')).toBe(true);
    expect(evaluateEligibility(byId('10532'), { ...noProfile, hasGre: 'yes' }).status)
      .toBe('eligible');
  });
});
