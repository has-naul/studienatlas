import type { Program } from '../../types';
import { formatEuro } from '../../utils/programs';

/** Tuition in a table cell: per semester and per year. */
export function TableTuition({ program: p }: { program: Program }) {
  return (
    <>
      {p.tuition === 0 ? (
        <span className="inline-block rounded-md bg-[#E9F7EF] px-2 py-0.5 text-[11px] font-semibold text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]">
          Free (€0)
        </span>
      ) : p.tuition != null ? (
        <div>
          <div className="font-semibold text-[#101828] dark:text-[#F8FAFC]">
            {formatEuro(p.tuition_semester ?? p.tuition / 2)}/sem
          </div>
          <div className="text-[11px] text-[#526075] dark:text-[#C3CFDF]">
            {formatEuro(p.tuition)}/yr
          </div>
          {p.tuition_label && (
            <div className="mt-0.5 text-[10.5px] font-medium text-[#9A4D09] dark:text-[#FDE047]">
              {p.tuition_label}
            </div>
          )}
        </div>
      ) : (
        p.tuition_label ?? '—'
      )}
    </>
  );
}

/** Tuition on a card: per semester. */
export function CardTuition({ program: p }: { program: Program }) {
  return (
    <>
      {p.tuition_semester == null
        ? 'Check fees'
        : p.tuition_semester === 0
          ? 'Free (€0)'
          : `${formatEuro(p.tuition_semester)}/sem`}
      {p.tuition_label && (
        <span className="block text-[10.5px] font-medium text-[#9A4D09] dark:text-[#FDE047]">
          {p.tuition_label}
        </span>
      )}
    </>
  );
}

/** Tuition in the details: per year. */
export function DetailsTuition({ program }: { program: Program }) {
  return (
    <>
      {formatEuro(program.tuition)}
      {program.tuition_label && (
        <span className="block text-[10.5px] font-medium text-[#9A4D09] dark:text-[#FDE047]">
          {program.tuition_label}
        </span>
      )}
    </>
  );
}
