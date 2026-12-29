// The rules for German time, deadlines and fees (T3, T4). Programs here are made up, except in the last part.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Conflict, Deadline, Fee, Intake, Program as ProgramRecord } from '../src/data/schema';
import {
  comingTerm, deadlinesFor, nextDeadline, resolveDeadline as resolveOrNull, type StudentGroup,
} from '../src/rules/deadlines';
import { feeFor } from '../src/rules/fees';
import { daysBetween, germanMoment, toInstant } from '../src/rules/germanTime';
import { cutoffTexts, feeWarning, noteText, summarize, summaryLine, termText } from '../src/rules/text';
import { programRecords, programsFor } from '../src/utils/programs';

const DEC_29 = new Date('2026-12-29T12:00:00Z');

const deadline = (over: Partial<Deadline>): Deadline => ({
  intake: 'winter', group: 'all', limited_to: null, opens_md: null, opens_date: null, closes_md: '07-15',
  closes_date: null, basis: 'expected', start_term: null, note: null, source_url: null,
  confidence: 'checked_twice', ...over,
});
const dated = (closes_date: string, over: Partial<Deadline> = {}) =>
  deadline({ closes_date, closes_md: closes_date.slice(5), basis: 'stated', ...over });

const program = (
  deadlines: Deadline[],
  { intakes = ['winter', 'summer'], conflicts = [], still_offered = true }:
    { intakes?: Intake[]; conflicts?: Conflict[]; still_offered?: boolean } = {}
) => ({
  deadlines, conflicts, still_offered,
  intakes: { value: intakes, confidence: 'checked_twice', source_url: null },
}) satisfies Partial<ProgramRecord>;

/** For deadlines that always have a next date. */
const resolveDeadline = (...args: Parameters<typeof resolveOrNull>) => {
  const result = resolveOrNull(...args);
  if (!result) throw new Error('No next date');
  return result;
};

const next = (
  deadlines: Deadline[],
  now: Date | string = DEC_29,
  group: StudentGroup = 'non_eu',
  intake: Intake | 'all' = 'all',
  options = {}
) => nextDeadline(program(deadlines, options), { group, intake }, new Date(now));

describe('German time', () => {
  it('knows winter and summer time', () => {
    expect(germanMoment(new Date('2027-01-15T22:59:00Z'))).toEqual({ date: '2027-01-15', time: '23:59' });
    expect(germanMoment(new Date('2027-01-15T23:00:00Z'))).toEqual({ date: '2027-01-16', time: '00:00' });
    expect(germanMoment(new Date('2027-07-15T21:59:00Z'))).toEqual({ date: '2027-07-15', time: '23:59' });
    expect(germanMoment(new Date('2027-07-15T22:00:00Z'))).toEqual({ date: '2027-07-16', time: '00:00' });
  });

  it('turns a German date and time into a moment, also around the clock changes', () => {
    expect(toInstant('2027-01-15', '23:59').toISOString()).toBe('2027-01-15T22:59:00.000Z');
    expect(toInstant('2027-07-15', '23:59').toISOString()).toBe('2027-07-15T21:59:00.000Z');
    expect(toInstant('2027-03-27', '23:59').toISOString()).toBe('2027-03-27T22:59:00.000Z');
    expect(toInstant('2027-03-28', '23:59').toISOString()).toBe('2027-03-28T21:59:00.000Z');
    expect(toInstant('2027-10-30', '23:59').toISOString()).toBe('2027-10-30T21:59:00.000Z');
    expect(toInstant('2027-10-31', '23:59').toISOString()).toBe('2027-10-31T22:59:00.000Z');
  });
});

