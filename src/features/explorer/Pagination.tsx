import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Results } from './useResults';

export function Pagination({ results }: { results: Results }) {
  const { sorted, totalPages, safePage, pageNumbers, rangeStart, rangeEnd, goToPage } = results;
  if (sorted.length === 0 || totalPages <= 1) return null;

  return (
    <nav
      aria-label="Pagination"
      className="no-print mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#17162E] bg-white px-4 py-3 shadow-[4px_4px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-lg dark:shadow-black/30"
    >
      <span className="text-xs font-semibold text-[#545270] tabular-nums dark:text-[#C3CFDF]">
        Page <strong className="text-[#17162E] dark:text-[#F8FAFC]">{safePage}</strong> of{' '}
        <strong className="text-[#17162E] dark:text-[#F8FAFC]">{totalPages}</strong> · Showing{' '}
        {rangeStart}–{rangeEnd} of {sorted.length} programs
      </span>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => goToPage(safePage - 1)}
          className="inline-flex items-center gap-1 rounded-lg border-2 border-[#17162E] bg-white px-3 py-1.5 text-xs font-bold text-[#17162E] hover:bg-[#FFF9D6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:hover:border-[#FACC15]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Prev
        </button>

        {pageNumbers.map((item, idx) =>
          item === 'ellipsis' ? (
            <span key={`e-${idx}`} className="px-1.5 text-xs font-bold text-[#545270] dark:text-[#C3CFDF]">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              onClick={() => goToPage(item)}
              aria-current={item === safePage ? 'page' : undefined}
              className={`min-w-[34px] rounded-lg border-2 px-2.5 py-1.5 text-xs font-extrabold tabular-nums transition-all ${
                item === safePage
                  ? 'border-[#17162E] bg-[#FFD426] text-[#17162E] shadow-[2px_2px_0px_#17162E] dark:border-[#FACC15]'
                  : 'border-[#DFDCF0] bg-white text-[#17162E] hover:border-[#17162E] hover:bg-[#F0EDFF] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:hover:border-[#B8B0FF]'
              }`}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => goToPage(safePage + 1)}
          className="inline-flex items-center gap-1 rounded-lg border-2 border-[#17162E] bg-white px-3 py-1.5 text-xs font-bold text-[#17162E] hover:bg-[#FFF9D6] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:hover:border-[#FACC15]"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </nav>
  );
}
