interface EmptyStateProps {
  /** True when nothing is shortlisted, false when filters hide everything. */
  shortlistEmpty: boolean;
  onBrowse: () => void;
  onReset: () => void;
}

export function EmptyState({ shortlistEmpty, onBrowse, onReset }: EmptyStateProps) {
  return (
    <div className="rounded-xl border border-[#E2E7F0] bg-white p-10 text-center dark:border-[#263549] dark:bg-[#151F2E]">
      <p className="text-base font-semibold text-[#101828] dark:text-[#EEF2F7]">
        {shortlistEmpty
          ? 'Your shortlist is empty'
          : 'No programs match your current filters'}
      </p>
      <p className="mt-1 text-sm text-[#526075] dark:text-[#96A5BA]">
        {shortlistEmpty
          ? 'Browse the Explorer and click Shortlist on programs you want to compare.'
          : 'Try widening your filters or clearing the Hide mismatches toggle.'}
      </p>
      <button
        type="button"
        onClick={shortlistEmpty ? onBrowse : onReset}
        className="mt-4 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white dark:bg-[#7DA8FF] dark:text-[#0E1520]"
      >
        {shortlistEmpty
          ? 'Browse all programs'
          : 'Reset filters'}
      </button>
    </div>
  );
}