describe('one-time dates', () => {
  const extended = dated('2027-01-31', { intake: 'summer', opens_md: '01-05', later_years_md: '01-15' });

  it('uses the usual day once an extension is over', () => {
    expect(next([extended], '2027-01-31T12:00:00Z').deadline).toMatchObject({ closesOn: '2027-01-31', expected: false });
    expect(next([extended], '2027-02-01T12:00:00Z').deadline).toMatchObject({ closesOn: '2028-01-15', expected: true, opensOn: null });
  });

  it('expects no date if the usual day is not known', () => {
    const once = { ...extended, later_years_md: null };
    expect(next([once], '2027-01-31T12:00:00Z').deadline?.closesOn).toBe('2027-01-31');
    expect(next([once], '2027-02-01T12:00:00Z')).toMatchObject({
      label: 'closed', closedTerms: ['2027-summer'], deadline: null, closedOn: '2027-01-31',
    });
    // Once the start has begun, nothing is closed: the next round is only not published.
    expect(next([once], '2027-04-01T12:00:00Z')).toMatchObject({ label: 'no_date', reason: 'unpublished', closedOn: '2027-01-31' });
  });
});

describe('midnight in Germany', () => {
  it.each([
    ['winter time', '2027-01-15', '2027-01-15T22:59:00Z', '2027-01-15T22:59:59Z', '2027-01-15T23:00:00Z', '2027-01-15T23:01:00Z'],
    ['summer time', '2027-07-15', '2027-07-15T21:59:00Z', '2027-07-15T21:59:59Z', '2027-07-15T22:00:00Z', '2027-07-15T22:01:00Z'],
  ])('a deadline counts until the end of the day, %s', (_, date, oneMinuteBefore, lastSecond, midnight, oneMinuteAfter) => {
    const records = [dated(date), dated('2027-09-01')];
    for (const now of [oneMinuteBefore, lastSecond]) {
      expect(next(records, now).deadline).toMatchObject({ closesOn: date, expected: false, daysLeft: 0 });
    }
    for (const now of [midnight, oneMinuteAfter]) {
      expect(next(records, now).deadline).toMatchObject({ closesOn: '2027-09-01' });
      expect(next([records[0]], now).label).not.toBe('open_now');
      expect(Number(next([records[0]], now).deadline!.closesOn.slice(0, 4))).toBe(2028);
    }
  });

  it('opens at midnight in Germany', () => {
    const records = [deadline({ opens_md: '02-01' })];
    expect(next(records, '2027-01-31T22:59:00Z').label).toBe('opens_later');
    expect(next(records, '2027-01-31T23:00:00Z').label).toBe('open_now');
  });

  it('changes the year with Germany', () => {
    const records = [deadline({ closes_md: '12-31' })];
    expect(next(records, '2026-12-31T22:59:00Z').deadline).toMatchObject({ closesOn: '2026-12-31', daysLeft: 0 });
    expect(next(records, '2026-12-31T23:00:00Z').deadline).toMatchObject({ closesOn: '2027-12-31', daysLeft: 364 });
  });

  it('follows another closing time and time zone', () => {
    const records = [dated('2027-01-05', { closes_time: '15:00', time_zone: 'Etc/GMT-2' })];
    expect(next(records, '2027-01-05T12:59:59Z').deadline)
      .toMatchObject({ closesOn: '2027-01-05', closesTime: '14:00' });
    expect(next(records, '2027-01-05T13:00:00Z').deadline!.closesOn).toBe('2028-01-05');
  });

  it('uses 28 February in years without a 29th', () => {
    expect(next([deadline({ closes_md: '02-29' })]).deadline!.closesOn).toBe('2027-02-28');
    expect(next([deadline({ closes_md: '02-29' })], '2028-01-01T12:00:00Z').deadline!.closesOn).toBe('2028-02-29');
  });
});

describe('cutoff in the student’s local time', () => {
  it.each([
    ['2027-01-15', 'Asia/Dhaka', '15 Jan 2027, 23:59 in Germany', '16 Jan 2027, 04:59 where you are'],
    ['2027-07-15', 'Asia/Dhaka', '15 Jul 2027, 23:59 in Germany', '16 Jul 2027, 03:59 where you are'],
    ['2027-01-15', 'America/New_York', '15 Jan 2027, 23:59 in Germany', '15 Jan 2027, 17:59 where you are'],
    ['2027-01-15', 'Europe/Paris', '15 Jan 2027, 23:59 in Germany', 'The same time where you are'],
  ])('%s in %s', (date, zone, german, local) => {
    expect(cutoffTexts(resolveDeadline(dated(date), [], DEC_29), zone)).toEqual({ german, local });
  });
});

