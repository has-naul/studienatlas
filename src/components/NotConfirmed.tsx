import type { CheckedField, Program } from '../types';

interface NotConfirmedProps {
  program: Program;
  field: CheckedField;
  /** On the same line as the value instead of below it. */
  inline?: boolean;
}

/** The words "Not confirmed" beside a value that no recent check confirms. */
export function NotConfirmed({ program, field, inline = false }: NotConfirmedProps) {
  if (!program.unconfirmed.has(field)) return null;
  return inline ? (
    <span className="font-normal"> (not confirmed)</span>
  ) : (
    <span className="mt-0.5 block whitespace-nowrap text-[10.5px] font-medium text-[#526075] dark:text-[#C3CFDF]">
      Not confirmed
    </span>
  );
}
