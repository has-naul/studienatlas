import type { Program } from '../../types';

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
  if (amount == null) return '—';
  if (amount === 0) return 'Free (€0)';
  return Number.isInteger(amount) ? euroFmt.format(amount) : euroCentsFmt.format(amount);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return 'Rolling / Check';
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
  const ms = p.intakeMonths?.length ? p.intakeMonths : p.intakeMonth ? [p.intakeMonth] : [];
  const hasW = ms.some((m) => m === 9 || m === 10);
  const hasS = ms.some((m) => m === 3 || m === 4);
  if (hasW && hasS) return 'Winter & Summer';
  if (hasW) return 'Winter';
  if (hasS) return 'Summer';
  return 'Check site';
}

export function matchesIntake(p: Program, intake: 'all' | 'winter' | 'summer'): boolean {
  if (intake === 'all') return true;
  if (p.deadline_status === 'retired') return false;
  const ms = p.intakeMonths?.length ? p.intakeMonths : p.intakeMonth ? [p.intakeMonth] : [];
  if (intake === 'winter') return ms.some((m) => m === 9 || m === 10);
  if (intake === 'summer') return ms.some((m) => m === 3 || m === 4);
  return true;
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
