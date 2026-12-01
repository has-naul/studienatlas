import { ProgramName } from './ProgramName';
import { Bookmark, ExternalLink } from 'lucide-react';
import type { Program, StudentProfile } from '../types';
import {
  evaluateEligibility,
  formatProgramDeadline,
  formatEuro,
  hasActiveProfile,
  intakeSeason,
  shortDegree,
} from '../utils/programs';

interface ProgramCardsProps {
  programs: Program[];
  deadlineNeedsConfirmation?: boolean;
  shortlist: Set<string>;
  onToggleShortlist: (id: string) => void;
  onSelectProgram: (program: Program) => void;
  onOpenRequirements: (program: Program) => void;
  profile: StudentProfile;
}

export function ProgramCards({
  programs,
  deadlineNeedsConfirmation = false,
  shortlist,
  onToggleShortlist,
  onSelectProgram,
  onOpenRequirements,
  profile,
}: ProgramCardsProps) {
  const showEligibility = hasActiveProfile(profile);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {programs.map((p) => {
        const isSaved = shortlist.has(p.id);
        const elig = showEligibility ? evaluateEligibility(p, profile) : null;
        return (
          <article
            key={p.id}
            className="flex flex-col justify-between rounded-xl border border-[#E2E7F0] bg-white p-4 shadow-xs dark:border-[#263549] dark:bg-[#151F2E]"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectProgram(p)}
                    className="text-left text-base font-semibold text-[#101828] hover:text-[#1E40AF] hover:underline dark:text-[#EEF2F7] dark:hover:text-[#7DA8FF]"
                  >
                    <ProgramName program={p} />
                  </button>
                  <p className="mt-0.5 text-sm font-medium text-[#526075] dark:text-[#96A5BA]">
                    {p.university} · {p.city}
                  </p>
                </div>
                {elig && (
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      elig.status === 'eligible'
                        ? 'bg-[#E9F7EF] text-[#157347] dark:bg-[#12352A] dark:text-[#6EE7B7]'
                        : elig.status === 'check'
                          ? 'bg-[#FEF3E2] text-[#9A4D09] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
                          : 'bg-[#FDECEC] text-[#B42318] dark:bg-[#3A1919] dark:text-[#FCA5A5]'
                    }`}
                  >
                    {elig.status === 'eligible' ? 'Matches profile' : elig.status === 'check' ? 'Check' : 'Mismatch'}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                <span className="rounded-md bg-[#EEF3FF] px-2 py-0.5 text-[#1E40AF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]">
                  {p.application_route}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 ${
                    p.restricted === 'NC'
                      ? 'bg-[#FEF3E2] text-[#9A4D09] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
                      : 'bg-[#E9F7EF] text-[#157347] dark:bg-[#12352A] dark:text-[#6EE7B7]'
                  }`}
                >
                  {p.restricted}
                </span>
                <span className="rounded-md bg-[#F1F4F9] px-2 py-0.5 text-[#526075] dark:bg-[#1E2B3E] dark:text-[#96A5BA]">
                  VPD: {p.vpd_required}
                </span>
                <span className="rounded-md bg-[#F1F4F9] px-2 py-0.5 text-[#526075] dark:bg-[#1E2B3E] dark:text-[#96A5BA]">
                  {shortDegree(p.degree)} · {p.ects ?? '—'} ECTS
                </span>
              </div>

              <dl className="mt-3.5 grid grid-cols-3 gap-2.5 border-y border-[#E2E7F0] py-3 text-xs tabular-nums dark:border-[#263549]">
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">Deadline</dt>
                  <dd className="mt-0.5 font-semibold">{deadlineNeedsConfirmation ? 'Check intake deadline' : formatProgramDeadline(p)}</dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">Intake</dt>
                  <dd className="mt-0.5 font-semibold">{intakeSeason(p)}</dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">Tuition / Fees</dt>
                  <dd className="mt-0.5 font-semibold">
                    {p.tuition_semester == null
                      ? 'Check fees'
                      : p.tuition_semester === 0
                        ? 'Free (€0)'
                        : `${formatEuro(p.tuition_semester)}/sem`}
                    {p.tuition_label && (
                      <span className="block text-[10.5px] font-medium text-[#9A4D09] dark:text-[#FDE047]">
                        {p.tuition_label}
                      </span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">IELTS / GRE</dt>
                  <dd className="mt-0.5 font-semibold">
                    {p.ielts != null ? p.ielts.toFixed(1) : '—'} / {p.gre === 'Not required' ? 'No GRE' : p.gre}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">App fee</dt>
                  <dd className="mt-0.5 font-semibold">{formatEuro(p.fee)}</dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">QS / THE</dt>
                  <dd className="mt-0.5 font-semibold">
                    {p.qs_rank || '—'} / {p.the_rank || '—'}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onToggleShortlist(p.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                  isSaved
                    ? 'border-[#1E40AF] bg-[#EEF3FF] text-[#1E40AF] dark:border-[#7DA8FF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                    : 'border-[#D8DFE9] bg-white text-[#334155] hover:border-[#1E40AF] dark:border-[#2A3950] dark:bg-[#0E1520] dark:text-[#CBD5E1]'
                }`}
              >
                <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                {isSaved ? 'Saved' : 'Shortlist'}
              </button>

              <div className="flex items-center gap-3 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => onOpenRequirements(p)}
                  className="text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
                >
                  {p.min_gpa != null ? `GPA ≤ ${p.min_gpa.toFixed(1)}` : 'Reqs'}
                </button>
                <a
                  href={p.portal_url || p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
                >
                  Portal <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
                >
                  Webpage <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
