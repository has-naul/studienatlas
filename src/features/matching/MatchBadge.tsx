import type { EligibilityResult } from '../../types';

/** Row background in the table. */
export function matchRowTint(result: EligibilityResult | null): string {
  return result?.status === 'ineligible'
    ? 'opacity-60 hover:opacity-100'
    : result?.status === 'eligible'
      ? 'bg-[#F4FBF7]/60 dark:bg-[#0D261F]/55'
      : '';
}

export function TableMatchBadge({ result }: { result: EligibilityResult }) {
  return (
    <span
      title={result.reasons.join(' · ')}
      className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
        result.status === 'eligible'
          ? 'bg-[#E9F7EF] text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]'
          : result.status === 'check'
            ? 'bg-[#FEF3E2] text-[#9A4D09] dark:border dark:border-[#785515] dark:bg-[#3A280B] dark:text-[#FDE047]'
            : 'bg-[#FDECEC] text-[#B42318] dark:border dark:border-[#6E2626] dark:bg-[#3A1919] dark:text-[#FCA5A5]'
      }`}
    >
      {result.status === 'eligible'
        ? 'Matches profile'
        : result.status === 'check'
          ? 'Check'
          : 'Mismatch'}
    </span>
  );
}

export function CardMatchBadge({ result }: { result: EligibilityResult }) {
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
        result.status === 'eligible'
          ? 'bg-[#E9F7EF] text-[#157347] dark:bg-[#12352A] dark:text-[#6EE7B7]'
          : result.status === 'check'
            ? 'bg-[#FEF3E2] text-[#9A4D09] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
            : 'bg-[#FDECEC] text-[#B42318] dark:bg-[#3A1919] dark:text-[#FCA5A5]'
      }`}
    >
      {result.status === 'eligible' ? 'Matches profile' : result.status === 'check' ? 'Check' : 'Mismatch'}
    </span>
  );
}

/** Explanation in the details. */
export function MatchNotice({ result }: { result: EligibilityResult }) {
  return (
    <div
      className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
        result.status === 'eligible'
          ? 'border-[#B6E3C8] bg-[#E9F7EF] text-[#157347] dark:border-[#1E5643] dark:bg-[#12352A] dark:text-[#6EE7B7]'
          : result.status === 'check'
            ? 'border-[#F7D7A8] bg-[#FEF3E2] text-[#9A4D09] dark:border-[#5D431E] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
            : 'border-[#F5C2C2] bg-[#FDECEC] text-[#B42318] dark:border-[#5C2525] dark:bg-[#3A1919] dark:text-[#FCA5A5]'
      }`}
    >
      <p className="font-semibold">
        Profile check:{' '}
        {result.status === 'eligible'
          ? 'Matches the criteria entered'
          : result.status === 'check'
            ? 'Needs verification against your profile'
            : 'Does not match one or more profile criteria'}
      </p>
      <ul className="mt-1 list-disc pl-4 space-y-0.5">
        {result.reasons.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    </div>
  );
}
