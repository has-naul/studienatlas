// The words for deadlines and fees, shared by every screen and the CSV export.
import type { Confidence, Deadline, IsoDate, MonthDay, StartTerm } from '../data/schema';
import type { DeadlineConflict, NextDeadline, ResolvedDeadline, StudentGroup } from './deadlines';
import type { FeeResult } from './fees';
import { momentIn } from './germanTime';

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});
const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** The word for every value that is missing. */
export const UNKNOWN = 'Unknown';
/** For how applicants are selected: the official pages were read, and they do not say it. */
export const NOT_STATED = 'Not stated';
/** For a rule that is not known for the student's group, though it may be for the other group. */
export const NEEDS_CHECKING = 'Needs checking';

export const groupName = (group: StudentGroup) => (group === 'eu' ? 'EU' : 'non-EU');

export const dateText = (date: IsoDate) => dateFmt.format(new Date(date));
export const dayText = (day: MonthDay) => dayFmt.format(new Date(`2024-${day}`));

/** "summer 2027" or "winter 2027/28". */
export function termText(term: StartTerm): string {
  const [year, intake] = term.split('-');
  return intake === 'summer' ? `summer ${year}` : `winter ${year}/${String(Number(year) + 1).slice(-2)}`;
}

export const confidenceText: Record<Confidence, string> = {
  checked_twice: 'Checked twice',
  checked_once: 'Checked once',
  not_confirmed: 'Not confirmed',
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The closing date, never without its warning when the year is only expected. */
export function closingText({ closesOn, expected, record }: ResolvedDeadline): string {
  return `${expected ? 'Expected ' : ''}${dateText(closesOn)}` +
    (record.confidence === 'not_confirmed' ? ' (not confirmed)' : '');
}

export function daysLeftText(days: number): string {
  return days === 0 ? 'Last day today' : days === 1 ? '1 day left' : `${days} days left`;
}

const statusText = {
  open_now: 'Open now',
  opens_later: 'Opens later',
  closing_only: 'Opening date unknown',
  closed: 'Closed',
};

/** The state of one round. Another round for the same start can still be open. */
export const statusOf = (deadline: ResolvedDeadline) =>
  deadline.closedTerm ? 'This round is closed' : statusText[deadline.label];

export interface DeadlineSummary {
  status: string;
  date: string | null;
  /** One short line that belongs to the status. */
  detail: string | null;
  start: string | null;
  conflict: boolean;
}

/** What the table, cards, comparison and details say about the next deadline. */
export function summarize(next: NextDeadline, group: StudentGroup): DeadlineSummary {
  const { deadline } = next;
  const base = { date: null, detail: null, start: null, conflict: false };
  if (next.replaced) return { ...base, status: 'Program replaced' };

  if (!deadline) {
    if (next.closedOn) {
      return {
        ...base,
        status: next.label === 'closed' ? `Closed for ${next.closedTerms.map(termText).join(' and ')}` : 'No date published',
        detail: `Closed on ${dateText(next.closedOn)}, next date not published` +
          (next.openForSome ? '. Some applicants can still apply, see the details' : ''),
      };
    }
    if (next.reason === 'intake_not_offered') return { ...base, status: 'No start in this intake' };
    if (next.reason === 'group_unknown') {
      return { ...base, status: NEEDS_CHECKING, detail: `No general date for ${groupName(group)}` };
    }
    return { ...base, status: 'No date published' };
  }

  const shared = {
    start: deadline.term && capital(`${termText(deadline.term)} start`),
    conflict: deadline.conflicts.some((c) => c.about === 'closing'),
  };
  if (next.label === 'closed') {
    return {
      ...shared,
      status: `Closed for ${next.closedTerms.map(termText).join(' and ')}`,
      date: `Next: ${closingText(deadline).replace(/^E/, 'e')}`,
      detail: deadline.maybeOpenUntil
        ? `Ask now: another page says ${dateText(deadline.maybeOpenUntil)}`
        : next.undatedIntakes.length > 0
          ? `No date published for ${next.undatedIntakes.join(' and ')}`
          : next.openForSome ? 'Some applicants can still apply, see the details' : null,
    };
  }
  return {
    ...shared,
    status: statusText[deadline.label],
    date: closingText(deadline),
    detail:
      deadline.label === 'open_now' ? daysLeftText(deadline.daysLeft)
        : deadline.label === 'opens_later' ? openingText(deadline)
          : deadline.daysLeft <= 14 ? daysLeftText(deadline.daysLeft) : null,
  };
}

/** A one-time date that is over. */
export const passedText = ({ intake, closes_date }: Deadline) =>
  `The ${intake} round closed on ${dateText(closes_date!)}. The next date is not published.`;

export function openingText({ opensOn, label, expected }: ResolvedDeadline): string {
  if (!opensOn) return 'Opening date unknown';
  const verb = label === 'open_now' ? 'Opened' : 'Opens';
  return expected ? `${verb} ${dateText(opensOn)} (expected)` : `${verb} ${dateText(opensOn)}`;
}

/** The summary on one line. */
export function summaryLine(next: NextDeadline, group: StudentGroup): string {
  const { date, status, detail, start, conflict } = summarize(next, group);
  const main = next.label === 'closed' ? [status, date] : [date, status];
  return [...main, detail, start, conflict && 'Official pages disagree, earliest day shown']
    .filter(Boolean)
    .join(' · ');
}

/** The cutoff in Germany and at the student's place. `timeZone` is only passed in tests. */
export function cutoffTexts({ closesAt, closesOn, closesTime }: ResolvedDeadline, timeZone?: string) {
  const local = momentIn(timeZone, closesAt);
  const same = local.date === closesOn && local.time === closesTime;
  return {
    german: `${dateText(closesOn)}, ${closesTime} in Germany`,
    local: same ? 'The same time where you are' : `${dateText(local.date)}, ${local.time} where you are`,
  };
}

const limitText: Record<NonNullable<Deadline['limited_to']>, string> = {
  german_degree: 'Only with a degree or certificate from Germany',
  no_visa_needed: 'Only if you do not need a visa',
  scholarship: 'Scholarship round',
  early_bird: 'Early-bird round with a discount, not the final deadline',
  other: 'Only for some applicants, see the note',
};

/** Who an extra route is for. */
export const limitedToText = ({ limited_to }: Deadline) => limited_to && limitText[limited_to];

export function conflictText({ about, others }: DeadlineConflict): string {
  const start = about === 'closing'
    ? 'Official pages disagree, earliest day shown.'
    : 'Official pages disagree about the opening day.';
  if (others.length === 0) return `${start} Another official page gives no date.`;
  return `${start} Other day given:`;
}

/** A record's note without the parts that the app shows in its own words. */
export function noteText({ record, rolledOver, conflicts }: ResolvedDeadline): string | null {
  const note = conflicts.length > 0 ? record.note?.replace(/^Official pages disagree[.:]?\s*/, '') : record.note;
  return note ? `${rolledOver ? 'Note from the last round: ' : ''}${note}` : null;
}

/** What must be read with a fee. Notes that only name a semester say when the page was read, which helps nobody. */
export function feeNote({ record }: FeeResult): string | null {
  const note = record?.note ?? null;
  if (!note || /^(SS|WS) \d{4}(\/\d{2})?$/.test(note)) return null;
  return note.replace(/^Old data: /, 'Older data, not confirmed: ');
}

/** The fee note in one line, for places with no room for the details. */
export const feeWarning = (fee: FeeResult) => (fee.newFeePending ? 'New fee not published' : feeNote(fee));

/** The same in a few words, for tables and cards. */
export function shortFeeWarning(fee: FeeResult): string | null {
  if (fee.newFeePending) return 'New fee not published';
  const note = feeNote(fee);
  return note && (note.startsWith('Planned') ? 'Planned, not final' : 'See fee note');
}
