import { ExternalLink } from 'lucide-react';
import type { ResolvedDeadline } from '../../rules/deadlines';
import {
  closingText, confidenceText, conflictText, cutoffTexts, dateText, dayText, feeWarning, groupName, limitedToText, noteText, passedText,
  openingText, statusOf, summarize, termText,
} from '../../rules/text';
import type { Program } from '../../types';
import { formatEuro } from '../../utils/programs';
import { feeFor } from '../../rules/fees';

const statusColor: Record<Program['next']['label'], string> = {
  open_now: 'text-[#157347] dark:text-[#6EE7B7]',
  opens_later: 'text-[#1E40AF] dark:text-[#A9C4FF]',
  closing_only: 'text-[#526075] dark:text-[#C3CFDF]',
  closed: 'text-[#B42318] dark:text-[#FCA5A5]',
  no_date: 'text-[#9A4D09] dark:text-[#FDE047]',
};

/** The next deadline as shown in the table, cards and details. */
export function DeadlineText({ program }: { program: Program }) {
  const { next, group } = program;
  const { status, date, detail, start, conflict } = summarize(next, group);
  const small = 'block text-[11px] font-medium';
  const muted = `${small} text-[#526075] dark:text-[#C3CFDF]`;

  return (
    <>
      {next.label !== 'closed' && date && <span className="block">{date}</span>}
      <span className={`block text-[11.5px] font-semibold ${statusColor[next.label]}`}>{status}</span>
      {next.label === 'closed' && date && <span className={muted}>{date}</span>}
      {detail && next.label !== 'closed' && <span className={muted}>{detail}</span>}
      {start && <span className={muted}>{start}</span>}
      {detail && next.label === 'closed' && (
        <span className={`${small} text-[#9A4D09] dark:text-[#FDE047]`}>{detail}</span>
      )}
      {conflict && (
        <span
          className={`${small} text-[#9A4D09] dark:text-[#FDE047]`}
          title="Official pages disagree, earliest day shown. Open the details to see the other day."
        >
          Official pages disagree
        </span>
      )}
    </>
  );
}

function PageLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-semibold text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
    >
      {children} <ExternalLink className="h-3 w-3" />
    </a>
  );
}

function DeadlineEntry({ program, deadline }: { program: Program; deadline: ResolvedDeadline }) {
  const { record, term, label, conflicts } = deadline;
  const cutoff = cutoffTexts(deadline);
  const note = noteText(deadline);
  const who = limitedToText(record);
  const tuition = term && !who ? feeFor(program.record.tuition, program.group, term) : null;

  return (
    <li className="space-y-1 px-3.5 py-3">
      <p className="text-sm font-semibold text-[#101828] dark:text-[#EEF2F7]">
        {closingText(deadline)}
        <span className="font-medium text-[#526075] dark:text-[#96A5BA]">
          {' '}· {term ? `${termText(term)} start` : `${record.intake} start, year not clear`}
        </span>
      </p>
      {who && <p className="font-semibold text-[#9A4D09] dark:text-[#FCD34D]">{who}</p>}
      <p>
        <span className={`font-semibold ${statusColor[label]}`}>{statusOf(deadline)}</span>
        {deadline.opensOn && <> · {openingText(deadline)}</>}
        {deadline.closedTerm && ' · The date above is the next one'}
      </p>
      <p>
        Closes {cutoff.german}. {cutoff.local}.
      </p>
      {deadline.expected && (
        <p>
          Expected, not certain:{' '}
          {deadline.rolledOver
            ? 'this is the day of the last round, moved to the next one.'
            : 'the university gives the day and month, but not the year.'}
        </p>
      )}
      {tuition && (
        <p>
          Tuition for this start:{' '}
          {tuition.amount === null || tuition.amount === 0
            ? formatEuro(tuition.amount)
            : `${formatEuro(tuition.amount)} per semester`}
          {tuition.amount !== null && tuition.confidence === 'not_confirmed' && ' (not confirmed)'}
          {feeWarning(tuition) && `. ${feeWarning(tuition)}`}
        </p>
      )}
      {deadline.maybeOpenUntil && (
        <p className="font-semibold text-[#9A4D09] dark:text-[#FCD34D]">
          Ask the university now: another official page says {dateText(deadline.maybeOpenUntil)}.
        </p>
      )}
      {conflicts.map((conflict) => (
        <p key={conflict.about} className="text-[#9A4D09] dark:text-[#FCD34D]">
          {conflictText(conflict)}{' '}
          {conflict.others.map(({ day, url }) =>
            url ? <span key={day} className="mr-2"><PageLink href={url}>{dayText(day)}</PageLink></span>
              : <strong key={day} className="mr-2">{dayText(day)}</strong>
          )}
        </p>
      ))}
      {note && <p>{note}</p>}
      <p className="flex flex-wrap items-center gap-x-1.5">
        <span>
          {confidenceText[record.confidence]} · {dateText(program.record.last_checked)} ·
        </span>
        <PageLink href={record.source_url ?? program.url}>
          {record.source_url ? 'Source page' : 'Official page'}
        </PageLink>
      </p>
    </li>
  );
}

const heading = 'text-xs font-semibold text-[#526075] dark:text-[#96A5BA]';
const list =
  'mt-1 divide-y divide-[#E2E7F0] rounded-xl border border-[#E2E7F0] text-xs leading-relaxed text-[#334155] dark:divide-[#263549] dark:border-[#263549] dark:text-[#CBD5E1]';

/** Every deadline for the student's group, with its source, in the details. */
export function DeadlineSchedule({ program }: { program: Program }) {
  const { deadlines, extraDeadlines, next, record } = program;
  const group = groupName(program.group);
  const entries = (items: ResolvedDeadline[]) => (
    <ul className={list}>
      {items.map((deadline, i) => <DeadlineEntry key={i} {...{ program, deadline }} />)}
    </ul>
  );

  if (next.replaced) {
    return (
      <div>
        <h3 className={heading}>Deadlines</h3>
        <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
          The university has replaced this program. Do not apply before you have asked the university.
        </p>
      </div>
    );
  }

  return (
    <>
      <div>
        <h3 className={heading}>Deadlines for {group} applicants</h3>
        {deadlines.length > 0 ? (
          <>
            {entries(deadlines)}
            {program.passedDeadlines.map((d) => (
              <p key={d.closes_date} className="mt-1 text-[#101828] dark:text-[#EEF2F7]">
                {passedText(d)} <PageLink href={d.source_url ?? program.url}>Source page</PageLink>
              </p>
            ))}
          </>
        ) : (
          <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
            {next.closedOn
              ? `${summarize(next, program.group).status}. The last round closed on ${dateText(next.closedOn)}. The next date is not published. Ask the university.`
              : record.deadlines.length > 0
              ? `Needs checking: the university gives no general date for ${group} applicants. Ask the university.`
              : 'The university publishes no date. Ask the university.'}{' '}
            <PageLink href={program.url}>Official page</PageLink>
          </p>
        )}
      </div>
      {extraDeadlines.length > 0 && (
        <div>
          <h3 className={heading}>Extra dates that only some {group} applicants can use</h3>
          {entries(extraDeadlines)}
        </div>
      )}
    </>
  );
}
