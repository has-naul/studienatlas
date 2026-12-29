import { useMemo, useRef } from 'react';
import { DEFAULT_CLOSING_TIME } from '../data/schema';
import type { StudentGroup } from '../rules/deadlines';
import { germanMoment, hasPassed } from '../rules/germanTime';
import type { FilterState, Program, StudentProfile } from '../types';
import { chosenIntake, programsFor } from '../utils/programs';
import { useNow } from './useNow';
import { useSavedState } from './useSavedData';

/** True once a new day has begun in Germany or one of the deadlines has passed. Nothing else changes with time. */
function changesPrograms(programs: Program[], from: Date, to: Date): boolean {
  return germanMoment(from).date !== germanMoment(to).date ||
    programs.some((p) => [...p.deadlines, ...p.extraDeadlines].some(
      (d) => hasPassed(d.closesAt, d.record.closes_time ?? DEFAULT_CLOSING_TIME, to)
    ));
}

/** The student's group, and all programs as this student sees them now. */
export function useStudent(filters: FilterState, profile: StudentProfile) {
  const shown = useRef<Program[]>([]);
  const now = useNow((from, to) => changesPrograms(shown.current, from, to));
  const [savedGroup, setGroup] = useSavedState<StudentGroup>('applicantGroup', 'non_eu');
  const group: StudentGroup = savedGroup === 'eu' ? 'eu' : 'non_eu';
  const intake = chosenIntake(filters, profile);

  // `now` can be hours old, because it only changes when a program does. The other group may need a newer one.
  const programs = useMemo(() => programsFor({ group, intake }, new Date()), [group, intake, now]);
  shown.current = programs;
  const programById = useMemo(() => new Map(programs.map((p) => [p.id, p])), [programs]);

  return { now, group, setGroup, programs, programById };
}
