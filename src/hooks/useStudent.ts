import { useEffect, useMemo, useState } from 'react';
import type { StudentGroup } from '../rules/deadlines';
import type { FilterState, StudentProfile } from '../types';
import { chosenIntake, programsFor } from '../utils/programs';
import { useSavedState } from './useSavedData';

/** The current moment, renewed at the start of every minute and when the page is looked at again. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      setNow(new Date());
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    // Browsers slow timers down in the background.
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
}

/** The student's group and the time, and all programs as this student sees them now. */
export function useStudent(filters: FilterState, profile: StudentProfile) {
  const now = useNow();
  const [savedGroup, setGroup] = useSavedState<StudentGroup>('applicantGroup', 'non_eu');
  const group: StudentGroup = savedGroup === 'eu' ? 'eu' : 'non_eu';
  const intake = chosenIntake(filters, profile);

  const programs = useMemo(() => programsFor({ group, intake }, now), [group, intake, now]);
  const programById = useMemo(() => new Map(programs.map((p) => [p.id, p])), [programs]);

  return { now, group, setGroup, programs, programById };
}
