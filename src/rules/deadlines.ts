/**
 * The one place that decides which deadline a student sees and what it is called.
 *
 * Next closing date: the date with a year, if it has not passed. Otherwise the next time its day and month
 * come round, marked `expected`. After a one-time date, such as an extension, the usual day
 * counts (`later_years_md`). If that is not known, there is no next date. So a passed date is never shown as the next.
 *
 * Coming start: the first winter (1 October) or summer (1 April) start that has not begun, judged in Germany.
 *
 * Label of one deadline, first rule that fits:
 * 1. open_now:     the opening day is known and has come.
 * 2. closed:       the next closing date is for a later start than the coming one. The coming start has no date left.
 * 3. opens_later:  the opening day is known and still ahead.
 * 4. closing_only: no opening day is known.
 *
 * Example on 29 December: a summer deadline of 30 November next falls in 11 months, for the summer after next,
 * so the coming summer is closed. A winter deadline of 15 July is for the coming winter, so it is not closed.
 *
 * Late dates: a deadline can lie after the start, for example 15 October for winter. It counts as not closed.
 *
 * Of a student's deadlines, the earliest one that is not closed is the next deadline. Only if all are closed is
 * the program closed. Deadlines with `limited_to` never count, except `no_visa_needed` for EU applicants.
 */
import { DEFAULT_CLOSING_TIME } from '../data/schema';
import type {
  Conflict, Deadline, Intake, IsoDate, MonthDay, Program as ProgramRecord, StartTerm,
} from '../data/schema';
import { startTermOf, usualStartTerm } from '../data/terms';
import { dateInYear, daysBetween, germanMoment, hasPassed, toInstant } from './germanTime';

/** The group a student belongs to. Non-EU is the default. */
export type StudentGroup = 'non_eu' | 'eu';

export interface Situation {
  group: StudentGroup;
  intake: Intake | 'all';
}

export type DeadlineLabel = 'open_now' | 'opens_later' | 'closing_only' | 'closed' | 'no_date';

export interface DeadlineConflict {
  about: 'closing' | 'opening';
  /** Days on the other official pages, with the page. Empty: another page gives no date. */
  others: { day: MonthDay; url: string | null }[];
}

export interface ResolvedDeadline {
  record: Deadline;
  label: Exclude<DeadlineLabel, 'no_date'>;
  /** True if the year is not from the university, only worked out from the yearly day and month. */
  expected: boolean;
  /** True if the record gave a year and that date has passed, so its note is about an earlier round. */
  rolledOver: boolean;
  closesAt: Date;
  /** Closing date and time in Germany. */
  closesOn: IsoDate;
  closesTime: string;
  opensOn: IsoDate | null;
  /** Null only for early rounds whose start the page does not name. */
  term: StartTerm | null;
  /** The coming start that this deadline can no longer be used for. Only set with the label "closed". */
  closedTerm: StartTerm | null;
  /** Another official page gives this later day for the closed start, so the student should ask at once. */
  maybeOpenUntil: IsoDate | null;
  daysLeft: number;
  conflicts: DeadlineConflict[];
}

export type NoDateReason =
  | 'unpublished'
  /** Dates exist, but only for the other group or for some applicants of this group. */
  | 'group_unknown'
  | 'intake_not_offered';

export interface NextDeadline {
  label: DeadlineLabel;
  deadline: ResolvedDeadline | null;
  /** The coming starts that are closed. Only set with the label "closed". */
  closedTerms: StartTerm[];
  /** Offered intakes without any date for this student. Only set with the label "closed". */
  undatedIntakes: Intake[];
  /** Closed in general, but a date that only some applicants can use has not passed. */
  openForSome: boolean;
  /** When a one-time date passed, if there is no date after it. */
  closedOn: IsoDate | null;
  /** Only set with the label "no_date". */
  reason: NoDateReason | null;
  /** The program has ended. It is always "closed", without a next date. */
  replaced: boolean;
}

/** The first start of this intake that has not begun on a German date. */
export function comingTerm(intake: Intake, today: IsoDate): StartTerm {
  const year = Number(today.slice(0, 4));
  const begun = today.slice(5) >= (intake === 'winter' ? '10-01' : '04-01');
  return `${begun ? year + 1 : year}-${intake}`;
}

function closingOf(record: Deadline, date: IsoDate) {
  const time = record.closes_time ?? DEFAULT_CLOSING_TIME;
  return { date, time, at: toInstant(date, time, record.time_zone) };
}

