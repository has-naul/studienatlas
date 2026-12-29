import type { ApplicationDeadline, FilterState, Program, StudentProfile } from '../../types';
import { formatDate, matchesIntake } from './format';

export function applicationDeadlines(program: Program): ApplicationDeadline[] {
  if (program.deadline_status) return [];
  if (program.application_deadlines) return program.application_deadlines;
  if (!program.deadline) return [];

  const summer = matchesIntake(program, 'summer');
  const winter = matchesIntake(program, 'winter');
  return [{
    date: program.deadline,
    intake: summer === winter ? null : summer ? 'summer' : 'winter',
  }];
}

export function deadlineLabel(deadline: ApplicationDeadline): string {
  const intake = deadline.intake === 'summer' ? 'Summer' : deadline.intake === 'winter' ? 'Winter' : '';
  return [intake, deadline.audience].filter(Boolean).join(' · ');
}

export function formatProgramDeadline(program: Program): string {
  if (program.deadline_status === 'retired') return 'Program replaced';
  if (program.deadline_status === 'unpublished') return 'Date to be confirmed';
  const date = applicationDeadlines(program)[0];
  if (!date) return formatDate(null);
  const label = deadlineLabel(date);
  return label ? `${formatDate(date.date)} · ${label}` : formatDate(date.date);
}

export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = Date.parse(iso);
  if (Number.isNaN(target)) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.ceil((target - todayUtc) / 86_400_000);
}

export function deadlineFilterStatus(
  program: Program,
  filters: FilterState,
  profile: StudentProfile
): 'match' | 'check' | 'exclude' {
  if (!filters.deadlineBy) return 'match';

  const intake = filters.intake.length === 1 ? filters.intake[0]
    : filters.intake.length === 0 ? profile.intake
    : 'all';
  if (!matchesIntake(program, intake)) return 'exclude';

  const deadlines = applicationDeadlines(program);
  if (deadlines.some(({ date, intake: term }) =>
    date <= filters.deadlineBy && (intake === 'all' || term === intake)
  )) return 'match';

  // A date without an intake cannot rule out either of the program's listed intakes.
  if (intake !== 'all' && deadlines.some(({ intake: term }) => term === null)) {
    return 'check';
  }

  return 'exclude';
}
