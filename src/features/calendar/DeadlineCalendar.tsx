import { NotConfirmed } from '../../components/NotConfirmed';
import { ProgramName } from '../../components/ProgramName';
import { Bookmark, CalendarPlus, ExternalLink } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_CLOSING_TIME } from '../../data/schema';
import type { Situation } from '../../rules/deadlines';
import { feeFor } from '../../rules/fees';
import { germanMoment } from '../../rules/germanTime';
import {
  closingText, dateText, feeWarning, groupName, limitedToText, NEEDS_CHECKING, statusOf, summarize,
} from '../../rules/text';
import type { Program } from '../../types';
import { formatEuro, shortDegree } from '../../utils/programs';
import { calendarEntries } from './calendarEntries';
import { addToCalendarLabel, conflictLine, downloadDeadline, isDisputed, startText } from './deadlineEvent';

interface DeadlineCalendarProps {
  programs: Program[];
  situation: Situation;
  now: Date;
  shortlist: Set<string>;
  onToggleShortlist: (id: string) => void;
  onSelectProgram: (program: Program) => void;
}

const monthYearFmt = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const heading = 'font-editorial mb-2.5 text-xl font-semibold text-[#101828] dark:text-[#EEF2F7]';
const list =
  'divide-y divide-[#E2E7F0] rounded-xl border border-[#E2E7F0] bg-white dark:divide-[#263549] dark:border-[#263549] dark:bg-[#151F2E]';
const muted = 'text-xs text-[#526075] dark:text-[#96A5BA]';
const warning = 'text-xs font-semibold text-[#9A4D09] dark:text-[#FCD34D]';

