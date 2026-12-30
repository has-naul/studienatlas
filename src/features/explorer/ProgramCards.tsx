import { NotConfirmed } from '../../components/NotConfirmed';
import { ProgramName } from '../../components/ProgramName';
import { NEEDS_CHECKING, NOT_STATED, UNKNOWN } from '../../rules/text';
import { Bookmark, ExternalLink } from 'lucide-react';
import { DeadlineText } from '../deadlines/DeadlineText';
import { CardTuition } from '../fees/Tuition';
import { CardMatchBadge } from '../matching/MatchBadge';
import type { Program, StudentProfile } from '../../types';
import {
  evaluateEligibility,
  formatEuro,
  hasActiveProfile,
  intakeSeason,
  ranksText,
  shortDegree,
} from '../../utils/programs';

interface ProgramCardsProps {
  programs: Program[];
  shortlist: Set<string>;
  onToggleShortlist: (id: string) => void;
  onSelectProgram: (program: Program) => void;
  onOpenRequirements: (program: Program) => void;
  profile: StudentProfile;
  selectedForCompare: Set<string>;
  /** Only in the shortlist. */
  onToggleCompare?: (id: string) => void;
}

export function ProgramCards({
  programs,
  shortlist,
  onToggleShortlist,
  onSelectProgram,
  onOpenRequirements,
  profile,
  selectedForCompare,
  onToggleCompare,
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
              {onToggleCompare && (
                <label className="mb-2 flex w-fit items-center gap-2 py-1 text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                  <input
                    type="checkbox"
                    checked={selectedForCompare.has(p.id)}
                    onChange={() => onToggleCompare(p.id)}
                    aria-label={`Select ${p.name} for comparison`}
                    className="h-4 w-4 cursor-pointer rounded accent-[#5B4CE6] dark:accent-[#FACC15]"
                  />
                  Compare
                </label>
              )}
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
                {elig && <CardMatchBadge result={elig} />}
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11.5px] font-semibold">
                <span className="rounded-md bg-[#EEF3FF] px-2 py-0.5 text-[#1E40AF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]">
                  {p.application_route ?? `Route: ${NEEDS_CHECKING}`}
                  <NotConfirmed program={p} field="route" inline />
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 ${
                    p.unconfirmed.has('restricted') || p.restricted == null
                      ? 'bg-[#F1F4F9] text-[#526075] dark:bg-[#1E2B3E] dark:text-[#96A5BA]'
                      : p.restricted === 'NC'
                      ? 'bg-[#FEF3E2] text-[#9A4D09] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
                      : 'bg-[#E9F7EF] text-[#157347] dark:bg-[#12352A] dark:text-[#6EE7B7]'
                  }`}
                >
                  {p.restricted ?? `NC: ${NOT_STATED.toLowerCase()}`}
                  <NotConfirmed program={p} field="restricted" inline />
                </span>
                <span className="rounded-md bg-[#F1F4F9] px-2 py-0.5 text-[#526075] dark:bg-[#1E2B3E] dark:text-[#96A5BA]">
                  VPD: {p.vpd_required ?? p.vpd_missing}
                  <NotConfirmed program={p} field="vpd" inline />
                </span>
                <span className="rounded-md bg-[#F1F4F9] px-2 py-0.5 text-[#526075] dark:bg-[#1E2B3E] dark:text-[#96A5BA]">
                  {shortDegree(p.degree)} · {p.ects ? `${p.ects} ECTS` : `ECTS: ${UNKNOWN}`}
                  <NotConfirmed program={p} field="ects" inline />
                </span>
              </div>

              <dl className="mt-3.5 grid grid-cols-3 gap-2.5 border-y border-[#E2E7F0] py-3 text-xs tabular-nums dark:border-[#263549]">
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">Deadline</dt>
                  <dd className="mt-0.5 font-semibold"><DeadlineText program={p} /></dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">Intake</dt>
                  <dd className="mt-0.5 font-semibold">{intakeSeason(p)}</dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">Tuition / Fees</dt>
                  <dd className="mt-0.5 font-semibold">
                    <CardTuition program={p} />
                  </dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">IELTS / GRE</dt>
                  <dd className="mt-0.5 font-semibold">
                    {p.ielts != null ? p.ielts.toFixed(1) : UNKNOWN}
                    <NotConfirmed program={p} field="ielts" inline /> /{' '}
                    {p.gre === 'Not required' ? 'No GRE' : p.gre ?? `GRE ${NOT_STATED.toLowerCase()}`}
                    <NotConfirmed program={p} field="gre" inline />
                  </dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">App fee</dt>
                  <dd className="mt-0.5 font-semibold">{formatEuro(p.fee)}<NotConfirmed program={p} field="fee" /></dd>
                </div>
                <div>
                  <dt className="text-[#526075] dark:text-[#96A5BA]">QS / THE</dt>
                  <dd className="mt-0.5 font-semibold">
                    {ranksText(p)}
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
                  {p.min_gpa != null && !p.unconfirmed.has('gpa') ? `GPA ≤ ${p.min_gpa.toFixed(1)}` : 'Reqs'}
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
