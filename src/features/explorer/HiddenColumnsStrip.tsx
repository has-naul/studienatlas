import { ALL_TOGGLEABLE_COLUMNS } from './ProgramTable';
import type { Columns } from './useColumns';

/** Quick restore for hidden columns. */
export function HiddenColumnsStrip({ columns }: { columns: Columns }) {
  const { hiddenColumnIds, toggleColumn, showAllColumns } = columns;
  if (hiddenColumnIds.length === 0) return null;

  return (
    <div className="no-print mb-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#DFDCF0] bg-[#F4F1FE] px-3 py-2 text-xs dark:border-[#3B3870] dark:bg-[#191B2C]">
      <span className="font-bold text-[#545270] dark:text-[#C3CFDF]">
        Hidden columns (click to restore):
      </span>
      {hiddenColumnIds.map((cid) => {
        const col = ALL_TOGGLEABLE_COLUMNS.find((c) => c.id === cid);
        return (
          <button
            key={cid}
            type="button"
            onClick={() => toggleColumn(cid)}
            className="inline-flex items-center gap-1 rounded-md border border-[#17162E]/30 bg-white px-2 py-0.5 font-bold text-[#5B4CE6] hover:bg-[#FFD426] hover:text-[#17162E] dark:border-[#4B42A3] dark:bg-[#231F4D] dark:text-[#C4BDFF] dark:hover:bg-[#FFD426] dark:hover:text-[#17162E]"
          >
            <span>+ {col?.label ?? cid}</span>
          </button>
        );
      })}
      <button
        type="button"
        onClick={showAllColumns}
        className="ml-auto font-extrabold text-[#5B4CE6] hover:underline dark:text-[#FFD426]"
      >
        Show all columns
      </button>
    </div>
  );
}