/** A row without a date to plan for: a closed round, or a program without a date. */
function PlainRow({ program: p, onSelect, children }: { program: Program; onSelect: () => void; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <div>
        <button
          type="button"
          onClick={onSelect}
          className="text-left font-semibold text-[#101828] hover:text-[#1E40AF] hover:underline dark:text-[#EEF2F7] dark:hover:text-[#7DA8FF]"
        >
          <ProgramName program={p} />
        </button>
        {children}
      </div>
      <a
        href={p.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
      >
        Webpage <ExternalLink className="h-3 w-3" />
      </a>
    </li>
  );
}

export function DeadlineCalendar({
  programs,
  situation: { group, intake },
  now,
  shortlist,
  onToggleShortlist,
  onSelectProgram,
}: DeadlineCalendarProps) {
  const [scope, setScope] = useState<'all' | 'shortlist'>('all');

  const { months, closed, undated } = useMemo(
    () => calendarEntries(
      scope === 'shortlist' ? programs.filter((p) => shortlist.has(p.id)) : programs, intake, now
    ),
    [programs, shortlist, scope, intake, now]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-3xl space-y-1 text-sm text-[#526075] dark:text-[#96A5BA]">
          <p>
            Every deadline for {groupName(group)} applicants, starting from today in Germany
            ({dateText(germanMoment(now).date)}).
          </p>
          {intake !== 'all' && (
            <p className="font-semibold text-[#101828] dark:text-[#EEF2F7]">
              Only {intake} starts are shown, because you chose this intake in the Explorer or in your profile.
              Change it there to see every intake.
            </p>
          )}
        </div>
        <div className="inline-flex rounded-lg border border-[#E2E7F0] bg-white p-1 text-xs font-semibold dark:border-[#263549] dark:bg-[#151F2E]">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`rounded-md px-3 py-1.5 ${
              scope === 'all'
                ? 'bg-[#1E40AF] text-white dark:bg-[#7DA8FF] dark:text-[#0E1520]'
                : 'text-[#526075] dark:text-[#96A5BA]'
            }`}
          >
            All programs ({programs.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('shortlist')}
            className={`rounded-md px-3 py-1.5 ${
              scope === 'shortlist'
                ? 'bg-[#1E40AF] text-white dark:bg-[#7DA8FF] dark:text-[#0E1520]'
                : 'text-[#526075] dark:text-[#96A5BA]'
            }`}
          >
            Shortlisted only ({shortlist.size})
          </button>
        </div>
      </div>

      {months.length === 0 && closed.length === 0 && undated.length === 0 ? (
        <div className="rounded-xl border border-[#E2E7F0] bg-white p-8 text-center text-sm text-[#526075] dark:border-[#263549] dark:bg-[#151F2E] dark:text-[#96A5BA]">
          {programs.some((p) => shortlist.has(p.id))
            ? `None of your shortlisted programs has a ${intake} start.`
            : 'No shortlisted programs yet. Shortlist programs from the Explorer to see their deadlines here.'}
        </div>
      ) : (
        <div className="space-y-6">
          {months.map(([monthKey, items]) => (
            <section key={monthKey}>
              <h2 className={heading}>
                {monthYearFmt.format(new Date(`${monthKey}-01T00:00:00Z`))}
                <span className="ml-2 font-sans text-xs font-medium text-[#526075] dark:text-[#96A5BA]">
                  ({items.length} {items.length === 1 ? 'deadline' : 'deadlines'})
                </span>
              </h2>
              <ul className={list}>
                {items.map(({ program: p, deadline }) => {
                  const day = Number(deadline.closesOn.slice(-2));
                  const { term } = deadline;
                  const who = limitedToText(deadline.record);
                  // The usual fee may not apply to a route for some applicants only.
                  const tuition = term && !who && feeFor(p.record.tuition, p.group, term);
                  const isSaved = shortlist.has(p.id);
                  return (
                    <li
                      key={`${p.id}-${p.record.deadlines.indexOf(deadline.record)}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div className="flex min-w-[260px] flex-1 items-center gap-3.5">
                        <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-[#EEF3FF] font-bold text-[#1E40AF] tabular-nums dark:bg-[#1C2C46] dark:text-[#7DA8FF]">
                          <span className="text-base leading-none">{day}</span>
                          <span className="mt-0.5 text-[10px] font-medium">{deadline.daysLeft}d</span>
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectProgram(p)}
                            className="text-left font-semibold text-[#101828] hover:text-[#1E40AF] hover:underline dark:text-[#EEF2F7] dark:hover:text-[#7DA8FF]"
                          >
                            <ProgramName program={p} /> ({shortDegree(p.degree)})
                          </button>
                          <p className={muted}>
                            {p.university} · {p.city} · {startText(deadline)}
                            {deadline.expected && ' · Expected date'}
                            {deadline.record.confidence === 'not_confirmed' && ' · Date not confirmed'} · {statusOf(deadline)}
                            {deadline.closesTime !== DEFAULT_CLOSING_TIME && ` · Closes at ${deadline.closesTime} in Germany`}
                            {tuition && ` · Tuition ${
                              tuition.amount ? `${formatEuro(tuition.amount)}/sem` : formatEuro(tuition.amount)
                            }`}
                            {tuition && feeWarning(tuition) && ` (${feeWarning(tuition)})`}
                          </p>
                          {who && <p className={warning}>{who}</p>}
                          {isDisputed(deadline) && deadline.conflicts.map((conflict) => (
                            <p key={conflict.about} className={warning}>{conflictLine(conflict)}</p>
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="rounded-md bg-[#EEF3FF] px-2 py-0.5 font-semibold text-[#1E40AF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]">
                          {p.application_route ?? `Route: ${NEEDS_CHECKING}`}
                          <NotConfirmed program={p} field="route" inline />
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 font-semibold ${
                            p.unconfirmed.has('restricted') || p.restricted == null
                              ? 'bg-[#F1F4F9] text-[#526075] dark:bg-[#1E2B3E] dark:text-[#96A5BA]'
                              : p.restricted === 'NC'
                              ? 'bg-[#FEF3E2] text-[#9A4D09] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
                              : 'bg-[#E9F7EF] text-[#157347] dark:bg-[#12352A] dark:text-[#6EE7B7]'
                          }`}
                        >
                          {p.restricted ?? 'NC: Unknown'}
                          <NotConfirmed program={p} field="restricted" inline />
                        </span>
                        <a
                          href={p.portal_url || p.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
                        >
                          {p.portal_name} <ExternalLink className="h-3 w-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => onToggleShortlist(p.id)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-semibold ${
                            isSaved
                              ? 'border-[#1E40AF] bg-[#EEF3FF] text-[#1E40AF] dark:border-[#7DA8FF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                              : 'border-[#D8DFE9] text-[#526075] hover:border-[#1E40AF] dark:border-[#2A3950] dark:text-[#96A5BA]'
                          }`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          {isSaved ? 'Saved' : 'Shortlist'}
                        </button>
                        <button
                          type="button"
                          aria-label={addToCalendarLabel(p, deadline)}
                          onClick={() => downloadDeadline(p, deadline)}
                          className="no-print inline-flex items-center gap-1 rounded-md border border-[#D8DFE9] px-2 py-1 font-semibold text-[#526075] hover:border-[#1E40AF] dark:border-[#2A3950] dark:text-[#96A5BA]"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" /> Add to my calendar
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {closed.length > 0 && (
            <section>
              <h2 className={heading}>Closed rounds ({closed.length})</h2>
              <p className={`mb-2.5 ${muted}`}>
                These rounds are over for the coming start. Some programs have another round in the months above.
              </p>
              <ul className={list}>
                {closed.map(({ program: p, deadline }) => (
                  <PlainRow
                    key={`${p.id}-${p.record.deadlines.indexOf(deadline.record)}`}
                    program={p}
                    onSelect={() => onSelectProgram(p)}
                  >
                    <p className={muted}>
                      {p.university} · {statusOf(deadline)} · Next: {closingText(deadline).replace(/^E/, 'e')} for the{' '}
                      {startText(deadline)}
                    </p>
                    {limitedToText(deadline.record) && <p className={warning}>{limitedToText(deadline.record)}</p>}
                    {deadline.maybeOpenUntil ? (
                      <p className={warning}>
                        Ask the university now: another official page says {dateText(deadline.maybeOpenUntil)}.
                      </p>
                    ) : isDisputed(deadline) && <p className={warning}>Official pages disagree</p>}
                  </PlainRow>
                ))}
              </ul>
            </section>
          )}

          {undated.length > 0 && (
            <section>
              <h2 className={heading}>Without a dated cutoff ({undated.length})</h2>
              <ul className={list}>
                {undated.map(({ program: p, next, intake: missing }) => {
                  const { status, detail } = summarize(next, group);
                  return (
                    <PlainRow key={`${p.id}-${missing}`} program={p} onSelect={() => onSelectProgram(p)}>
                      <p className={muted}>
                        {[p.university, missing && `${missing} start`, status, detail, 'Check the official page']
                          .filter(Boolean).join(' · ')}
                      </p>
                    </PlainRow>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
