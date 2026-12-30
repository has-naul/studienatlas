import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Situation } from '../src/rules/deadlines';
import type { Program, StudentProfile } from '../src/types';
import { evaluateEligibility, isSurelyClosed, programsFor, sortPrograms } from '../src/utils/programs';
import { basePrograms, button, openApp, rowOf, rows, store } from './helpers';
import { NOW } from './setup';

const empty: StudentProfile = {
  germanGpa: '', ielts: '', hasGre: 'any', maxTuition: '', intake: 'all',
  preferNoNc: false, preferNoVpd: false, eligibleOnly: false,
};
/** Meets every grade, IELTS and GRE rule that can be met. */
const strong = { ...empty, germanGpa: '1.5', ielts: '7.5', hasGre: 'yes' } as const;
/** Every requirement known and easy. */
const base = basePrograms.find((p) => p.id === '9129')!;
const easy: Program = {
  ...base,
  record: { ...base.record, german_level: { value: 'none', confidence: 'checked_twice', source_url: null } },
  min_gpa: 2.5, gpa_flexibility: 'strict', ielts: 6.5, gre: 'Not required', unconfirmed: new Set(),
};
const stateOf = (p: Program, profile: StudentProfile, label: string) =>
  evaluateEligibility(p, profile).requirements.find((r) => r.label === label)?.state;

const situations = (['non_eu', 'eu'] as const).flatMap((group) =>
  (['summer', 'winter', 'all'] as const).map((intake): Situation => ({ group, intake }))
);

describe('closed programs', () => {
  it.each(situations)('are never matches for $group, $intake intake, on any day of the year', ({ group, intake }) => {
    const profile: StudentProfile = { ...empty, germanGpa: '2.0', ielts: '7.0', intake };
    for (let month = 0; month < 12; month++) {
      const now = new Date(NOW);
      now.setUTCMonth(now.getUTCMonth() + month, 20);
      for (const p of programsFor({ group, intake }, now)) {
        const { status } = evaluateEligibility(p, profile);
        if (p.next.label !== 'closed') continue;
        const doubtful = !isSurelyClosed(p); // another page says later, or another intake has no published date
        // A closed program is a mismatch. With a doubt it can be shown, but never as a match.
        if (!doubtful) expect(status, p.id).toBe('ineligible');
        else expect(status, p.id).not.toBe('eligible');
      }
    }
  });

  it('still finds open matches for the test profile', () => {
    const found = programsFor({ group: 'non_eu', intake: 'summer' }, new Date(NOW))
      .filter((p) => evaluateEligibility(p, { ...empty, germanGpa: '2.0', ielts: '7.0', intake: 'summer' })
        .status === 'eligible');
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((p) => p.next.deadline !== null && p.next.label !== 'closed')).toBe(true);
  });

  it('shows a program with its doubt when another page gives a later day', () => {
    const p = programsFor({ group: 'eu', intake: 'summer' }, new Date(NOW))
      .find((q) => q.next.label === 'closed' && q.next.deadline?.maybeOpenUntil)!;
    const deadline = evaluateEligibility(p, { ...strong, intake: 'summer' }).requirements
      .find((r) => r.label === 'Deadline')!;
    expect(deadline.state).toBe('check');
    expect(deadline.program).toContain('Ask now: another page says');
  });

  it('does not count a program without a date as open', () => {
    const p = basePrograms.find((q) => q.next.reason === 'unpublished')!;
    expect(stateOf(p, strong, 'Deadline')).toBe('unknown');
    expect(evaluateEligibility(p, strong).status).not.toBe('eligible');
  });

  it('judges by the intake in the banner, which wins over the profile', () => {
    const [p] = programsFor({ group: 'non_eu', intake: 'winter' }, new Date(NOW));
    expect(evaluateEligibility(p, { ...strong, intake: 'summer' }).requirements[0])
      .toMatchObject({ label: 'Intake', yours: 'Winter (chosen at the top of the page)' });
  });
});

