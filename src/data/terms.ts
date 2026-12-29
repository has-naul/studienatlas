import type { Deadline, Intake, IsoDate, StartTerm } from './schema';

/** Which start term a closing date usually belongs to. */
export function usualStartTerm(intake: Intake, closing: IsoDate): StartTerm {
  const year = Number(closing.slice(0, 4));
  const month = Number(closing.slice(5, 7));
  // Winter studies start in autumn, so only a December date is for the next year.
  // Summer studies start in spring, so dates from May on are for the next year.
  const firstMonthForNextYear = intake === 'winter' ? 12 : 5;
  return `${month >= firstMonthForNextYear ? year + 1 : year}-${intake}`;
}

/**
 * The start term of a deadline on the closing date that the app shows, for example to pick the right fee.
 * A start term from the page wins over the usual rule. If the app shows a later year than the page
 * (an expected date), the page's start term moves by the same number of years.
 */
export function startTermOf(
  deadline: Pick<Deadline, 'intake' | 'closes_date' | 'start_term'>,
  closing: IsoDate,
): StartTerm {
  const { intake, closes_date, start_term } = deadline;
  if (!start_term || !closes_date) return start_term ?? usualStartTerm(intake, closing);
  const yearsLater = Number(closing.slice(0, 4)) - Number(closes_date.slice(0, 4));
  return `${Number(start_term.slice(0, 4)) + yearsLater}-${intake}`;
}
