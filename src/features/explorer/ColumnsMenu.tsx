import { Columns3 } from 'lucide-react';
import { ALL_TOGGLEABLE_COLUMNS } from './ProgramTable';
import type { Columns } from './useColumns';

/** Column visibility picker (every column except University / Program is hideable). */
export function ColumnsMenu({ columns }: { columns: Columns }) {
  const {
    hiddenColumnIds,
    hiddenColumnSet,
    toggleColumn,
    showAllColumns,
    columnsMenuOpen,
    setColumnsMenuOpen,
    columnsMenuRef,
  } = columns;

  return (
    <div ref={columnsMenuRef} className="relative">
      <button
        type="button"
        onClick={() => setColumnsMenuOpen((o) => !o)}
        aria-expanded={columnsMenuOpen}
        className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17162E] bg-[#F0EDFF] px-3 py-1.5 text-xs font-extrabold text-[#17162E] hover:bg-[#FFD426] dark:border-[#7666EE] dark:bg-[#231F4D] dark:text-[#F8FAFC] dark:hover:bg-[#312B6B]"
      >
        <Columns3 className="h-3.5 w-3.5 text-[#5B4CE6] dark:text-[#FFD426]" />
        <span>Hide / show columns</span>
        {hiddenColumnIds.length > 0 && (
          <span className="rounded bg-[#FFD426] px-1.5 py-0.5 text-[10px] font-extrabold text-[#17162E] tabular-nums">
            {hiddenColumnIds.length} hidden
          </span>
        )}
      </button>

      {columnsMenuOpen && (
        <div className="absolute right-0 z-40 mt-2 w-60 rounded-xl border-2 border-[#17162E] bg-white p-3 shadow-[4px_4px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-xl dark:shadow-black/50">
          <div className="mb-2 flex items-center justify-between border-b border-[#E2E7F0] pb-2 dark:border-[#252E42]">
            <span className="text-xs font-extrabold text-[#17162E] dark:text-[#F8FAFC]">
              Visible columns
            </span>
            {hiddenColumnIds.length > 0 && (
              <button
                type="button"
                onClick={showAllColumns}
                className="text-[11px] font-bold text-[#5B4CE6] hover:underline dark:text-[#FFD426]"
              >
                Show all
              </button>
            )}
          </div>
          <div className="mb-2 rounded-md bg-[#F4F1FE] px-2 py-1 text-[11px] font-semibold text-[#545270] dark:bg-[#1C2336] dark:text-[#C3CFDF]">
            University / Program (always shown)
          </div>
          <div className="grid max-h-72 gap-1.5 overflow-y-auto pr-1 text-xs">
            {ALL_TOGGLEABLE_COLUMNS.map((col) => {
              const visible = !hiddenColumnSet.has(col.id);
              return (
                <label
                  key={col.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 font-medium text-[#17162E] hover:bg-[#F3F0FF] dark:text-[#F8FAFC] dark:hover:bg-[#1C2336]"
                >
                  <input
                    type="checkbox"
                    checked={visible}
                    onChange={() => toggleColumn(col.id)}
                    className="h-4 w-4 rounded accent-[#5B4CE6] dark:accent-[#FACC15]"
                  />
                  <span>{col.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
