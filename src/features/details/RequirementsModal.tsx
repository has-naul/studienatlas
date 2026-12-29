import { NotConfirmed } from '../../components/NotConfirmed';
import { ProgramName } from '../../components/ProgramName';
import { feeWarning, summaryLine } from '../../rules/text';
import { Bookmark, ExternalLink, GraduationCap, X } from 'lucide-react';
import { useEffect } from 'react';
import type { Program } from '../../types';
import { formatEuro, intakeSeason, shortDegree } from '../../utils/programs';

interface RequirementsModalProps {
  program: Program | null;
  onClose: () => void;
  isSaved: boolean;
  onToggleShortlist: (id: string) => void;
  onOpenFullDrawer: (program: Program) => void;
}

export function RequirementsModal({
  program,
  onClose,
  isSaved,
  onToggleShortlist,
  onOpenFullDrawer,
}: RequirementsModalProps) {
  useEffect(() => {
    if (!program) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [program, onClose]);

  if (!program) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="reqs-modal-title"
    >
      <div
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#E2E7F0] bg-white p-6 shadow-2xl dark:border-[#263549] dark:bg-[#151F2E]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E7F0] pb-4 dark:border-[#263549]">
          <div>
            <p className="text-sm font-semibold text-[#101828] dark:text-[#EEF2F7]">
              {program.university}
              <span className="font-normal text-[#526075] dark:text-[#96A5BA]">
                , {program.city}
              </span>
            </p>
            <h2
              id="reqs-modal-title"
              className="font-editorial mt-1 text-2xl font-semibold leading-tight text-[#1E40AF] dark:text-[#7DA8FF]"
            >
              <ProgramName program={program} />
            </h2>
            <p className="mt-1 text-xs text-[#526075] dark:text-[#96A5BA]">
              {shortDegree(program.degree)} · {program.duration ?? '—'} sem
              <NotConfirmed program={program} field="duration" inline /> ·{' '}
              {program.ects ?? '—'} ECTS
              <NotConfirmed program={program} field="ects" inline /> · {intakeSeason(program)} · Deadline:{' '}
              {summaryLine(program.next, program.group)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close requirements popup"
            className="rounded-lg border border-[#E2E7F0] p-1.5 text-[#526075] hover:bg-[#F1F4F9] dark:border-[#263549] dark:text-[#96A5BA] dark:hover:bg-[#1E2B3E]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Highlighted GPA + Subject ECTS cards */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#D4DFF5] bg-[#F2F6FF] p-4 dark:border-[#243554] dark:bg-[#131D2E]">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1E40AF] dark:text-[#7DA8FF]">
              <GraduationCap className="h-4 w-4" />
              Minimum GPA (German scale)
            </div>
            <div className="mt-1.5 text-xl font-bold text-[#101828] tabular-nums dark:text-[#EEF2F7]">
              {program.min_gpa != null
                ? program.gpa_flexibility === 'tiered' && program.min_gpa_direct != null
                  ? `≤ ${program.min_gpa_direct.toFixed(1)}–${program.min_gpa.toFixed(1)}`
                  : program.gpa_flexibility === 'alternative_route'
                    ? `≤ ${program.min_gpa.toFixed(1)} (or alt. route)`
                    : `≤ ${program.min_gpa.toFixed(1)}`
                : program.gpa_type || 'Unknown'}
              <NotConfirmed program={program} field="gpa" />
            </div>
            {program.gpa_detail && (
              <p className="mt-1 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                {program.gpa_detail}
                <NotConfirmed program={program} field="gpa_detail" inline />
              </p>
            )}
            <p className="mt-2 text-[11px] text-[#526075] dark:text-[#96A5BA]">
              German scale: 1.0 (best) – 4.0 (pass). Roughly: 2.0 ≈ 80%, 2.5 ≈ 70–75%, 3.0 ≈ 65%.
            </p>
          </div>

          <div className="rounded-xl border border-[#E2E7F0] bg-[#F8F9FC] p-4 dark:border-[#263549] dark:bg-[#0E1520]">
            <div className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
              Required Bachelor’s &amp; Subject ECTS{program.subject_ects && ' (not confirmed)'}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#101828] dark:text-[#EEF2F7]">
              {program.subject_ects || 'Check official admission regulations for subject credit details.'}
            </p>
          </div>
        </div>

        {/* Quick requirement strip */}
        <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#E2E7F0] bg-white p-3.5 text-xs tabular-nums dark:border-[#263549] dark:bg-[#0E1520] sm:grid-cols-4">
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">IELTS</dt>
            <dd className="mt-0.5 font-semibold">
              {program.ielts != null ? program.ielts.toFixed(1) : 'Unknown'}
              <NotConfirmed program={program} field="ielts" />
            </dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">GRE</dt>
            <dd className="mt-0.5 font-semibold">{program.gre ?? 'Unknown'}<NotConfirmed program={program} field="gre" /></dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Exam / interview</dt>
            <dd className="mt-0.5 font-semibold">{program.exam_interview ?? 'Unknown'}<NotConfirmed program={program} field="exam" /></dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Tuition per semester / App fee</dt>
            <dd className="mt-0.5 font-semibold">
              {formatEuro(program.tuition_semester)}
              <NotConfirmed program={program} field="tuition" inline /> / {formatEuro(program.fee)}
              <NotConfirmed program={program} field="fee" inline />
              {feeWarning(program.tuitionFee) && (
                <span className="block text-xs font-medium text-[#9A4D09] dark:text-[#FDE047]">{feeWarning(program.tuitionFee)}</span>
              )}
            </dd>
          </div>
        </dl>

        {/* Detailed Requirements */}
        <div className="mt-4 space-y-3 text-sm">
          {program.academic_requirements && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Academic admission requirements<span className="font-normal"> (from older data, not confirmed)</span>
              </h3>
              <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-[#101828] dark:text-[#EEF2F7]">
                {program.academic_requirements}
              </p>
            </div>
          )}

          {program.english_requirement_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                English language proof<span className="font-normal"> (from older data, not confirmed)</span>
              </h3>
              <p className="mt-0.5 text-[13.5px] text-[#101828] dark:text-[#EEF2F7]">
                {program.english_requirement_detail}
              </p>
            </div>
          )}

          {program.exam_interview_detail && program.exam_interview !== 'None' && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Aptitude / exam / interview<span className="font-normal"> (from older data, not confirmed)</span>
              </h3>
              <p className="mt-0.5 text-[13.5px] text-[#101828] dark:text-[#EEF2F7]">
                {program.exam_interview_detail}
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E7F0] pt-4 dark:border-[#263549]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleShortlist(program.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold ${
                isSaved
                  ? 'border border-[#1E40AF] bg-[#EEF3FF] text-[#1E40AF] dark:border-[#7DA8FF] dark:bg-[#1C2C46] dark:text-[#7DA8FF]'
                  : 'bg-[#1E40AF] text-white hover:bg-[#1D3A9A] dark:bg-[#7DA8FF] dark:text-[#0E1520]'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
              {isSaved ? 'Saved' : 'Shortlist'}
            </button>
            <a
              href={program.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#D8DFE9] px-3 py-2 text-xs font-semibold text-[#1E40AF] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:text-[#7DA8FF]"
            >
              Official webpage <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href={program.portal_url || program.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-[#D8DFE9] px-3 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F8F9FC] dark:border-[#2A3950] dark:text-[#EEF2F7]"
            >
              {program.portal_name} <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullDrawer(program);
            }}
            className="text-xs font-semibold text-[#526075] hover:text-[#1E40AF] hover:underline dark:text-[#96A5BA] dark:hover:text-[#7DA8FF]"
          >
            Open full program drawer →
          </button>
        </div>
      </div>
    </div>
  );
}