describe('labels', () => {
  it.each<[string, Deadline, string, string, string]>([
    ['open', dated('2027-01-15', { intake: 'summer', opens_md: '12-01' }), 'open_now', '2027-01-15', '2026-12-01'],
    ['not open yet', deadline({ opens_md: '04-01' }), 'opens_later', '2027-07-15', '2027-04-01'],
    ['opens in the year before', deadline({ closes_md: '02-15', opens_md: '11-15' }), 'open_now', '2027-02-15', '2026-11-15'],
  ])('%s', (_, record, label, closesOn, opensOn) => {
    expect(next([record])).toMatchObject({ label, deadline: { closesOn, opensOn } });
  });

  it('says when only the closing day is known', () => {
    expect(next([deadline({})])).toMatchObject({ label: 'closing_only', deadline: { opensOn: null } });
    expect(summaryLine(next([deadline({})]), 'non_eu'))
      .toBe('Expected 15 Jul 2027 · Opening date unknown · Winter 2027/28 start');
  });

  it('marks a yearly day as expected, and a date with a year only until it has passed', () => {
    expect(next([deadline({})]).deadline).toMatchObject({ expected: true, rolledOver: false });
    const record = dated('2027-07-15', { start_term: '2027-winter', note: 'Now closed.' });
    expect(next([record]).deadline).toMatchObject({ expected: false, term: '2027-winter' });
    const later = next([record], '2027-11-01T12:00:00Z').deadline!;
    expect(later).toMatchObject({
      closesOn: '2028-07-15', expected: true, rolledOver: true, term: '2028-winter', label: 'closing_only',
    });
    expect(noteText(later)).toBe('Note from the last round: Now closed.');
  });

  it('finds the coming start of each intake', () => {
    expect(['2026-12-29', '2027-03-31', '2027-04-01', '2027-09-30', '2027-10-01'].map((d) => comingTerm('summer', d)))
      .toEqual(['2027-summer', '2027-summer', '2028-summer', '2028-summer', '2028-summer']);
    expect(['2026-12-29', '2027-03-31', '2027-04-01', '2027-09-30', '2027-10-01'].map((d) => comingTerm('winter', d)))
      .toEqual(['2027-winter', '2027-winter', '2027-winter', '2027-winter', '2028-winter']);
  });

  it('closes an intake from its last day until that start has begun', () => {
    const summer = [deadline({ intake: 'summer', closes_md: '11-30' })];
    const label = (now: string) => next(summer, `${now}T12:00:00Z`).label;
    expect(['2026-11-30', '2026-12-01', '2027-03-31', '2027-04-01', '2027-11-30', '2027-12-01'].map(label))
      .toEqual(['closing_only', 'closed', 'closed', 'closing_only', 'closing_only', 'closed']);
    const winter = [deadline({ closes_md: '07-15' })];
    expect(['2027-07-15', '2027-07-16', '2027-09-30', '2027-10-01'].map((d) => next(winter, `${d}T12:00:00Z`).label))
      .toEqual(['closing_only', 'closed', 'closed', 'closing_only']);
  });

  it('names the closed start and the next date without showing the passed one', () => {
    const result = next([dated('2026-11-30', { intake: 'summer', start_term: '2027-summer' })], DEC_29, 'non_eu', 'all', { intakes: ['summer'] });
    expect(result).toMatchObject({ label: 'closed', closedTerms: ['2027-summer'] });
    expect(summaryLine(result, 'non_eu'))
      .toBe('Closed for summer 2027 · Next: expected 30 Nov 2027 · Summer 2028 start');
  });

  it('says when a closed program has another intake without a date', () => {
    const result = next([deadline({ intake: 'summer', closes_md: '11-30' })]);
    expect(summarize(result, 'non_eu').detail).toBe('No date published for winter');
  });

  it('keeps a winter deadline in October of the same start open', () => {
    const records = [deadline({ closes_md: '10-15' })];
    expect(next(records, '2027-10-05T12:00:00Z')).toMatchObject({ label: 'closing_only', deadline: { term: '2027-winter' } });
  });

  it('is open if the round for a later start has already opened', () => {
    const records = [dated('2027-08-31', { intake: 'summer', opens_md: '05-01', start_term: '2028-summer' })];
    expect(next(records, '2027-03-20T12:00:00Z').label).toBe('closed');
    expect(next(records, '2027-05-02T12:00:00Z').label).toBe('open_now');
    const early = [deadline({ closes_md: '07-15', opens_md: '09-01' })];
    expect(next(early, '2027-09-10T12:00:00Z')).toMatchObject({ label: 'open_now', deadline: { term: '2028-winter' } });
  });

  it('never opens a program that has ended', () => {
    const result = next([deadline({})], DEC_29, 'non_eu', 'all', { still_offered: false });
    expect(result).toMatchObject({ label: 'closed', replaced: true, deadline: null });
    expect(summaryLine(result, 'non_eu')).toBe('Program replaced');
  });
});

