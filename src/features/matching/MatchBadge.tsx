import type { EligibilityResult, Requirement } from '../../types';
import { openQuestions } from '../../utils/programs';

const stateText: Record<Requirement['state'], string> = {
  met: 'Met', check: 'Check', unknown: 'Unknown', not_met: 'Not met',
};

const isClosed = ({ requirements }: EligibilityResult) =>
  requirements.some((r) => r.label === 'Deadline' && r.state === 'not_met');

function badgeText(result: EligibilityResult): string {
  if (result.status === 'eligible') return 'Matches profile';
  if (result.status === 'check') return 'Check';
  return isClosed(result) ? 'Closed' : 'Mismatch';
}

/** The requirements behind the badge, in a few words. The details list all of them. */
function MatchReason({ result }: { result: EligibilityResult }) {
  const named = (state: Requirement['state']) => {
    const labels = result.requirements
      .filter((r) => r.state === state && !(state === 'not_met' && r.label === 'Deadline'))
      .map((r) => r.label);
    return labels.length > 0 && `${stateText[state]}: ${labels.join(', ')}`;
  };
  const lines = result.status === 'ineligible' ? [named('not_met')] : [named('check'), named('unknown')];
  const unconfirmed = result.requirements.filter((r) => r.unconfirmed && r.state === 'met').map((r) => r.label);
  if (result.status === 'eligible' && unconfirmed.length > 0) lines.push(`Not confirmed: ${unconfirmed.join(', ')}`);
  return lines.filter(Boolean).map((line) => (
    <span
      key={String(line)}
      className="mt-1 block whitespace-normal text-[11px] font-medium leading-snug text-[#526075] dark:text-[#C3CFDF]"
    >
      {line}
    </span>
  ));
}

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
    <div className="w-32">
      <span
        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
          result.status === 'eligible'
            ? 'bg-[#E9F7EF] text-[#157347] dark:border dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]'
            : result.status === 'check'
              ? 'bg-[#FEF3E2] text-[#9A4D09] dark:border dark:border-[#785515] dark:bg-[#3A280B] dark:text-[#FDE047]'
              : 'bg-[#FDECEC] text-[#B42318] dark:border dark:border-[#6E2626] dark:bg-[#3A1919] dark:text-[#FCA5A5]'
        }`}
      >
        {badgeText(result)}
      </span>
      <MatchReason result={result} />
    </div>
  );
}

export function CardMatchBadge({ result }: { result: EligibilityResult }) {
  return (
    <div className="w-28 shrink-0 text-right">
      <span
        className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${
          result.status === 'eligible'
            ? 'bg-[#E9F7EF] text-[#157347] dark:bg-[#12352A] dark:text-[#6EE7B7]'
            : result.status === 'check'
              ? 'bg-[#FEF3E2] text-[#9A4D09] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
              : 'bg-[#FDECEC] text-[#B42318] dark:bg-[#3A1919] dark:text-[#FCA5A5]'
        }`}
      >
        {badgeText(result)}
      </span>
      <MatchReason result={result} />
    </div>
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
          ? 'You meet every requirement listed here'
          : result.status === 'check'
            ? `${openQuestions(result).length} of ${result.requirements.length} points are open`
            : isClosed(result)
              ? 'Closed for applications'
              : 'Does not match one or more profile criteria'}
      </p>
      <ul className="mt-1 list-disc pl-4 space-y-0.5">
        {result.requirements.map(({ label, state, yours, program, note }) => (
          <li key={label}>
            <strong>{label}: {stateText[state].toLowerCase()}.</strong> Yours: {yours}. Program: {program}.
            {note && <span className="block">{note}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
