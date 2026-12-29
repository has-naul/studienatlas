interface EmptyStateProps {
  /** True when nothing is shortlisted, false when filters hide everything. */
  shortlistEmpty: boolean;
  /** Programs that match but are hidden because they are closed. */
  hiddenClosed: number;
  onBrowse: () => void;
  onShowClosed: () => void;
  onReset: () => void;
}

export function EmptyState({ shortlistEmpty, hiddenClosed, onBrowse, onShowClosed, onReset }: EmptyStateProps) {
  const [title, text, label, action] = shortlistEmpty
    ? [
        'Your shortlist is empty',
        'Browse the Explorer and click Shortlist on programs you want to compare.',
        'Browse all programs',
        onBrowse,
      ] as const
    : hiddenClosed > 0
      ? [
          hiddenClosed === 1
            ? 'The only program that matches is closed'
            : `All ${hiddenClosed} programs that match are closed`,
          'Applications for the coming start are over, or the program has ended.',
          `Show closed (${hiddenClosed})`,
          onShowClosed,
        ] as const
      : [
          'No programs match your current filters',
          'Try widening your filters or clearing the Hide mismatches toggle.',
          'Reset filters',
          onReset,
        ] as const;

  return (
    <div className="rounded-xl border border-[#E2E7F0] bg-white p-10 text-center dark:border-[#263549] dark:bg-[#151F2E]">
      <p className="text-base font-semibold text-[#101828] dark:text-[#EEF2F7]">{title}</p>
      <p className="mt-1 text-sm text-[#526075] dark:text-[#96A5BA]">{text}</p>
      <button
        type="button"
        onClick={action}
        className="mt-4 rounded-lg bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white dark:bg-[#7DA8FF] dark:text-[#0E1520]"
      >
        {label}
      </button>
    </div>
  );
}
