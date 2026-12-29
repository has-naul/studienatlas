import type { FilterState, Program, StudentProfile } from '../../types';

/** The intake a student looks at: the banner filter first, then the profile. */
export function chosenIntake(filters: FilterState, profile: StudentProfile): 'all' | 'winter' | 'summer' {
  // Both intakes in the banner is the same as none: the profile decides.
  return filters.intake.length === 1 ? filters.intake[0] : profile.intake;
}

/** Compares the deadline that the program shows with the chosen date. A passed date is never shown. */
export function deadlineFilterStatus(
  { next }: Program,
  filters: FilterState
): 'match' | 'check' | 'exclude' {
  if (!filters.deadlineBy) return 'match';
  if (next.deadline) return next.deadline.closesOn <= filters.deadlineBy ? 'match' : 'exclude';
  // Dates exist, but not for the student's group in general, so the program cannot be ruled out.
  return next.reason === 'group_unknown' ? 'check' : 'exclude';
}

/** A later day on another official page for a start that is closed here. The student should ask at once. */
const disputedDay = ({ next, deadlines }: Program) =>
  next.closedTerms.length === 0 ? null : deadlines
    .filter((d) => d.closedTerm && next.closedTerms.includes(d.closedTerm))
    .flatMap((d) => d.maybeOpenUntil ?? [])
    .sort()[0] ?? null;

/**
 * True if the list may leave the program out until the student asks for closed ones.
 * Not if it may still be open: official pages disagree, or one of its intakes has no published date.
 */
export function isSurelyClosed(program: Program): boolean {
  const { label, undatedIntakes } = program.next;
  return label === 'closed' && undatedIntakes.length === 0 && !disputedDay(program);
}

/** Open now, closing date known, opens later, no date, closed. */
function openRank(program: Program): number {
  const { label } = program.next;
  if (label === 'closed') return isSurelyClosed(program) ? 4 : disputedDay(program) ? 1 : 3;
  return { open_now: 0, closing_only: 1, opens_later: 2, no_date: 3 }[label];
}

/** Open programs first, and the nearest closing date first among them. */
export function compareOpenFirst(a: Program, b: Program): number {
  const day = (p: Program) => disputedDay(p) ?? p.deadline ?? '9999';
  return openRank(a) - openRank(b) || day(a).localeCompare(day(b));
}
