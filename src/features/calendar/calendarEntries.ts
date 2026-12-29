import type { Intake } from '../../data/schema';
import { nextDeadline, type NextDeadline, type ResolvedDeadline, type Situation } from '../../rules/deadlines';
import type { Program } from '../../types';

export interface DatedEntry {
  program: Program;
  deadline: ResolvedDeadline;
}

export interface UndatedEntry {
  program: Program;
  next: NextDeadline;
  /** Set if the program has dates, but none for this intake. */
  intake: Intake | null;
}

/** Programs, or single intakes of a program, without a general date for this student. */
function undatedOf(program: Program, intake: Situation['intake'], now: Date): UndatedEntry[] {
  const { next, record, group, deadlines, extraDeadlines } = program;
  if (next.reason === 'intake_not_offered') return [];
  if (!next.deadline) return [{ program, next, intake: null }];
  if (intake !== 'all') return [];
  return (record.intakes.value ?? [])
    .filter((value) => !deadlines.some((d) => d.record.intake === value))
    .map((value) => ({
      program,
      intake: value,
      next: nextDeadline(record, { group, intake: value }, now, { main: deadlines, extra: extraDeadlines }),
    }));
}

/** Every deadline of these programs: months from today on, then closed rounds, then what has no date. */
export function calendarEntries(programs: Program[], intake: Situation['intake'], now: Date) {
  const dated = programs
    .flatMap((program): DatedEntry[] =>
      [...program.deadlines, ...program.extraDeadlines].map((deadline) => ({ program, deadline }))
    )
    .filter(({ deadline }) => intake === 'all' || deadline.record.intake === intake)
    .sort((a, b) => a.deadline.closesAt.getTime() - b.deadline.closesAt.getTime());

  const months = new Map<string, DatedEntry[]>();
  const closed: DatedEntry[] = [];
  for (const entry of dated) {
    if (entry.deadline.label === 'closed') {
      closed.push(entry);
      continue;
    }
    const key = entry.deadline.closesOn.slice(0, 7);
    if (!months.has(key)) months.set(key, []);
    months.get(key)!.push(entry);
  }
  return { months: [...months], closed, undated: programs.flatMap((p) => undatedOf(p, intake, now)) };
}
