import type { Results } from './useResults';

/** Live counts above the results. */
export function SummaryStrip({ results }: { results: Results }) {
  const {
    sorted,
    confirmationCount,
    matchCount,
    pageStart,
    pageCount,
    pageSize,
    rangeStart,
    rangeEnd,
    goToPage,
  } = results;
  const freeCount = sorted.filter((p) => p.tuition === 0).length;
  const noNcCount = sorted.filter((p) => p.restricted === 'No-NC').length;
  const noVpdCount = sorted.filter((p) => p.vpd_required === 'No').length;

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#526075] dark:text-[#96A5BA] tabular-nums">
      <div className="flex flex-wrap items-center gap-4">
        <span>
          Showing{' '}
          <strong className="text-[#101828] dark:text-[#EEF2F7]">
            {sorted.length === 0 ? '0' : `${rangeStart}–${rangeEnd}`}
          </strong>{' '}
          of <strong className="text-[#101828] dark:text-[#EEF2F7]">{sorted.length}</strong>{' '}
          {sorted.length === 1 ? 'program' : 'programs'}
        </span>
        {confirmationCount > 0 && (
          <span>
            {confirmationCount} with a deadline to confirm
            {pageSize > 0 && pageStart + pageCount <= matchCount && (
              <button
                type="button"
                onClick={() => goToPage(Math.floor(matchCount / pageSize) + 1)}
                className="ml-1.5 font-semibold underline"
              >
                View group
              </button>
            )}
          </span>
        )}
        <span>
          Free tuition: <strong className="text-[#101828] dark:text-[#EEF2F7]">{freeCount}</strong>
        </span>
        <span>
          No-NC: <strong className="text-[#101828] dark:text-[#EEF2F7]">{noNcCount}</strong>
        </span>
        <span>
          No VPD: <strong className="text-[#101828] dark:text-[#EEF2F7]">{noVpdCount}</strong>
        </span>
      </div>
      <span>Click any course title for full requirements, portal links &amp; notes · 2027 QS / THE ranks</span>
    </div>
  );
}
