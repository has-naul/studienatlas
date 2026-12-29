import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Deadline } from '../src/data/schema';
import { calendarEntries } from '../src/features/calendar/calendarEntries';
import { deadlineEvent } from '../src/features/calendar/deadlineEvent';
import type { StudentGroup } from '../src/rules/deadlines';
import type { Program } from '../src/types';
import { icsText } from '../src/utils/ics';
import { forStudent, programRecords, programsFor } from '../src/utils/programs';
import { AALEN_MARKETING, basePrograms, blobText, button, captureDownloads, openApp, RETIRED, store } from './helpers';
import { NOW } from './setup';

const now = new Date(NOW);

/** A small, strict reader for iCalendar files. It shares nothing with the code that writes them. */
function parseIcs(text: string) {
  expect(text.endsWith('\r\n')).toBe(true);
  expect(text.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  for (const line of text.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);

  const open: string[] = [];
  const event: Record<string, string> = {};
  const alarms: Record<string, string>[] = [];
  for (const line of text.replaceAll('\r\n ', '').split('\r\n').slice(0, -1)) {
    const [, name, value] = line.match(/^([A-Z-]+):(.*)$/)!;
    if (name === 'BEGIN') {
      open.push(value);
      if (value === 'VALARM') alarms.push({});
    } else if (name === 'END') expect(open.pop()).toBe(value);
    else if (open.length > 1) {
      const target = open.at(-1) === 'VALARM' ? alarms.at(-1)! : event;
      expect(target).not.toHaveProperty(name);
      const isText = name === 'SUMMARY' || name === 'DESCRIPTION';
      if (isText) expect(value.replace(/\\[\\;,n]/g, '')).not.toMatch(/[\\;,]/);
      target[name] = isText ? value.replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c)) : value;
    }
  }
  expect(open).toEqual([]);
  const at = event.DTSTART.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/)!.slice(1).map(Number);
  return { event, alarms, startsAt: new Date(Date.UTC(at[0], at[1] - 1, at[2], at[3], at[4], at[5])) };
}

/** A program whose only deadline is a changed copy of a real one. */
function withDeadline(change: Partial<Deadline>, group: StudentGroup = 'non_eu', at = now): Program {
  const record = structuredClone(programRecords.find((p) => p.id === Number(AALEN_MARKETING.id))!);
  record.deadlines = [{
    ...record.deadlines[0], intake: 'winter', group: 'all', limited_to: null, opens_md: null, opens_date: null,
    closes_md: '07-15', closes_date: null, basis: 'expected', start_term: null, note: null, ...change,
  }];
  return forStudent(record, { group, intake: 'all' }, at);
}
const icsOf = (p: Program) =>
  parseIcs(icsText(deadlineEvent(p, [...p.deadlines, ...p.extraDeadlines][0], now), now));

describe('calendar file', () => {
  it.each([
    ['in winter', { closes_md: '01-15' }, '2027-01-15T22:59:00.000Z'],
    ['in summer', { closes_md: '07-15' }, '2027-07-15T21:59:00.000Z'],
    ['on the last day of winter time', { closes_md: '03-27' }, '2027-03-27T22:59:00.000Z'],
    ['on the day summer time starts', { closes_md: '03-28' }, '2027-03-28T21:59:00.000Z'],
    ['with its own time and zone', { closes_md: '01-05', closes_time: '15:00', time_zone: 'Etc/GMT-2' }, '2027-01-05T13:00:00.000Z'],
    ['with its own time in Germany', { closes_md: '07-07', closes_time: '18:00' }, '2027-07-07T16:00:00.000Z'],
  ])('starts at the real closing moment %s', (_, change, moment) => {
    expect(icsOf(withDeadline(change)).startsAt.toISOString()).toBe(moment);
  });

  it('says what the deadline is for, with a reminder days before', () => {
    const p = withDeadline({ closes_date: '2027-07-15', source_url: 'https://example.org/dates', confidence: 'checked_twice' });
    const { event, alarms } = icsOf(p);
    expect(event.SUMMARY).toBe(`Application deadline: ${p.name}, ${p.university}`);
    expect(event.DESCRIPTION).toContain('Intake: winter 2027/28 start\nApplicants: non-EU\nCloses: 15 Jul 2027, 23:59 in Germany\n');
    expect(event.DESCRIPTION).toContain('Official page: https://example.org/dates\n');
    expect(event.DESCRIPTION).not.toMatch(/expected|disagree|confirms/);
    expect(event.URL).toBe('https://example.org/dates');
    expect(alarms.map((a) => a.TRIGGER)).toEqual(['-P7D', '-P1D']);
    expect(icsOf(withDeadline({}, 'eu')).event.DESCRIPTION).toContain('Applicants: EU\n');
  });

  it('warns in plain words about expected, unconfirmed, limited and disputed dates', () => {
    const { event } = icsOf(withDeadline({ limited_to: 'scholarship', confidence: 'not_confirmed' }));
    expect(event.SUMMARY).toMatch(/^Application deadline \(expected date, not confirmed, only some applicants\): /);
    expect(event.DESCRIPTION).toContain('This date is only expected.');
    expect(event.DESCRIPTION).toContain('No recent check confirms this date.');
    expect(event.DESCRIPTION).toContain('Scholarship round');

    const disputed = basePrograms.find((p) =>
      p.deadlines[0]?.label !== 'closed' && p.deadlines[0]?.conflicts.some((c) => c.about === 'closing' && c.others.length)
    )!;
    expect(icsOf(disputed).event.SUMMARY).toContain('official pages disagree');
    expect(icsOf(disputed).event.DESCRIPTION).toMatch(/Official pages disagree, earliest day shown\. Other day given: \d+ \w+/);
  });

  it('keeps every special character', () => {
    const text = `Größe; a, b \\n c\nnext ${'ü€😀'.repeat(40)}`;
    const { event } = parseIcs(icsText({
      uid: 'x', at: now, title: text, description: text, url: 'https://example.org/a,b;c', reminders: [],
    }, now));
    expect(event.SUMMARY).toBe(text);
    expect(event.DESCRIPTION).toBe(text);
    expect(event.URL).toBe('https://example.org/a,b;c');
  });

  it('is valid for every deadline, with a uid that stays the same and is never shared', () => {
    for (const group of ['non_eu', 'eu'] as const) {
      const uids = (at: Date) => programsFor({ group, intake: 'all' }, at).flatMap((p) =>
        [...p.deadlines, ...p.extraDeadlines].map((d) => {
          const { event, startsAt } = parseIcs(icsText(deadlineEvent(p, d, at), at));
          expect(startsAt).toEqual(d.closesAt);
          return event.UID;
        })
      );
      const first = uids(now);
      expect(new Set(first).size).toBe(first.length);
      expect(uids(new Date('2026-12-29T18:00:00Z'))).toEqual(first);
    }
  });
});