describe('the student’s next deadline', () => {
  const byGroup = [
    deadline({ group: 'non_eu', closes_md: '05-31' }),
    deadline({ group: 'eu', closes_md: '07-15' }),
    deadline({ group: 'non_eu', intake: 'summer', closes_md: '01-10' }),
    deadline({ group: 'eu', intake: 'summer', closes_md: '01-15' }),
  ];

  it.each<[StudentGroup, Intake | 'all', string]>([
    ['non_eu', 'all', '2027-01-10'], ['non_eu', 'winter', '2027-05-31'], ['non_eu', 'summer', '2027-01-10'],
    ['eu', 'all', '2027-01-15'], ['eu', 'winter', '2027-07-15'], ['eu', 'summer', '2027-01-15'],
  ])('%s, %s', (group, intake, date) => {
    expect(next(byGroup, DEC_29, group, intake).deadline!.closesOn).toBe(date);
  });

  it('moves to the second round when the first has passed', () => {
    const rounds = [deadline({ closes_md: '07-15', opens_md: '06-01' }), deadline({ closes_md: '05-15', opens_md: '04-01' })];
    expect(next(rounds, '2027-05-15T12:00:00Z').deadline!.closesOn).toBe('2027-05-15');
    expect(next(rounds, '2027-05-16T12:00:00Z')).toMatchObject({ label: 'opens_later', deadline: { closesOn: '2027-07-15' } });
  });

  it('prefers an open intake over a closed one', () => {
    const records = [deadline({ intake: 'summer', closes_md: '12-01' }), deadline({ closes_md: '12-20', closes_date: '2027-12-20', start_term: '2027-winter' })];
    expect(next(records).deadline!.closesOn).toBe('2027-12-20');
  });

  it.each(['german_degree', 'scholarship', 'early_bird', 'other'] as const)('never uses a %s date', (limited_to) => {
    const records = [deadline({ limited_to, closes_md: '09-15' })];
    for (const group of ['non_eu', 'eu'] as const) {
      expect(next(records, DEC_29, group)).toMatchObject({ label: 'no_date', reason: 'group_unknown', deadline: null });
      expect(deadlinesFor(program(records), group, DEC_29)).toMatchObject({ main: [], extra: [{ closesOn: '2027-09-15' }] });
    }
  });

  it('uses "no visa needed" for EU students only', () => {
    const records = [deadline({ limited_to: 'no_visa_needed', closes_md: '09-15' })];
    expect(next(records, DEC_29, 'eu').deadline!.closesOn).toBe('2027-09-15');
    expect(next(records, DEC_29, 'non_eu').deadline).toBeNull();
  });

  it('does not guess the start of an early round that closes in the autumn before', () => {
    const early = deadline({ limited_to: 'early_bird', closes_md: '11-15' });
    expect(resolveDeadline(early, [], DEC_29).term).toBeNull();
    expect(resolveDeadline({ ...early, closes_date: '2027-11-15', start_term: '2028-winter' }, [], DEC_29).term).toBe('2028-winter');
  });

  it('says why there is no date', () => {
    expect(summaryLine(next([]), 'non_eu')).toBe('No date published');
    expect(summaryLine(next([deadline({ group: 'eu' })]), 'non_eu')).toBe('Needs checking · No general date for non-EU');
    expect(summaryLine(next([deadline({})], DEC_29, 'eu', 'summer', { intakes: ['winter'] }), 'eu'))
      .toBe('No start in this intake');
  });
});

