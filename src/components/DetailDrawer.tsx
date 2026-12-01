import { ProgramName } from './ProgramName';
import { Bookmark, ExternalLink, Mail, Pencil, X } from 'lucide-react';
import { useEffect } from 'react';
import type { Program, StudentProfile } from '../types';
import {
  evaluateEligibility,
  formatProgramDeadline,
  formatEuro,
  hasActiveProfile,
  intakeSeason,
  shortDegree,
} from '../utils/programs';

interface DetailDrawerProps {
  program: Program | null;
  onClose: () => void;
  isSaved: boolean;
  onToggleShortlist: (id: string) => void;
  note: string;
  onNoteChange: (id: string, text: string) => void;
  onEdit: (program: Program) => void;
  profile: StudentProfile;
}

export function DetailDrawer({
  program,
  onClose,
  isSaved,
  onToggleShortlist,
  note,
  onNoteChange,
  onEdit,
  profile,
}: DetailDrawerProps) {
  useEffect(() => {
    if (!program) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [program, onClose]);

  if (!program) return null;

  const elig = hasActiveProfile(profile) ? evaluateEligibility(program, profile) : null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto border-l border-[#E2E7F0] bg-white p-6 shadow-2xl dark:border-[#263549] dark:bg-[#151F2E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E7F0] pb-4 dark:border-[#263549]">
          <div>
            <p className="text-sm font-semibold text-[#1E40AF] dark:text-[#7DA8FF]">
              {program.university} · {program.city}
            </p>
            <h2
              id="drawer-title"
              className="font-editorial mt-1 text-2xl font-semibold leading-tight text-[#101828] dark:text-[#EEF2F7]"
            >
              <ProgramName program={program} />
            </h2>
            <p className="mt-1 text-xs text-[#526075] dark:text-[#96A5BA]">
              {shortDegree(program.degree)} · {intakeSeason(program)} ·{' '}
              {program.duration ? `${program.duration} semesters` : 'Check duration'} ·{' '}
              {program.ects ? `${program.ects} ECTS` : 'Check ECTS'} · QS{' '}
              {program.qs_rank || '—'} / THE {program.the_rank || '—'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close program details"
            className="rounded-lg border border-[#E2E7F0] p-1.5 text-[#526075] hover:bg-[#F1F4F9] dark:border-[#263549] dark:text-[#96A5BA] dark:hover:bg-[#1E2B3E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleShortlist(program.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              isSaved
                ? 'border border-[#1E40AF] bg-[#EEF3FF] text-[#1E40AF] dark:border-[#7DA8FF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                : 'bg-[#1E40AF] text-white hover:bg-[#1D3A9A] dark:bg-[#7DA8FF] dark:text-[#0E1520]'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-current' : ''}`} />
            {isSaved ? 'Saved to shortlist' : 'Add to shortlist'}
          </button>

          <a
            href={program.portal_url || program.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:bg-[#0E1520] dark:text-[#EEF2F7]"
          >
            Open {program.portal_name}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <a
            href={program.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#1E40AF] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:bg-[#0E1520] dark:text-[#7DA8FF]"
          >
            Official webpage
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          {program.daad_url && (
            <a
              href={program.daad_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] bg-white px-3 py-2 text-xs font-semibold text-[#526075] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:bg-[#0E1520] dark:text-[#96A5BA]"
            >
              DAAD listing
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          <button
            type="button"
            onClick={() => onEdit(program)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] px-3 py-2 text-xs font-semibold text-[#526075] hover:bg-[#F1F4F9] dark:border-[#2A3950] dark:text-[#C3CFDF] dark:hover:bg-[#1E2B3E]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Suggest correction
          </button>
        </div>

        {elig && elig.status !== 'neutral' && (
          <div
            className={`mt-4 rounded-xl border px-4 py-3 text-xs ${
              elig.status === 'eligible'
                ? 'border-[#B6E3C8] bg-[#E9F7EF] text-[#157347] dark:border-[#1E5643] dark:bg-[#12352A] dark:text-[#6EE7B7]'
                : elig.status === 'check'
                  ? 'border-[#F7D7A8] bg-[#FEF3E2] text-[#9A4D09] dark:border-[#5D431E] dark:bg-[#3B2B14] dark:text-[#FCD34D]'
                  : 'border-[#F5C2C2] bg-[#FDECEC] text-[#B42318] dark:border-[#5C2525] dark:bg-[#3A1919] dark:text-[#FCA5A5]'
            }`}
          >
            <p className="font-semibold">
              Profile check:{' '}
              {elig.status === 'eligible'
                ? 'Matches the criteria entered'
                : elig.status === 'check'
                  ? 'Needs verification against your profile'
                  : 'Does not match one or more profile criteria'}
            </p>
            <ul className="mt-1 list-disc pl-4 space-y-0.5">
              {elig.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}

        <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#E2E7F0] bg-[#F8F9FC] p-4 text-xs tabular-nums dark:border-[#263549] dark:bg-[#0E1520] sm:grid-cols-4">
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Deadline</dt>
            <dd className="mt-0.5 font-semibold">{formatProgramDeadline(program)}</dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Annual tuition / fees</dt>
            <dd className="mt-0.5 font-semibold">
              {formatEuro(program.tuition)}
              {program.tuition_label && (
                <span className="block text-[10.5px] font-medium text-[#9A4D09] dark:text-[#FDE047]">
                  {program.tuition_label}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Application fee</dt>
            <dd className="mt-0.5 font-semibold">{formatEuro(program.fee)}</dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">IELTS / GRE</dt>
            <dd className="mt-0.5 font-semibold">
              {program.ielts != null ? program.ielts.toFixed(1) : '—'} / {program.gre}
            </dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Application route</dt>
            <dd className="mt-0.5 font-semibold">{program.application_route}</dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">VPD required</dt>
            <dd className="mt-0.5 font-semibold">{program.vpd_required}</dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Restricted</dt>
            <dd className="mt-0.5 font-semibold">{program.restricted}</dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Exam / interview</dt>
            <dd className="mt-0.5 font-semibold">{program.exam_interview}</dd>
          </div>
        </dl>

        <div className="mt-5 space-y-3 text-sm">
          {program.deadline_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Full deadline schedule
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">{program.deadline_detail}</p>
            </div>
          )}

          {program.vpd_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                VPD &amp; portal notes
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">{program.vpd_detail}</p>
            </div>
          )}

          {program.restriction_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Admission restriction details
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.restriction_detail}
              </p>
            </div>
          )}

          {program.exam_interview_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Entrance exam / interview details
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.exam_interview_detail}
              </p>
            </div>
          )}

          {program.english_requirement_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                English language requirements
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.english_requirement_detail}
              </p>
            </div>
          )}

          {program.semester_contribution && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Semester contribution
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.semester_contribution}
              </p>
            </div>
          )}

          {program.contact_email && (
            <div className="flex items-center gap-1.5 text-xs">
              <Mail className="h-3.5 w-3.5 text-[#526075]" />
              <a
                href={`mailto:${program.contact_email}`}
                className="font-medium text-[#1E40AF] hover:underline dark:text-[#7DA8FF]"
              >
                {program.contact_email}
              </a>
            </div>
          )}
        </div>

        <div className="mt-6 border-t border-[#E2E7F0] pt-4 dark:border-[#263549]">
          <label className="grid gap-1.5 text-xs font-semibold text-[#101828] dark:text-[#EEF2F7]">
            Personal notes (saved in this browser)
            <textarea
              rows={3}
              value={note}
              onChange={(e) => onNoteChange(program.id, e.target.value)}
              placeholder="Write your notes on credit requirements, thesis fit, or why you shortlisted this program…"
              className="rounded-lg border border-[#D8DFE9] bg-[#F8F9FC] p-2.5 text-sm font-normal text-[#101828] focus:border-[#1E40AF] focus:bg-white focus:outline-none dark:border-[#2A3950] dark:bg-[#0E1520] dark:text-[#EEF2F7]"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
