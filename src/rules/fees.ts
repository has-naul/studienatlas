// The one place that decides which fee applies to a student.
import type { Confidence, Fee, Intake, IsoDate, StartTerm } from '../data/schema';
import { comingTerm, type NextDeadline, type Situation, type StudentGroup } from './deadlines';

export interface FeeResult {
  /** Tuition and contribution: EUR per semester. Application fee: EUR once. Null = unknown, never free. */
  amount: number | null;
  confidence: Confidence;
  /** The start the fee is for. */
  term: StartTerm;
  /** A new fee is announced for this start, but not its amount. */
  newFeePending: boolean;
  record: Fee | null;
}

export function feeFor(fees: Fee[], group: StudentGroup, term: StartTerm): FeeResult {
  const [record = null] = fees
    .filter((fee) =>
      (fee.group === group || fee.group === 'all') &&
      (fee.valid_from === null || fee.valid_from <= term) &&
      (fee.valid_to === null || fee.valid_to >= term)
    )
    // The group's own fee wins over a fee for everyone, and a newer fee over an older one.
    .sort((a, b) =>
      Number(a.group === 'all') - Number(b.group === 'all') ||
      (b.valid_from ?? '').localeCompare(a.valid_from ?? '')
    );
  return {
    amount: record?.amount_eur ?? null,
    confidence: record?.confidence ?? 'not_confirmed',
    term,
    newFeePending: record !== null && record.amount_eur === null && record.valid_from !== null,
    record,
  };
}

/** The start a fee should be shown for: that of the deadline shown, or else the coming start. */
export function feeTerm(
  next: NextDeadline,
  offered: Intake[] | null,
  { intake }: Situation,
  today: IsoDate
): StartTerm {
  if (next.deadline?.term) return next.deadline.term;
  const intakes = intake !== 'all' ? [intake] : offered?.length ? offered : (['winter', 'summer'] as const);
  return intakes.map((value) => comingTerm(value, today)).sort()[0];
}