describe('official pages that disagree', () => {
  const conflict = (field: string, ...days: (string[] | string)[]): Conflict => ({
    field, note: null, options: days.map((value, i) => ({ value, source_url: `https://example.org/${i}` })),
  });
  const about = (record: Deadline, ...conflicts: Conflict[]) => resolveDeadline(record, conflicts, DEC_29);

  it('shows the earlier day with the other one and its page', () => {
    const result = about(deadline({ group: 'eu', closes_md: '05-31' }), conflict('deadlines.winter.eu', ['05-31'], ['05-31', '2027-07-15']));
    expect(result.conflicts).toEqual([{ about: 'closing', others: [{ day: '07-15', url: 'https://example.org/1' }] }]);
    expect(summaryLine(next([deadline({ closes_md: '05-31' })], DEC_29, 'eu', 'all', { conflicts: [conflict('deadlines.winter.all', ['05-31'], ['07-15'])] }), 'eu'))
      .toContain('Official pages disagree, earliest day shown');
  });

  it('leaves out conflicts about other groups, intakes and rounds', () => {
    const record = deadline({ group: 'eu', closes_md: '05-31' });
    for (const field of ['deadlines.winter.non_eu', 'deadlines.summer.eu', 'gre']) {
      expect(about(record, conflict(field, ['05-31'], ['07-15'])).conflicts).toEqual([]);
    }
    expect(about(record, conflict('deadlines.winter.eu', ['06-15'], ['07-15'])).conflicts).toEqual([]);
  });

  it('does not use the opening day of the other page', () => {
    const conflicts = conflict('deadlines.winter.eu', ['03-01'], ['07-15']);
    expect(about(deadline({ group: 'eu', closes_md: '03-01', opens_md: '06-01' }), conflicts))
      .toMatchObject({ opensOn: null, label: 'closing_only' });
    expect(about(deadline({ group: 'eu', closes_md: '03-01', opens_md: '12-01' }), conflicts).label).toBe('open_now');
  });

  it('tells the student to ask if a closed deadline may still be open', () => {
    const record = deadline({ intake: 'summer', closes_md: '11-30' });
    const options = { intakes: ['summer'], conflicts: [conflict('deadlines.summer.all', ['11-30'], ['01-15'])] };
    const at = (now: string) => next([record], now, 'non_eu', 'all', options);
    expect(at('2026-12-29T12:00:00Z')).toMatchObject({ label: 'closed', deadline: { maybeOpenUntil: '2027-01-15' } });
    expect(summarize(at('2026-12-29T12:00:00Z'), 'non_eu').detail).toBe('Ask now: another page says 15 Jan 2027');
    expect(at('2027-01-16T12:00:00Z').deadline!.maybeOpenUntil).toBeNull();
  });
});