describe('unknown values', () => {
  it('meets a program without a minimum grade, and leaves a points system open', () => {
    expect(stateOf({ ...easy, min_gpa: null, gpa_type: 'No fixed min' }, strong, 'German grade')).toBe('met');
    expect(stateOf({ ...easy, min_gpa: null, gpa_type: 'Points / Aptitude' }, strong, 'German grade')).toBe('check');
  });

  it('needs every value on both sides for a match', () => {
    expect(evaluateEligibility(easy, strong).status).toBe('eligible');
    const cases: [string, Partial<Program>, Partial<StudentProfile>][] = [
      ['German grade', { min_gpa: null, gpa_type: 'Check site' }, {}],
      ['German grade', {}, { germanGpa: '' }],
      ['IELTS', { ielts: null }, {}],
      ['IELTS', {}, { ielts: '' }],
      ['GRE', { gre: null }, {}],
      ['GRE', { gre: 'Required' }, { hasGre: 'any' }],
      ['Tuition', { tuition: null }, { maxTuition: '12000' }],
      ['Admission limit (NC)', { restricted: null }, { preferNoNc: true }],
      ['VPD', { vpd_required: null }, { preferNoVpd: true }],
    ];
    for (const [label, program, profile] of cases) {
      const p = { ...easy, ...program };
      expect(stateOf(p, { ...strong, ...profile }, label), label).toBe('unknown');
      expect(evaluateEligibility(p, { ...strong, ...profile }).status, label).toBe('check');
    }
  });

  it('does not ask for a GRE value where no GRE is required', () => {
    expect(evaluateEligibility(easy, { ...strong, hasGre: 'any' }).status).toBe('eligible');
  });

  it('says when a program value is not confirmed', () => {
    const p = { ...easy, unconfirmed: new Set(['ielts'] as const) };
    expect(evaluateEligibility(p, strong).requirements.find((r) => r.label === 'IELTS')!.program)
      .toBe('6.5 or higher (not confirmed)');
  });

  it('sorts programs with fewer open questions first', () => {
    const two = { ...easy, id: 'two', university: 'A', ielts: null, min_gpa: null };
    const one = { ...easy, id: 'one', university: 'B', ielts: null };
    const none = { ...easy, id: 'none', university: 'C' };
    expect(sortPrograms([two, one, none], 'eligibility', 1, strong).map((p) => p.id))
      .toEqual(['none', 'one', 'two']);
  });
});

describe('on screen', () => {
  const NAME = 'Master of Arts in Marketing and Artificial Intelligence';

  it('names the open points in the list and every requirement in the details', async () => {
    store('profile', { ...empty, ielts: '7.0' });
    const { user } = openApp('/?q=aalen');
    expect(rowOf(NAME).textContent).toContain('Unknown: German grade');
    await user.click(button(NAME));
    const drawer = screen.getByRole('dialog').textContent;
    expect(drawer).toContain('German grade: unknown. Yours: Not set. Program: 2.5 or better');
    expect(drawer).toContain('IELTS: met. Yours: 7.0.');
  });

  it('uses the profile intake when both intakes are pressed in the banner', async () => {
    store('profile', { ...empty, intake: 'summer', eligibleOnly: true });
    openApp('/?intake=winter&intake=summer');
    expect(rows().length).toBeGreaterThan(0);
    for (const row of rows()) expect(row.textContent).not.toContain('Closed for summer 2027');
  });

  it('explains the grade scale and sums up the profile on the phone button', async () => {
    const { user } = openApp();
    const bar = within(screen.getByRole('region', { name: 'My eligibility profile' }));
    const phone = bar.getByRole('button', { name: /^My profile Nothing filled in$/ });
    expect(phone.getAttribute('aria-expanded')).toBe('false');
    await user.click(phone);
    expect(phone.getAttribute('aria-expanded')).toBe('true');
    const grade = bar.getByRole('combobox', { name: 'German GPA (optional)' });
    expect(document.getElementById(grade.getAttribute('aria-describedby')!)!.textContent)
      .toBe('1.0 is the best grade, 4.0 the lowest pass.');
    await user.selectOptions(grade, '2.0');
    await user.selectOptions(bar.getByLabelText('Target intake (optional)'), 'summer');
    expect(phone.textContent).toBe('My profileGrade 2.0 · Summer');
  });
});
