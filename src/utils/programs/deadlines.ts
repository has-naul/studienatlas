import type { FilterState, Program, StudentProfile } from '../../types';

/** The intake a student looks at: the banner filter first, then the profile. */
export function chosenIntake(filters: FilterState, profile: StudentProfile): 'all' | 'winter' | 'summer' {
  if (filters.intake.length === 1) return filters.intake[0];
  return filters.intake.length === 0 ? profile.intake : 'all';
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