describe('fees', () => {
  const fee = (over: Partial<Fee>): Fee => ({
    group: 'non_eu', amount_eur: 6000, valid_from: null, valid_to: null, note: null, source_url: null,
    confidence: 'checked_twice', ...over,
  });
  const fees = [
    fee({ valid_to: '2027-summer' }),
    fee({ amount_eur: 6800, valid_from: '2027-winter', valid_to: '2028-summer' }),
    fee({ amount_eur: null, valid_from: '2028-winter' }),
    fee({ group: 'eu', amount_eur: 0 }),
  ];

  it('depends on the start and the group, with both ends included', () => {
    expect((['2026-winter', '2027-summer', '2027-winter', '2028-summer'] as const).map((t) => feeFor(fees, 'non_eu', t).amount))
      .toEqual([6000, 6000, 6800, 6800]);
    expect(feeFor(fees, 'eu', '2027-winter').amount).toBe(0);
  });

  it('never shows an old amount or "free" for a fee that is not known', () => {
    expect(feeFor(fees, 'non_eu', '2028-winter')).toMatchObject({ amount: null, newFeePending: true });
    expect(feeFor([], 'eu', '2027-winter')).toMatchObject({ amount: null, confidence: 'not_confirmed', newFeePending: false });
    expect(feeFor([fees[0]], 'eu', '2027-summer').amount).toBeNull();
  });

  it('uses a fee for everyone, but the group’s own fee first', () => {
    const all = fee({ group: 'all', amount_eur: 100 });
    expect(feeFor([all], 'eu', '2027-winter').amount).toBe(100);
    expect(feeFor([all, fee({})], 'non_eu', '2027-winter').amount).toBe(6000);
  });

  it('names the start', () => {
    expect([termText('2027-summer'), termText('2027-winter'), termText('2099-winter')])
      .toEqual(['summer 2027', 'winter 2027/28', 'winter 2099/00']);
  });
});

