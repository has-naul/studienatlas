import type { DeadlineConflict, ResolvedDeadline } from '../../rules/deadlines';
import {
  closingText, conflictText, cutoffTexts, dateText, dayText, groupName, limitedToText, noteText, termText,
} from '../../rules/text';
import { germanMoment } from '../../rules/germanTime';
import type { Program } from '../../types';
import { triggerDownload } from '../../utils/download';
import { icsText, type CalendarEvent } from '../../utils/ics';

const REMINDER_DAYS = [7, 1];

export const startText = ({ term, record }: ResolvedDeadline) =>
  term ? `${termText(term)} start` : `${record.intake} start, year not clear`;

/** The conflict with the other days, but without links. */
export const conflictLine = (conflict: DeadlineConflict) =>
  [conflictText(conflict), conflict.others.map(({ day }) => dayText(day)).join(', ')].filter(Boolean).join(' ');

export const isDisputed = ({ conflicts }: ResolvedDeadline) => conflicts.some((c) => c.about === 'closing');

export function deadlineEvent(program: Program, deadline: ResolvedDeadline, now: Date): CalendarEvent {
  const { record, expected, closesOn, closesAt } = deadline;
  const who = limitedToText(record);
  const note = noteText(deadline);
  const url = record.source_url ?? program.url;
  const warnings = [
    expected && 'expected date',
    record.confidence === 'not_confirmed' && 'not confirmed',
    isDisputed(deadline) && 'official pages disagree',
    who && 'only some applicants',
  ].filter(Boolean).join(', ');

  return {
    // With the date in it, two rounds of one program can never replace each other.
    uid: [program.id, record.intake, record.group, record.limited_to ?? 'main', closesOn].join('-') + '@studienatlas',
    at: closesAt,
    title: `Application deadline${warnings && ` (${warnings})`}: ${program.name}, ${program.university}`,
    description: [
      `Program: ${program.name} (${program.degree})`,
      `University: ${program.university}, ${program.city}`,
      `Intake: ${startText(deadline)}`,
      `Applicants: ${groupName(program.group)}`,
      who,
      `Closes: ${cutoffTexts(deadline).german}`,
      expected && 'This date is only expected. The university has not given it for this year. Check the official page again before you rely on it.',
      record.confidence === 'not_confirmed' && 'No recent check confirms this date.',
      ...deadline.conflicts.map(conflictLine),
      note && `Note: ${note}`,
      `Official page: ${url}`,
      `Saved from Studienatlas on ${dateText(germanMoment(now).date)}. Always check the official page before you apply.`,
    ].filter(Boolean).join('\n'),
    url,
    reminders: REMINDER_DAYS,
  };
}

export function downloadDeadline(program: Program, deadline: ResolvedDeadline) {
  const now = new Date();
  const text = icsText(deadlineEvent(program, deadline, now), now);
  triggerDownload(
    new Blob([text], { type: 'text/calendar;charset=utf-8' }),
    `deadline-${program.id}-${deadline.record.intake}-${deadline.closesOn}.ics`
  );
}

/** Names the deadline for screen readers, because every row has the same button. */
export const addToCalendarLabel = (program: Program, deadline: ResolvedDeadline) =>
  `Add to my calendar: ${program.name}, ${program.university}, ${closingText(deadline)}`;