describe('calendar entries', () => {
  it('has every deadline of the group once, none passed, and closed rounds apart', () => {
    for (const group of ['non_eu', 'eu'] as const) {
      const programs = programsFor({ group, intake: 'all' }, now);
      const { months, closed } = calendarEntries(programs, 'all', now);
      const dated = months.flatMap(([, entries]) => entries);
      expect(dated.length + closed.length)
        .toBe(programs.reduce((sum, p) => sum + p.deadlines.length + p.extraDeadlines.length, 0));
      expect(dated.every(({ deadline }) => deadline.label !== 'closed' && deadline.closesAt > now)).toBe(true);
      expect(months.map(([month]) => month)).toEqual(months.map(([month]) => month).sort());
      expect(months[0][0] >= '2026-12').toBe(true);
    }
  });

  it('starts at the new month once it is midnight in Germany', () => {
    const at = new Date('2027-01-31T23:00:00Z');
    const p = withDeadline({ closes_md: '01-31' }, 'non_eu', at);
    expect(calendarEntries([p], 'all', at).months).toEqual([]);
    expect(calendarEntries([p], 'all', at).closed).toHaveLength(1);
  });

  it('lists a program without a date for an intake it offers, but not for one it does not offer', () => {
    const p = basePrograms.find((x) =>
      x.record.intakes.value?.length === 2 && x.deadlines.length > 0 && !x.deadlines.some((d) => d.record.intake === 'summer')
    )!;
    expect(calendarEntries([p], 'all', now).undated.map((u) => u.intake)).toEqual(['summer']);
    const winterOnly = basePrograms.find((x) => x.record.intakes.value?.join() === 'winter')!;
    const summer = forStudent(winterOnly.record, { group: 'non_eu', intake: 'summer' }, now);
    expect(calendarEntries([summer], 'summer', now)).toEqual({ months: [], closed: [], undated: [] });
  });
});

describe('calendar page', () => {
  it('follows the chosen intake and says so', () => {
    openApp('/?intake=winter#calendar');
    const main = document.querySelector('main')!;
    expect(main.textContent).toContain('starting from today in Germany (29 Dec 2026)');
    expect(main.textContent).toContain('Only winter starts are shown');
    expect(main.querySelector('section ul')!.textContent).toMatch(/winter 2027\/28 start|winter start/);
    for (const li of main.querySelectorAll('section li')) expect(li.textContent).not.toMatch(/summer 20\d\d start/);
  });

  it('labels limited deadlines', () => {
    const limited = basePrograms.find((p) =>
      p.extraDeadlines.some((d) => d.record.limited_to === 'german_degree' && d.label !== 'closed')
    )!;
    store('shortlist', [limited.id]);
    openApp('/#calendar');
    button('Shortlisted only (1)').click();
    expect(screen.getAllByText('Only with a degree or certificate from Germany').length).toBeGreaterThan(0);
  });

  it('saves a deadline as a file, and offers this for no closed or undated entry', async () => {
    const files = captureDownloads();
    store('shortlist', [AALEN_MARKETING.id, RETIRED.id]);
    const { user } = openApp('/#calendar');
    await user.click(button('Shortlisted only (2)'));
    const add = screen.getAllByRole('button', { name: /^Add to my calendar: / });
    expect(add).toHaveLength(1);
    expect(within(add[0].closest('li')!).getByText(/winter 2027\/28 start/)).toBeTruthy();
    vi.setSystemTime(new Date('2026-12-29T12:00:30Z'));
    await user.click(add[0]);
    await user.click(add[0]);
    expect(files[0].name).toBe('deadline-9129-winter-2027-03-15.ics');
    expect(files[0].blob.type).toBe('text/calendar;charset=utf-8');
    const [first, second] = await Promise.all(files.map(async (f) => parseIcs(await blobText(f.blob))));
    expect(first.startsAt.toISOString()).toBe('2027-03-15T22:59:00.000Z');
    expect(second.event.UID).toBe(first.event.UID);
  });
});