describe('all 283 programs', () => {
  const moments = [
    '2026-12-29T12:00:00Z', '2026-12-31T22:59:00Z', '2026-12-31T23:00:00Z', '2027-01-15T22:59:30Z',
    '2027-01-15T23:00:00Z', '2027-02-28T12:00:00Z', '2027-03-31T21:59:00Z', '2027-03-31T22:01:00Z',
    '2027-05-31T21:59:59Z', '2027-05-31T22:00:00Z', '2027-07-15T21:59:00Z', '2027-07-15T22:01:00Z',
    '2027-09-30T21:59:00Z', '2027-09-30T22:01:00Z', '2027-11-30T23:00:00Z', '2028-02-29T12:00:00Z',
  ];
  const groups = ['non_eu', 'eu'] as const;
  const intakes = ['all', 'winter', 'summer'] as const;

  it.each(moments)('no passed or limited date is current at %s', (moment) => {
    const now = new Date(moment);
    // Germany's date worked out without the code under test: UTC+2 in summer time, UTC+1 otherwise.
    const summerTime = moment >= '2027-03-28' && moment < '2027-10-31';
    const today = new Date(now.getTime() + (summerTime ? 2 : 1) * 3_600_000).toISOString().slice(0, 10);

    for (const group of groups) {
      for (const intake of intakes) {
        const programs = programsFor({ group, intake }, now);
        expect(programs).toHaveLength(283);
        for (const p of programs) {
          for (const d of [...p.deadlines, ...p.extraDeadlines]) {
            expect(d.closesAt.getTime() + 60_000, p.id).toBeGreaterThan(now.getTime());
            expect(d.closesOn >= today, p.id).toBe(true);
            expect(d.daysLeft, p.id).toBeGreaterThanOrEqual(0);
            // Only a date from the university itself goes without "Expected".
            if (!d.expected) expect(d.record.closes_date, p.id).toBe(d.closesOn);
            if (d.label === 'open_now') expect(d.opensOn! <= today, p.id).toBe(true);
            if (d.label === 'opens_later') expect(d.opensOn! > today, p.id).toBe(true);
            if (d.opensOn) {
              expect(d.opensOn < d.closesOn, p.id).toBe(true);
              expect(daysBetween(d.opensOn, d.closesOn), p.id).toBeLessThan(366);
            }
          }
          const { deadline: shown, label } = p.next;
          expect(label === 'no_date' || p.next.replaced || p.next.closedOn !== null, p.id).toBe(shown === null);
          expect(p.deadline).toBe(shown?.closesOn ?? null);
          if (!shown) continue;
          expect(['all', group]).toContain(shown.record.group);
          if (intake !== 'all') expect(shown.record.intake).toBe(intake);
          if (!(group === 'eu' && shown.record.limited_to === 'no_visa_needed')) {
            expect(shown.record.limited_to, p.id).toBeNull();
          }
          // No date that is not closed is earlier than the one shown.
          if (label !== 'closed') {
            const earlier = p.deadlines.filter((d) => d.label !== 'closed' && d.closesAt < shown.closesAt &&
              (intake === 'all' || d.record.intake === intake));
            expect(earlier, p.id).toEqual([]);
          }
          expect(p.tuitionFee.term).toBe(shown.term);
        }
      }
    }
  });

  it('says that a planned fee is planned', () => {
    const luebeck = programsFor({ group: 'non_eu', intake: 'winter' }, DEC_29).find((p) => p.id === '9003')!;
    expect(luebeck.tuitionFee.amount).toBe(2500);
    expect(feeWarning(luebeck.tuitionFee)).toMatch(/^Planned, not final/);
  });

  it('counts the labels on 29 December 2026', () => {
    const labels = (group: StudentGroup) => {
      const out: Record<string, number> = {};
      for (const p of programsFor({ group, intake: 'all' }, DEC_29)) out[p.next.label] = (out[p.next.label] ?? 0) + 1;
      return out;
    };
    expect(labels('non_eu')).toEqual({ open_now: 61, opens_later: 111, closing_only: 80, closed: 15, no_date: 16 });
    expect(labels('eu')).toEqual({ open_now: 76, opens_later: 92, closing_only: 87, closed: 12, no_date: 16 });
  });

  it('keeps every program id of the old app', () => {
    const old = JSON.parse(readFileSync('data/studienatlas_masters.json', 'utf8')) as { programs: { id: number }[] };
    const ids = (programs: { id: number }[]) => programs.map((p) => p.id).sort((a, b) => a - b);
    expect(ids(programRecords)).toEqual(ids(old.programs));
  });

  it('shows TUM’s new fee to students who start in winter 2027/28', () => {
    const informatics = (group: StudentGroup, intake: Intake, now = DEC_29) => {
      const p = programsFor({ group, intake }, now).find(({ id }) => id === '3607')!;
      return [p.tuitionFee.term, p.tuition_semester];
    };
    expect(informatics('non_eu', 'winter')).toEqual(['2027-winter', 6800]);
    expect(informatics('non_eu', 'summer', new Date('2026-11-01T12:00:00Z'))).toEqual(['2027-summer', 6000]);
    expect(informatics('eu', 'winter')).toEqual(['2027-winter', 0]);
  });

  // Dates and tuition per semester for five programs, read from tests/fixtures/programs.json by hand.
  it.each([
    ['5576', ['2027-03-31', 1500], ['2027-07-15', 0]],
    ['3736', ['2027-05-31', 1500], ['2027-01-15', 0]],
    ['4249', ['2027-04-15', 1500], ['2027-01-15', 0]],
    ['6119', ['2027-01-15', 1500], ['2027-03-15', 0]],
    ['3727', ['2027-04-15', 4000], ['2027-07-15', 0]],
  ])('switching the group changes deadline, fee and route of program %s together', (id, nonEu, eu) => {
    const see = (group: StudentGroup) => {
      const p = programsFor({ group, intake: 'all' }, DEC_29).find((one) => one.id === id)!;
      return { seen: [p.deadline, p.tuition_semester], route: p.application_route, vpd: p.vpd_required };
    };
    expect(see('non_eu')).toMatchObject({ seen: nonEu, route: expect.any(String), vpd: expect.any(String) });
    expect(see('eu')).toEqual({ seen: eu, route: null, vpd: null });
  });
});
