import { Flag, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useDialogKeys } from '../hooks/useDialogKeys';
import { groupName } from '../rules/text';
import type { Program } from '../types';
import { programLink } from '../utils/programLink';
import { CannotSendNotice, SentMessage, SubmissionNotice, SubmitLabel, useSubmission } from './Submission';

interface ReportIssueModalProps {
  /** The program the report is about, if it was opened from one. */
  initial: Program | null;
  programs: Program[];
  onClose: () => void;
  onSubmittedToast: (msg: string) => void;
}

/** Different for every program, so that the text leads back to it. */
const labelOf = (p: Program) => `${p.name} (${p.university}, ${p.city})`;

type ReportCategory =
  | 'Incorrect program information'
  | 'Broken portal or webpage link'
  | 'Website bug / UI issue'
  | 'Feature request / feedback';

export function ReportIssueModal({ initial, programs, onClose, onSubmittedToast }: ReportIssueModalProps) {
  const [category, setCategory] = useState<ReportCategory>('Incorrect program information');
  const [programRef, setProgramRef] = useState(initial ? labelOf(initial) : '');
  const [email, setEmail] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [details, setDetails] = useState('');
  const [botcheck, setBotcheck] = useState('');
  const program = programs.find((p) => labelOf(p) === programRef.trim()) ?? null;

  const submission = useSubmission({
    trap: botcheck,
    onSent: () => onSubmittedToast('Report sent! Thank you for helping improve Studienatlas.'),
    message: () => {
      const about = program ? program.name : programRef.trim() || null;
      const fields = {
        category,
        program: about,
        university: program?.university ?? null,
        program_id: program?.id ?? null,
        program_link: program && programLink(program.id),
        shown_for: program && `${groupName(program.group)} applicants, intake: ${program.intake}`,
        submitter_email: email.trim(),
        source_url: sourceUrl.trim() || null,
        details: details.trim(),
        page_url: window.location.href,
      };
      return {
        subject: `[Studienatlas Report] ${category}${about ? `: ${about}` : ''}`,
        senderName: 'Studienatlas User Report',
        senderEmail: email.trim(),
        fields,
        json: { request_type: 'issue_or_feedback', ...fields, submitted_at_utc: new Date().toISOString() },
      };
    },
  });
  const { submitting, outcome } = submission;

  // While a message is on its way, closing would hide whether it arrived.
  const close = () => !submitting && onClose();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogKeys(panelRef, close);

  const cls =
    'h-9 w-full rounded-lg border-2 border-[#17162E]/70 bg-white px-2.5 text-sm text-[#17162E] focus:border-[#5B4CE6] focus:outline-none dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:focus:border-[#FACC15]';

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
      onClick={close}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto focus:outline-none rounded-2xl border-2 border-[#17162E] bg-white p-6 shadow-[6px_6px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#E2E7F0] pb-3 dark:border-[#252E42]">
          <div>
            <h2
              id="report-modal-title"
              className="font-editorial flex items-center gap-2 text-2xl font-extrabold text-[#17162E] dark:text-[#F8FAFC]"
            >
              <Flag className="h-5 w-5 text-[#E5484D]" />
              Report an issue or feedback
            </h2>
            <p className="mt-1 text-xs text-[#545270] dark:text-[#C3CFDF]">
              Spotted an outdated deadline, wrong fee, broken portal link, or bug? Let us know and we’ll review and reply to your email.
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close modal"
            className="rounded-lg border border-[#E2E7F0] p-1.5 text-[#526075] hover:bg-[#F1F4F9] dark:border-[#3A465C] dark:text-[#C3CFDF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {outcome?.kind === 'sent' ? (
          <SentMessage title="Report received!" onClose={onClose}>
            Thanks for helping keep Studienatlas accurate. We’ll review your report and follow up at {email.trim()}.
          </SentMessage>
        ) : (
          <form onSubmit={submission.submit} className="space-y-3.5">
            <CannotSendNotice submission={submission} />
            <input
              type="text"
              name="botcheck"
              value={botcheck}
              onChange={(e) => setBotcheck(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
            />

            <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              Category *
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ReportCategory)}
                className={cls}
              >
                <option value="Incorrect program information">
                  Incorrect program information (deadline, fee, GPA, VPD, NC…)
                </option>
                <option value="Broken portal or webpage link">
                  Broken portal or webpage link
                </option>
                <option value="Website bug / UI issue">Website bug / UI issue</option>
                <option value="Feature request / feedback">
                  Feature request / general feedback
                </option>
              </select>
            </label>

            <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              Affected university / program (optional)
              <input
                list="report-programs"
                placeholder="Type a name and choose it from the list"
                value={programRef}
                onChange={(e) => setProgramRef(e.target.value)}
                className={cls}
              />
              <datalist id="report-programs">
                {programs.map((p) => <option key={p.id} value={labelOf(p)} />)}
              </datalist>
              {program && <span className="font-medium">The link to this program is added to your report.</span>}
            </label>

            <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              Your email * (so we can send you feedback/confirmation)
              <input
                required
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={cls}
              />
            </label>

            <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              What needs to be fixed or improved? *
              <textarea
                required
                rows={4}
                placeholder="Describe the incorrect detail, broken link, or suggestion…"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                className="w-full rounded-lg border-2 border-[#17162E]/70 bg-white p-2.5 text-sm text-[#17162E] focus:border-[#5B4CE6] focus:outline-none dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]"
              />
            </label>

            <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
              Official source URL (optional, helps us verify faster)
              <input
                type="url"
                placeholder="https://…"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                className={cls}
              />
            </label>

            <SubmissionNotice submission={submission} />

            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E7F0] pt-4 dark:border-[#252E42]">
              <button
                type="button"
                onClick={close}
                className="rounded-xl border border-[#D8DFE9] px-4 py-2 text-xs font-semibold text-[#526075] hover:bg-[#F1F4F9] dark:border-[#3A465C] dark:text-[#C3CFDF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#FFD426] px-4 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] hover:bg-[#F5C818] disabled:opacity-50"
              >
                <SubmitLabel submission={submission} send="Send report" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
