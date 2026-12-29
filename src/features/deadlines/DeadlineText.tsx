import type { Program } from '../../types';
import { formatProgramDeadline } from '../../utils/programs';

interface DeadlineTextProps {
  program: Program;
  /** The date has no intake label, so it may not apply to the chosen intake. */
  needsConfirmation?: boolean;
}

/** The deadline as shown in the table, cards and details. */
export function DeadlineText({ program, needsConfirmation = false }: DeadlineTextProps) {
  return <>{needsConfirmation ? 'Check intake deadline' : formatProgramDeadline(program)}</>;
}

/** The full schedule in the details. */
export function DeadlineSchedule({ program }: { program: Program }) {
  if (!program.deadline_detail) return null;

  return (
    <div>
      <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
        Full deadline schedule
      </h3>
      <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">{program.deadline_detail}</p>
    </div>
  );
}