/** The next closing date that has not passed. Null: a one-time date is over and the usual day is not known. */
function nextClosing(record: Deadline, now: Date) {
  if (record.closes_date) {
    const closing = closingOf(record, record.closes_date);
    if (!hasPassed(closing.at, closing.time, now)) return { ...closing, expected: false };
  }
  const day = record.later_years_md === undefined ? record.closes_md : record.later_years_md;
  if (day === null) return null;
  // One year back, because it can already be the new year in Germany but not in the deadline's time zone.
  for (let year = Number(germanMoment(now).date.slice(0, 4)) - 1; ; year++) {
    const closing = closingOf(record, dateInYear(year, day));
    if (!hasPassed(closing.at, closing.time, now)) return { ...closing, expected: true };
  }
}

/** True if `day` comes after `from` and no later than `to`, going forward through the year. */
function isBetween(day: MonthDay, from: MonthDay, to: MonthDay): boolean {
  return from < to ? day > from && day <= to : day > from || day <= to;
}

function openingOf(record: Deadline, closing: IsoDate, conflicts: DeadlineConflict[]): IsoDate | null {
  if (record.opens_date && record.closes_date === closing) return record.opens_date;
  const day = record.opens_md ?? record.opens_date?.slice(5);
  if (!day) return null;
  // An opening day between the day shown and the other page's day belongs to the other page.
  const other = conflicts.some(({ about, others }) =>
    about === 'closing' && others.some((o) => isBetween(day, record.closes_md, o.day))
  );
  if (other) return null;
  const sameYear = dateInYear(Number(closing.slice(0, 4)), day);
  return sameYear < closing ? sameYear : dateInYear(Number(closing.slice(0, 4)) - 1, day);
}

/** "2027-07-15" or "07-15" as "07-15". */
const monthDays = (value: unknown): MonthDay[] =>
  (Array.isArray(value) ? value : [value]).filter((v): v is string => typeof v === 'string').map((v) => v.slice(-5));

function conflictsOf(record: Deadline, conflicts: Conflict[]): DeadlineConflict[] {
  if (record.limited_to && record.limited_to !== 'no_visa_needed') return [];
  return conflicts.flatMap((conflict): DeadlineConflict[] => {
    const [kind, intake, group, part] = conflict.field.split('.');
    if (kind !== 'deadlines' || intake !== record.intake) return [];
    if (group !== record.group && group !== 'all') return [];
    const days = conflict.options.flatMap((option) =>
      monthDays(option.value).map((day) => ({ day, url: option.source_url }))
    );
    const shown = part === 'opens' ? record.opens_md : record.closes_md;
    // A program can have several rounds. The conflict is about the one whose day is among its options.
    if (part !== 'opens' && !days.some(({ day }) => day === shown)) return [];
    const others = days.filter(({ day }, i) => day !== shown && days.findIndex((d) => d.day === day) === i);
    return [{ about: part === 'opens' ? 'opening' : 'closing', others }];
  });
}

function termOf(record: Deadline, closing: IsoDate): StartTerm | null {
  // Early rounds for winter can close in the autumn of the year before, so the usual rule does not fit them.
  const unclear = record.intake === 'winter' && !record.start_term && closing.slice(5) >= '10-01' &&
    (record.limited_to === 'early_bird' || record.limited_to === 'scholarship');
  return unclear ? null : startTermOf(record, closing);
}

/** The first day on another official page that has not passed and is still for the coming start. */
function laterDayElsewhere(
  intake: Intake,
  conflicts: DeadlineConflict[],
  coming: StartTerm,
  today: IsoDate
): IsoDate | null {
  const year = Number(today.slice(0, 4));
  return conflicts
    .filter(({ about }) => about === 'closing')
    .flatMap(({ others }) => others.flatMap(({ day }) => [dateInYear(year, day), dateInYear(year + 1, day)]))
    .filter((date) => date >= today && usualStartTerm(intake, date) <= coming)
    .sort()[0] ?? null;
}

