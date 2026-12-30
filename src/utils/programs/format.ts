import { NOT_STATED, UNKNOWN } from '../../rules/text';
import type { CheckedField, Program } from '../../types';

const euroFmt = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const euroCentsFmt = new Intl.NumberFormat('en-IE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatEuro(amount: number | null | undefined): string {
  if (amount == null) return UNKNOWN;
  if (amount === 0) return 'Free (€0)';
  return Number.isInteger(amount) ? euroFmt.format(amount) : euroCentsFmt.format(amount);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return UNKNOWN;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return dateFmt.format(d);
}

export function shortDegree(deg: string): string {
  const map: Record<string, string> = {
    'Master of Science': 'M.Sc.',
    'Master of Engineering': 'M.Eng.',
    'Master of Arts': 'M.A.',
    'Master of Business Administration': 'MBA',
    'Master of Laws': 'LL.M.',
  };
  return map[deg] || deg || 'M.Sc.';
}

export function intakeSeason(p: Program): string {
  if (p.deadline_status === 'retired') return 'Program replaced';
  const ms = p.intakeMonths;
  const hasW = ms.some((m) => m === 9 || m === 10);
  const hasS = ms.some((m) => m === 3 || m === 4);
  if (hasW && hasS) return 'Winter & Summer';
  if (hasW) return 'Winter';
  if (hasS) return 'Summer';
  return UNKNOWN;
}

export function matchesIntake(p: Program, intake: 'all' | 'winter' | 'summer'): boolean {
  if (intake === 'all') return true;
  if (p.deadline_status === 'retired') return false;
  const ms = p.intakeMonths;
  if (intake === 'winter') return ms.some((m) => m === 9 || m === 10);
  if (intake === 'summer') return ms.some((m) => m === 3 || m === 4);
  return true;
}

/** The world ranks, QS first. */
export function ranksText({ qs_rank, the_rank, record: { ranks } }: Program): string {
  const missing = ranks ? 'Not ranked' : UNKNOWN;
  return !qs_rank && !the_rank ? missing : `${qs_rank || missing} / ${the_rank || missing}`;
}

/** The minimum GPA, or how the university judges grades. */
export function gpaText(p: Program): string {
  if (p.min_gpa == null) {
    return !p.gpa_type || p.gpa_type === 'Check site' ? NOT_STATED : p.gpa_type;
  }
  const limit = p.min_gpa.toFixed(1);
  if (p.gpa_flexibility === 'tiered' && p.min_gpa_direct != null) return `≤ ${p.min_gpa_direct.toFixed(1)}–${limit}`;
  return p.gpa_flexibility === 'alternative_route' ? `≤ ${limit} (or alt. route)` : `≤ ${limit}`;
}

/** The value, the word for a missing value, or the value with the words "not confirmed". */
export function known(p: Program, field: CheckedField, value: string | number | null, missing = UNKNOWN): string {
  if (value === null || value === '') return missing;
  return p.unconfirmed.has(field) ? `${value} (not confirmed)` : String(value);
}

/** The minimum grade with its trust. */
export const gradeText = (p: Program) => (gpaText(p) === NOT_STATED ? NOT_STATED : known(p, 'gpa', gpaText(p)));

/** The degree and credits by subject that are asked for, with their trust. */
export function creditsText({ record: { subject_credits: credits } }: Program): string {
  if (!credits.value) return UNKNOWN;
  return credits.confidence === 'not_confirmed' ? `${credits.value} (not confirmed)` : credits.value;
}

export function parseRankNumber(rank: string | null | undefined): number | null {
  if (!rank) return null;
  const m = String(rank).match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('ß', 'ss')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}
