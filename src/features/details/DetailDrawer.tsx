import { NotConfirmed } from '../../components/NotConfirmed';
import { ProgramName } from '../../components/ProgramName';
import { NEEDS_CHECKING, NOT_STATED, UNKNOWN, confidenceText } from '../../rules/text';
import { Bookmark, ExternalLink, Flag, Link, Mail, Pencil, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { trapTab } from '../../hooks/useDialogKeys';
import { DeadlineSchedule, DeadlineText } from '../deadlines/DeadlineText';
import { DetailsTuition, FeeDetails } from '../fees/Tuition';
import { FactOrigin } from './FactOrigin';
import { SourcesAndLanguage } from './SourcesAndLanguage';
import { MatchNotice } from '../matching/MatchBadge';
import type { Program, StudentProfile } from '../../types';
import {
  evaluateEligibility,
  formatEuro,
  hasActiveProfile,
  intakeSeason,
  ranksText,
  shortDegree,
} from '../../utils/programs';
import { programLink } from '../../utils/programLink';

interface DetailDrawerProps {
  program: Program | null;
  onClose: () => void;
  isSaved: boolean;
  onToggleShortlist: (id: string) => void;
  note: string;
  onNoteChange: (id: string, text: string) => void;
  onEdit: (program: Program) => void;
  onReport: (program: Program) => void;
  profile: StudentProfile;
  showToast: (msg: string) => void;
}

export function DetailDrawer({
  program,
  onClose,
  isSaved,
  onToggleShortlist,
  note,
  onNoteChange,
  onEdit,
  onReport,
  profile,
  showToast,
}: DetailDrawerProps) {
  useEffect(() => {
    if (!program) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [program, onClose]);

  const panelRef = useRef<HTMLDivElement>(null);
  const openId = program?.id;
  useEffect(() => {
    if (!openId) return;
    const opener = document.activeElement;
    panelRef.current?.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [openId]);

  if (!program) return null;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(programLink(program.id));
      showToast('Link copied');
    } catch {
      showToast('Your browser did not allow copying. Copy the address of this page instead.');
    }
  };

  const elig = hasActiveProfile(profile) ? evaluateEligibility(program, profile) : null;

  // The portal is named above, so only a longer text, such as who needs uni-assist, is worth a paragraph.
  const routeFact = program.group === 'eu' ? program.record.route_eu : program.record.route;
  const routeNote = routeFact.note;
  const applicationFee = program.record.application_fee.find((fee) => fee.group === program.group);
  const routeDetail = routeNote && routeNote.length > 60 ? routeNote : null;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onKeyDown={(e) => panelRef.current && trapTab(panelRef.current, e)}
        className="flex h-full w-full max-w-2xl flex-col overflow-y-auto focus:outline-none border-l border-[#E2E7F0] bg-white p-6 shadow-2xl dark:border-[#263549] dark:bg-[#151F2E]"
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
              {program.duration ? `${program.duration} semesters` : `Duration: ${UNKNOWN}`}
              <NotConfirmed program={program} field="duration" inline /> ·{' '}
              {program.ects ? `${program.ects} ECTS` : `ECTS: ${UNKNOWN}`}
              <NotConfirmed program={program} field="ects" inline /> · QS / THE:{' '}
              {ranksText(program)}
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
            onClick={copyLink}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] px-3 py-2 text-xs font-semibold text-[#526075] hover:bg-[#F1F4F9] dark:border-[#2A3950] dark:text-[#C3CFDF] dark:hover:bg-[#1E2B3E]"
          >
            <Link className="h-3.5 w-3.5" />
            Copy link
          </button>

          <button
            type="button"
            onClick={() => onEdit(program)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] px-3 py-2 text-xs font-semibold text-[#526075] hover:bg-[#F1F4F9] dark:border-[#2A3950] dark:text-[#C3CFDF] dark:hover:bg-[#1E2B3E]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Suggest correction
          </button>

          <button
            type="button"
            onClick={() => onReport(program)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8DFE9] px-3 py-2 text-xs font-semibold text-[#526075] hover:bg-[#F1F4F9] dark:border-[#2A3950] dark:text-[#C3CFDF] dark:hover:bg-[#1E2B3E]"
          >
            <Flag className="h-3.5 w-3.5" />
            Report issue
          </button>
        </div>

        {elig && elig.status !== 'neutral' && <MatchNotice result={elig} />}

        <dl className="mt-5 grid grid-cols-2 gap-3 rounded-xl border border-[#E2E7F0] bg-[#F8F9FC] p-4 text-xs tabular-nums dark:border-[#263549] dark:bg-[#0E1520] sm:grid-cols-4">
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Deadline</dt>
            <dd className="mt-0.5 font-semibold"><DeadlineText program={program} /></dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Tuition per semester</dt>
            <dd className="mt-0.5 font-semibold">
              <DetailsTuition program={program} />
            </dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Application fee</dt>
            <dd className="mt-0.5 font-semibold">{formatEuro(program.fee)}<NotConfirmed program={program} field="fee" /></dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">IELTS / GRE</dt>
            <dd className="mt-0.5 font-semibold">
              {program.ielts != null ? program.ielts.toFixed(1) : UNKNOWN}
              <NotConfirmed program={program} field="ielts" inline /> / {program.gre ?? NOT_STATED}
              <NotConfirmed program={program} field="gre" inline />
            </dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Application route</dt>
            <dd className="mt-0.5 font-semibold">{program.application_route ?? NEEDS_CHECKING}<NotConfirmed program={program} field="route" /></dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">VPD required</dt>
            <dd className="mt-0.5 font-semibold">{program.vpd_required ?? program.vpd_missing}<NotConfirmed program={program} field="vpd" /></dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Restricted</dt>
            <dd className="mt-0.5 font-semibold">{program.restricted ?? NOT_STATED}<NotConfirmed program={program} field="restricted" /></dd>
          </div>
          <div>
            <dt className="text-[#526075] dark:text-[#96A5BA]">Exam / interview</dt>
            <dd className="mt-0.5 font-semibold">{program.exam_interview ?? NOT_STATED}<NotConfirmed program={program} field="exam" /></dd>
          </div>
        </dl>

        <div className="mt-5 space-y-3 text-sm">
          <DeadlineSchedule program={program} />
          <FeeDetails program={program} />
          <SourcesAndLanguage program={program} />

          {routeDetail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Where to apply<FactOrigin fact={routeFact} text={routeDetail} />
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">{routeDetail}</p>
            </div>
          )}

          {applicationFee?.note && applicationFee.source_url && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Application fee details ({confidenceText[applicationFee.confidence].toLowerCase()},{' '}
                <a href={applicationFee.source_url} target="_blank" rel="noopener noreferrer" className="underline">source</a>)
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">{applicationFee.note}</p>
            </div>
          )}

          {program.gre && program.record.gre.note && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                GRE details<FactOrigin fact={program.record.gre} text={program.record.gre.note} />
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">{program.record.gre.note}</p>
            </div>
          )}

          {program.route_note && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                How non-EU applicants apply
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.route_note.text}{' '}
                <span className="text-xs text-[#526075] dark:text-[#96A5BA]">
                  ({confidenceText[program.route_note.confidence]})
                </span>
              </p>
            </div>
          )}

          {program.vpd_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                VPD &amp; portal notes<span className="font-normal"> (from older data, not confirmed)</span>
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">{program.vpd_detail}</p>
            </div>
          )}

          {program.restriction_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Admission restriction details<FactOrigin fact={program.record.restricted} text={program.restriction_detail} />
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.restriction_detail}
              </p>
            </div>
          )}

          {program.exam_interview_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                Entrance exam / interview details<FactOrigin fact={program.record.interview} text={program.exam_interview_detail} />
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.exam_interview_detail}
              </p>
            </div>
          )}

          {program.english_requirement_detail && (
            <div>
              <h3 className="text-xs font-semibold text-[#526075] dark:text-[#96A5BA]">
                English language requirements<FactOrigin fact={program.record.english_proof} />
              </h3>
              <p className="mt-0.5 text-[#101828] dark:text-[#EEF2F7]">
                {program.english_requirement_detail}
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
              {program.record.contact.confidence === 'not_confirmed' && (
                <span className="text-[#526075] dark:text-[#96A5BA]">(not confirmed)</span>
              )}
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