export function resolveDeadline(
  record: Deadline,
  programConflicts: Conflict[],
  now: Date
): ResolvedDeadline | null {
  const today = germanMoment(now).date;
  const conflicts = conflictsOf(record, programConflicts);
  const closing = nextClosing(record, now);
  if (!closing) return null;
  const inGermany = germanMoment(closing.at);
  // The opening day of a one-time date says nothing about other years.
  const isUsualYear = closing.expected && record.later_years_md !== undefined;
  const opensOn = isUsualYear ? null : openingOf(record, closing.date, conflicts);
  const term = termOf(record, closing.date);
  const coming = comingTerm(record.intake, today);

  let label: ResolvedDeadline['label'];
  if (opensOn && opensOn <= today) label = 'open_now';
  else if (term && term > coming) label = 'closed';
  else label = opensOn ? 'opens_later' : 'closing_only';

  return {
    record,
    label,
    expected: closing.expected,
    rolledOver: closing.expected && record.closes_date !== null,
    closesAt: closing.at,
    closesOn: inGermany.date,
    closesTime: inGermany.time,
    opensOn,
    term,
    closedTerm: label === 'closed' ? coming : null,
    maybeOpenUntil: label === 'closed' ? laterDayElsewhere(record.intake, conflicts, coming, today) : null,
    daysLeft: daysBetween(today, inGermany.date),
    conflicts,
  };
}

const isForGroup = (record: Deadline, group: StudentGroup) =>
  record.group === 'all' || record.group === group;

/** False for dates that only some students can use. */
const countsAsNext = (record: Deadline, group: StudentGroup) =>
  record.limited_to === null || (record.limited_to === 'no_visa_needed' && group === 'eu');

type WithDeadlines = Pick<ProgramRecord, 'deadlines' | 'conflicts' | 'intakes' | 'still_offered'>;

/** All of a student's deadlines, earliest first: the ones that count, and extra routes for some applicants. */
export function deadlinesFor(program: WithDeadlines, group: StudentGroup, now: Date) {
  const main: ResolvedDeadline[] = [];
  const extra: ResolvedDeadline[] = [];
  /** One-time dates that have passed and count for this student. */
  const over: Deadline[] = [];
  if (!program.still_offered) return { main, extra, over };
  for (const record of program.deadlines) {
    if (!isForGroup(record, group)) continue;
    const resolved = resolveDeadline(record, program.conflicts, now);
    if (resolved) (countsAsNext(record, group) ? main : extra).push(resolved);
    else if (countsAsNext(record, group)) over.push(record);
  }
  const byDate = (a: ResolvedDeadline, b: ResolvedDeadline) => a.closesAt.getTime() - b.closesAt.getTime();
  return { main: main.sort(byDate), extra: extra.sort(byDate), over };
}

export function nextDeadline(
  program: WithDeadlines,
  { group, intake }: Situation,
  now: Date,
  /** Pass the result of deadlinesFor() if it is at hand. */
  { main, extra, over } = deadlinesFor(program, group, now)
): NextDeadline {
  const none: NextDeadline = {
    label: 'no_date', deadline: null, closedTerms: [], undatedIntakes: [], openForSome: false, closedOn: null,
    reason: null, replaced: false,
  };
  if (!program.still_offered) return { ...none, label: 'closed', replaced: true };

  const isIntake = (value: Intake) => intake === 'all' || value === intake;
  const candidates = main.filter((d) => isIntake(d.record.intake));
  const next = candidates.find((d) => d.label !== 'closed');
  if (next) return { ...none, label: next.label, deadline: next };

  const offered = program.intakes.value;
  const today = germanMoment(now).date;
  const passed = over.filter((d) => isIntake(d.intake));
  const closedOn = candidates.length > 0 ? null : passed.flatMap((d) => d.closes_date ?? []).sort().at(-1) ?? null;
  // Only the starts still ahead are closed. For a start that has begun, the next round is simply not published.
  const closedForNow = passed.filter((d) => termOf(d, d.closes_date!) === comingTerm(d.intake, today));
  if (candidates.length > 0 || closedForNow.length > 0) {
    const intakes = [...candidates.map((d) => d.record.intake), ...closedForNow.map((d) => d.intake)];
    const terms = [
      ...candidates.flatMap((d) => d.closedTerm ?? []), ...closedForNow.map((d) => comingTerm(d.intake, today)),
    ];
    return {
      ...none,
      label: 'closed',
      deadline: candidates[0] ?? null,
      closedTerms: [...new Set(terms)].sort(),
      undatedIntakes: (offered ?? []).filter((value) => isIntake(value) && !intakes.includes(value)),
      openForSome: extra.some((d) =>
        isIntake(d.record.intake) && d.label !== 'closed' &&
        d.record.limited_to !== 'early_bird' && d.record.limited_to !== 'scholarship'
      ),
      closedOn,
    };
  }
  if (closedOn) return { ...none, reason: 'unpublished', closedOn };

  if (intake !== 'all' && offered && !offered.includes(intake)) return { ...none, reason: 'intake_not_offered' };
  const othersHaveDates = program.deadlines.some((d) => isIntake(d.intake));
  return { ...none, reason: othersHaveDates ? 'group_unknown' : 'unpublished' };
}
