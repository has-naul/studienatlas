import { Download, LayoutGrid, Search, Table2 } from 'lucide-react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import type { ActiveTab, FilterState } from '../../types';
import { exportProgramsCSV } from '../../utils/export';
import { ColumnsMenu } from './ColumnsMenu';
import type { Columns } from './useColumns';
import type { Results } from './useResults';

export type ViewMode = 'table' | 'cards';

interface ToolbarProps {
  tab: ActiveTab;
  filters: FilterState;
  setFilters: Dispatch<SetStateAction<FilterState>>;
  results: Results;
  columns: Columns;
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  notes: Record<string, string>;
  showToast: (msg: string) => void;
  /** Extra buttons after Export CSV. */
  children?: ReactNode;
}

/** Search, page size, columns, view toggle and export. */
export function Toolbar({
  tab,
  filters,
  setFilters,
  results: { sorted, pageSize, setPageSize, resultsTopRef },
  columns,
  viewMode,
  setViewMode,
  notes,
  showToast,
  children,
}: ToolbarProps) {
  return (
    <div ref={resultsTopRef} className="no-print mt-3 mb-3 flex sm:mt-4 flex-wrap items-center justify-between gap-3 scroll-mt-20">
      {/* The search is for the Explorer. The shortlist always shows every saved program. */}
      {tab === 'explorer' && <div className="relative min-w-[260px] flex-1 max-w-xl">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526075]" />
        <input
          type="search"
          value={filters.query}
          onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
          placeholder="Search university, course, portal (TUMonline, campo, RWTHonline), city…"
          className="h-10 w-full rounded-lg border border-[#D8DFE9] bg-white pl-9 pr-3 text-sm text-[#101828] focus:border-[#1E40AF] focus:outline-none dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
        />
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17162E] bg-white px-2.5 py-1.5 text-xs font-bold text-[#17162E] dark:border-[#7666EE] dark:bg-[#16152B] dark:text-[#F4F3FF]">
          <span>Show</span>
          <select
            aria-label="Programs per page"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="bg-transparent font-extrabold text-[#5B4CE6] focus:outline-none dark:text-[#FFD426]"
          >
            <option value={20}>20</option>
            <option value={25}>25</option>
            <option value={30}>30</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={0}>All</option>
          </select>
          <span className="text-[#545270] dark:text-[#9D9BB8]">/ page</span>
        </label>

        {viewMode === 'table' && <ColumnsMenu columns={columns} />}

        <div className="inline-flex rounded-lg border border-[#D8DFE9] bg-white p-0.5 dark:border-[#2A3950] dark:bg-[#151F2E]">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
              viewMode === 'table'
                ? 'bg-[#EEF3FF] text-[#1E40AF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                : 'text-[#526075] dark:text-[#96A5BA]'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
              viewMode === 'cards'
                ? 'bg-[#EEF3FF] text-[#1E40AF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                : 'text-[#526075] dark:text-[#96A5BA]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Cards
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            exportProgramsCSV(
              sorted,
              notes,
              tab === 'shortlist'
                ? 'studienatlas-shortlist.csv'
                : 'studienatlas-programs.csv'
            );
            showToast('CSV exported');
          }}
          disabled={sorted.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] disabled:opacity-50 dark:border-[#2A3950] dark:bg-[#151F2E] dark:text-[#EEF2F7]"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>

        {children}
      </div>
    </div>
  );
}
