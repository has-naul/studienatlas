import { NotConfirmed } from '../../components/NotConfirmed';
import { ProgramName } from '../../components/ProgramName';
import { Bookmark, ExternalLink } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ResolvedDeadline } from '../../rules/deadlines';
import { feeFor } from '../../rules/fees';
import { feeWarning, NEEDS_CHECKING, statusOf, summarize, termText } from '../../rules/text';
import type { Program } from '../../types';
import { formatEuro, shortDegree } from '../../utils/programs';

interface DeadlineCalendarProps {
  programs: Program[];
  shortlist: Set<string>;
  onToggleShortlist: (id: string) => void;
  onSelectProgram: (program: Program) => void;
}

const monthYearFmt = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

export function DeadlineCalendar({
  programs,
  shortlist,
  onToggleShortlist,
  onSelectProgram,
}: DeadlineCalendarProps) {
  const [scope, setScope] = useState<'all' | 'shortlist'>('all');

  const { groups, undated } = useMemo(() => {
    const base = scope === 'shortlist' ? programs.filter((p) => shortlist.has(p.id)) : programs;
    const dated = base.flatMap((program) =>
      program.deadlines.map((deadline) => ({ program, deadline }))
    ).sort((a, b) => a.deadline.closesAt.getTime() - b.deadline.closesAt.getTime());
    const undated = base.filter((program) => program.deadlines.length === 0);

    const map = new Map<string, { program: Program; deadline: ResolvedDeadline }[]>();
    for (const entry of dated) {
      const key = entry.deadline.closesOn.slice(0, 7);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(entry);
    }
    return { groups: [...map.entries()], undated };
  }, [programs, shortlist, scope]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#526075] dark:text-[#96A5BA]">
          Check upcoming application cutoffs chronologically to plan which programs you can apply to in time.
        </p>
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

      {groups.length === 0 && undated.length === 0 ? (
        <div className="rounded-xl border border-[#E2E7F0] bg-white p-8 text-center text-sm text-[#526075] dark:border-[#263549] dark:bg-[#151F2E] dark:text-[#96A5BA]">
          No shortlisted programs yet. Shortlist programs from the Explorer to see their deadlines here.
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map(([monthKey, items]) => (
            <section key={monthKey}>
              <h2 className="font-editorial mb-2.5 text-xl font-semibold text-[#101828] dark:text-[#EEF2F7]">
                {monthYearFmt.format(new Date(`${monthKey}-01T00:00:00Z`))}
                <span className="ml-2 font-sans text-xs font-medium text-[#526075] dark:text-[#96A5BA]">
                  ({items.length} {items.length === 1 ? 'deadline' : 'deadlines'})
                </span>
              </h2>
              <ul className="divide-y divide-[#E2E7F0] rounded-xl border border-[#E2E7F0] bg-white dark:divide-[#263549] dark:border-[#263549] dark:bg-[#151F2E]">
                {items.map(({ program: p, deadline }) => {
                  const day = Number(deadline.closesOn.slice(-2));
                  const { term } = deadline;
                  const tuition = term && feeFor(p.record.tuition, p.group, term);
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
                          <p className="text-xs text-[#526075] dark:text-[#96A5BA]">
                            {p.university} · {p.city} · {term && `${termText(term)} start`}
                            {deadline.expected && ' · Expected date'} · {statusOf(deadline)} · Tuition{' '}
                            {tuition?.amount ? `${formatEuro(tuition.amount)}/sem` : formatEuro(tuition?.amount ?? null)}
                            {tuition && feeWarning(tuition) && ` (${feeWarning(tuition)})`}
                            {deadline.conflicts.some((c) => c.about === 'closing') && ' · Official pages disagree'}
                          </p>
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
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {undated.length > 0 && (
            <section>
              <h2 className="font-editorial mb-2.5 text-xl font-semibold text-[#101828] dark:text-[#EEF2F7]">
                Without a dated cutoff ({undated.length})
              </h2>
              <ul className="divide-y divide-[#E2E7F0] rounded-xl border border-[#E2E7F0] bg-white dark:divide-[#263549] dark:border-[#263549] dark:bg-[#151F2E]">
                {undated.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectProgram(p)}
                        className="font-semibold text-[#101828] hover:text-[#1E40AF] hover:underline dark:text-[#EEF2F7] dark:hover:text-[#7DA8FF]"
                      >
                        <ProgramName program={p} />
                      </button>
                      <p className="text-xs text-[#526075] dark:text-[#96A5BA]">
                        {p.university} · {[summarize(p.next, p.group).status, summarize(p.next, p.group).detail].filter(Boolean).join(' · ')} · Check the official page
                      </p>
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
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
