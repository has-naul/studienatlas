import { UNKNOWN } from '../../rules/text';
import type { CheckedField, Program } from '../../types';
import type { Results } from './useResults';

const strong = 'text-[#101828] dark:text-[#EEF2F7]';
const link = 'font-semibold text-[#1E40AF] underline dark:text-[#7DA8FF]';

interface CountProps<T> {
  label: string;
  programs: Program[];
  field: CheckedField;
  /** Null = not known for this program. */
  valueOf: (program: Program) => T | null;
  wanted: T;
}

/** How many programs have a value. "Unknown" when it is not known for any of them. */
function Count<T>({ label, programs, field, valueOf, wanted }: CountProps<T>) {
  const matches = programs.filter((p) => valueOf(p) === wanted);
  const notConfirmed = matches.filter((p) => p.unconfirmed.has(field)).length;
  const unknown = programs.length > 0 && programs.every((p) => valueOf(p) === null);
  return (
    // Left out on phones, where it would push the first program down.
    <span className="hidden sm:inline">
      {label}: <strong className={strong}>{unknown ? UNKNOWN : matches.length}</strong>
      {notConfirmed > 0 && ` (${notConfirmed} not confirmed)`}
    </span>
  );
}

interface SummaryStripProps {
  results: Results;
  showClosed: boolean;
  onShowClosed: (show: boolean) => void;
}

/** Live counts above the results, and what is hidden or sorted in another way. */
export function SummaryStrip({ results, showClosed, onShowClosed }: SummaryStripProps) {
  const {
    sorted,
    closedCount,
    confirmationCount,
    matchCount,
    pageStart,
    pageCount,
    pageSize,
    rangeStart,
    rangeEnd,
    goToPage,
    sortKey,
    handleSort,
  } = results;

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#526075] dark:text-[#96A5BA] tabular-nums">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span aria-live="polite">
          Showing{' '}
          <strong className={strong}>
            {sorted.length === 0 ? '0' : `${rangeStart}–${rangeEnd}`}
          </strong>{' '}
          of <strong className={strong}>{sorted.length}</strong>{' '}
          {sorted.length === 1 ? 'program' : 'programs'}
        </span>
        {closedCount > 0 && (
          <span>
            {!showClosed && `${closedCount} closed ${closedCount === 1 ? 'program is' : 'programs are'} hidden `}
            <button type="button" onClick={() => onShowClosed(!showClosed)} className={`no-print ${link}`}>
              {showClosed ? 'Hide' : 'Show'} closed ({closedCount})
            </button>
          </span>
        )}
        {sortKey === 'open' ? (
          <span>Open programs first</span>
        ) : (
          <button type="button" onClick={() => handleSort('open')} className={`no-print ${link}`}>
            Sort by open programs first
          </button>
        )}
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
        <Count label="Free tuition" programs={sorted} field="tuition" valueOf={(p) => p.tuition} wanted={0} />
        <Count label="No-NC" programs={sorted} field="restricted" valueOf={(p) => p.restricted} wanted="No-NC" />
        <Count label="No VPD" programs={sorted} field="vpd" valueOf={(p) => p.vpd_required} wanted="No" />
      </div>
      <span className="hidden sm:inline">
        Click any course title for full requirements, portal links &amp; notes · 2027 QS / THE ranks
      </span>
    </div>
  );
}
