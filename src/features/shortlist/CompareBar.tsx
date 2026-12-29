interface CompareBarProps {
  compareIds: Set<string>;
  onClear: () => void;
  onCompare: () => void;
}

export function CompareBar({ compareIds, onClear, onCompare }: CompareBarProps) {
  return (
    <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D4DFF5] bg-[#F2F6FF] px-4 py-2.5 text-xs dark:border-[#243554] dark:bg-[#131D2E]">
      <div>
        <strong className="text-[#101828] dark:text-[#EEF2F7]">
          {compareIds.size} selected for comparison
        </strong>
        <span className="ml-2 text-[#526075] dark:text-[#96A5BA]">
          Check 2 or more programs in the table below to compare side by side.
        </span>
      </div>
      <div className="flex items-center gap-2">
        {compareIds.size > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-xs font-semibold text-[#526075] hover:underline dark:text-[#96A5BA]"
          >
            Clear selection
          </button>
        )}
        <button
          type="button"
          disabled={compareIds.size < 2}
          onClick={onCompare}
          className="rounded-lg bg-[#1E40AF] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45 dark:bg-[#7DA8FF] dark:text-[#0E1520]"
        >
          Compare ({compareIds.size})
        </button>
      </div>
    </div>
  );
}
