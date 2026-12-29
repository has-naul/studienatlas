// Faults that the independent check of 29 December 2026 found in T3, T6 and T7.
import { describe, expect, it } from 'vitest';
import type { Situation } from '../src/rules/deadlines';
import { statusOf, summaryLine } from '../src/rules/text';
import type { StudentProfile } from '../src/types';
import { evaluateEligibility, isSurelyClosed, programsFor, sortPrograms } from '../src/utils/programs';
import { openApp, summary } from './helpers';

const find = (id: string, day = '2026-12-29', situation: Partial<Situation> = {}) =>
  programsFor({ group: 'non_eu', intake: 'all', ...situation }, new Date(`${day}T12:00:00Z`)).find((p) => p.id === id)!;

const profile: StudentProfile = {
  germanGpa: '2.0', ielts: '7.0', hasGre: 'any', maxTuition: '', intake: 'summer',
  preferNoNc: false, preferNoVpd: false, eligibleOnly: false,
};

describe('a one-time date that has passed', () => {
  it('closes the program for that start', () => {
    const thws = find('7852');
    expect(summaryLine(thws.next, 'non_eu'))
      .toBe('Closed for summer 2027 · Closed on 15 Dec 2026, next date not published');
    expect(isSurelyClosed(thws)).toBe(true);
    expect(evaluateEligibility(thws, profile).status).toBe('ineligible');
  });

  it('says that the next date is not published once the start has begun', () => {
    expect(summaryLine(find('7852', '2027-05-01').next, 'non_eu'))
      .toBe('No date published · Closed on 15 Dec 2026, next date not published');
    expect(summaryLine(find('8951', '2027-10-09', { group: 'eu', intake: 'winter' }).next, 'eu')).toMatch(/^No date published/);
  });
});

it('does not call a whole start closed because one of its rounds is over', () => {
  const ulm = find('11030');
  expect(ulm.next.label).toBe('open_now');
  const over = ulm.deadlines.filter((d) => d.label === 'closed');
  expect(over.length).toBeGreaterThan(0);
  for (const d of over) expect(statusOf(d)).toBe('This round is closed');
});

it('says if some applicants can still apply to a closed program', () => {
  expect(summaryLine(find('3629', '2026-12-29', { intake: 'summer' }).next, 'non_eu'))
    .toContain('Some applicants can still apply, see the details');
});

describe('matching', () => {
  it('never matches a program that needs German without saying so', () => {
    for (const p of programsFor({ group: 'non_eu', intake: 'summer' }, new Date('2026-12-29T12:00:00Z'))) {
      const { status, requirements } = evaluateEligibility(p, profile);
      const german = requirements.find((r) => r.label === 'German level')!;
      const level = p.record.german_level.value;
      expect(german.state, p.id).toBe(level === null ? 'unknown' : level === 'none' ? 'met' : 'check');
      if (status === 'eligible') expect(level, p.id).toBe('none');
    }
  });

  it('puts unknown grades last in both directions', () => {
    const all = programsFor({ group: 'non_eu', intake: 'all' }, new Date('2026-12-29T12:00:00Z'));
    for (const direction of [1, -1] as const) {
      expect(sortPrograms(all, 'gpa', direction, profile).at(-1)!.min_gpa ?? null).toBeNull();
      expect(sortPrograms(all, 'gpa', direction, profile)[0].min_gpa).not.toBeNull();
    }
  });
});

it('ignores filter values in the address that do not exist', () => {
  openApp('/?deadline=abc&category=Nonsense&closed=show');
  expect(summary()).toContain('of 283 programs');
});
