import type { Program } from '../types';

export function ProgramName({ program }: { program: Program }) {
  return (
    <>
      {program.name}
      {program.verify_with_university && (
        <>
          <sup className="ml-0.5" aria-hidden="true">*</sup>
          <span className="sr-only"> (check with the university for updates)</span>
        </>
      )}
    </>
  );
}
