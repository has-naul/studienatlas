import { ShieldCheck, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useDialogKeys } from '../hooks/useDialogKeys';
import { groupName, NOT_STATED, termText } from '../rules/text';
import type {
  ApplicationRoute,
  ExamInterviewType,
  GreStatus,
  Program,
  RestrictionStatus,
  VpdStatus,
} from '../types';
import { programLink } from '../utils/programLink';
import { CannotSendNotice, SentMessage, SubmissionNotice, SubmitLabel, useSubmission } from './Submission';

interface SuggestProgramModalProps {
  initial: Program | null; // null = Suggest new program, Program = Suggest correction
  onClose: () => void;
  onSubmittedToast: (msg: string) => void;
}

export function SuggestProgramModal({
  initial,
  onClose,
  onSubmittedToast,
}: SuggestProgramModalProps) {
  const isCorrection = Boolean(initial);

  // Submitter contact & verification fields
  const [submitterEmail, setSubmitterEmail] = useState('');
  const [submitterName, setSubmitterName] = useState('');
  const [sourceUrl, setSourceUrl] = useState(initial?.url ?? '');
  const [reasonNotes, setReasonNotes] = useState('');
  const [botcheck, setBotcheck] = useState(''); // Honeypot

  // Program data fields
  const [university, setUniversity] = useState(initial?.university ?? '');
  const [city, setCity] = useState(initial?.city ?? '');
  const [name, setName] = useState(initial?.name ?? '');
  const [degree, setDegree] = useState(initial?.degree ?? 'Master of Science');
  const [ects, setEcts] = useState(initial?.ects != null ? String(initial.ects) : '120');
  const [duration, setDuration] = useState(
    initial?.duration != null ? String(initial.duration) : '4'
  );
  const [winter, setWinter] = useState(
    initial ? initial.intakeMonths.some((m) => m === 9 || m === 10) : true
  );
  const [summer, setSummer] = useState(
    initial ? initial.intakeMonths.some((m) => m === 3 || m === 4) : false
  );
  const [deadline, setDeadline] = useState(initial?.deadline ?? '');
  const [route, setRoute] = useState<ApplicationRoute>(
    initial?.application_route ?? initial?.record.route.value ?? 'Uni portal without VPD'
  );
  const [portalName, setPortalName] = useState(initial?.portal_name ?? '');
  const [portalUrl, setPortalUrl] = useState(initial?.portal_url ?? '');
  const [vpd, setVpd] = useState<VpdStatus | typeof NOT_STATED>(initial?.vpd_required ?? initial?.record.vpd.value ?? (initial ? NOT_STATED : 'No'));
  const [restricted, setRestricted] = useState<RestrictionStatus | typeof NOT_STATED>(initial?.restricted ?? (initial ? NOT_STATED : 'No-NC'));
  const [minGpa, setMinGpa] = useState(initial?.min_gpa != null ? String(initial.min_gpa) : '');
  const [ielts, setIelts] = useState(initial?.ielts != null ? String(initial.ielts) : '6.5');
  const [gre, setGre] = useState<GreStatus | typeof NOT_STATED>(initial?.gre ?? (initial ? NOT_STATED : 'Not required'));
  const [exam, setExam] = useState<ExamInterviewType | typeof NOT_STATED>(initial?.exam_interview ?? (initial ? NOT_STATED : 'None'));
  const [tuitionSem, setTuitionSem] = useState(
    initial ? String(initial.tuition_semester ?? '') : '0'
  );
  const [fee, setFee] = useState(initial ? String(initial.fee ?? '') : '0');

  const numberOf = (text: string) => (text.trim() ? Number(text) : null);
  const proposed = {
    university: university.trim(),
    city: city.trim() || null,
    name: name.trim(),
    degree: degree.trim() || null,
    ects: numberOf(ects),
    duration: numberOf(duration),
    intakes: [winter && 'winter', summer && 'summer'].filter(Boolean).join(', ') || null,
    deadline: deadline || null,
    application_route: route,
    portal_name: portalName.trim() || null,
    portal_url: portalUrl.trim() || null,
    vpd_required: vpd,
    restricted,
    min_gpa: numberOf(minGpa),
    ielts: numberOf(ielts),
    gre,
    exam_interview: exam,
    tuition_semester: numberOf(tuitionSem),
    fee: numberOf(fee),
    url: sourceUrl.trim(),
  };
  // The form starts with values, also for facts that nobody knows. Only what the person changed is news.
  const [atStart] = useState(proposed);
  const names = Object.keys(proposed) as (keyof typeof proposed)[];
  const changed = names.filter((field) => proposed[field] !== atStart[field]);
  const shown = (value: string | number | null) => (value === null ? 'empty' : String(value));

  const submission = useSubmission({
    trap: botcheck,
    onSent: () => onSubmittedToast('Submission sent for review!'),
    message: () => {
      const shownFor = initial &&
        `${groupName(initial.group)} applicants, ${termText(initial.next.deadline?.term ?? initial.tuitionFee.term)} start`;
      const about = {
        program: initial?.name ?? proposed.name,
        university: initial?.university ?? proposed.university,
        program_id: initial?.id ?? null,
        program_link: initial && programLink(initial.id),
      };
      const facts = Object.fromEntries(
        initial
          ? changed.map((field) => [`change_${field}`, `${shown(atStart[field])} -> ${shown(proposed[field])}`])
          : names.map((field) => [
              `proposed_${field}`,
              shown(proposed[field]) + (changed.includes(field) ? '' : ' (not changed in the form)'),
            ])
      );
      return {
        subject: `[Studienatlas ${isCorrection ? 'Correction' : 'New Program'}] ${about.university}: ${about.program}`,
        senderName: submitterName.trim() || 'Studienatlas Contributor',
        senderEmail: submitterEmail.trim(),
        fields: {
          ...about,
          shown_for: shownFor,
          submitter_email: submitterEmail.trim(),
          submitter_name: submitterName.trim() || null,
          official_source_url: sourceUrl.trim(),
          notes: reasonNotes.trim() || null,
          ...facts,
        },
        json: {
          request_type: isCorrection ? 'correction' : 'new_program',
          existing_program_id: about.program_id,
          existing_program_link: about.program_link,
          shown_for: shownFor,
          submitted_at_utc: new Date().toISOString(),
          submitter: {
            email: submitterEmail.trim(),
            name: submitterName.trim() || null,
            notes: reasonNotes.trim() || null,
            source_url: sourceUrl.trim(),
          },
          changed_fields: changed,
          proposed_program: proposed,
        },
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
        aria-labelledby="suggest-modal-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto focus:outline-none rounded-2xl border-2 border-[#17162E] bg-white p-6 shadow-[6px_6px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-2xl"
      >
        <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#E2E7F0] pb-3 dark:border-[#252E42]">
          <div>
            <h2
              id="suggest-modal-title"
              className="font-editorial text-2xl font-extrabold text-[#17162E] dark:text-[#F8FAFC]"
            >
              {isCorrection ? 'Suggest a correction' : 'Suggest a Master’s program'}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#545270] dark:text-[#C3CFDF]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#2BB896]" />
              Every submission is manually reviewed and verified against the official university website before publishing.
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
          <SentMessage title="Request submitted for review!" onClose={onClose}>
            Thank you! The maintainer will verify the details on the official university page and send feedback to{' '}
            {submitterEmail.trim()}.
          </SentMessage>
        ) : (
          <form onSubmit={submission.submit} className="space-y-4">
            <CannotSendNotice submission={submission} />
            {/* Hidden anti-spam honeypot */}
            <input
              type="text"
              name="botcheck"
              value={botcheck}
              onChange={(e) => setBotcheck(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
            />

            {/* Submitter Contact Block */}
            <div className="rounded-xl border-2 border-[#FACC15] bg-[#FFFBEB] p-4 dark:border-[#FACC15]/50 dark:bg-[#1B1E2B]">
              <p className="mb-2.5 text-xs font-extrabold text-[#17162E] dark:text-[#FDE047]">
                Your contact &amp; verification link (for review feedback)
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
                  Your email * (so we can send you the result/feedback)
                  <input
                    required
                    type="email"
                    placeholder="you@example.com"
                    value={submitterEmail}
                    onChange={(e) => setSubmitterEmail(e.target.value)}
                    className={cls}
                  />
                </label>
                <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0]">
                  Your name (optional)
                  <input
                    placeholder="Optional"
                    value={submitterName}
                    onChange={(e) => setSubmitterName(e.target.value)}
                    className={cls}
                  />
                </label>
                <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0] sm:col-span-2">
                  Official university program / admission URL * (required for verification)
                  <input
                    required
                    type="url"
                    placeholder="https://www.uni-example.de/en/masters/computer-science"
                    value={sourceUrl}
                    onChange={(e) => setSourceUrl(e.target.value)}
                    className={cls}
                  />
                </label>
                <label className="grid gap-1 text-xs font-bold text-[#17162E] dark:text-[#E2E8F0] sm:col-span-2">
                  Notes / what should be added or corrected (optional)
                  <textarea
                    rows={2}
                    placeholder={
                      isCorrection
                        ? 'e.g., Deadline for Summer 2027 changed to 15 Jan; VPD is no longer required…'
                        : 'Any extra context about requirements, GPA, or portal…'
                    }
                    value={reasonNotes}
                    onChange={(e) => setReasonNotes(e.target.value)}
                    className="w-full rounded-lg border-2 border-[#17162E]/70 bg-white p-2 text-sm text-[#17162E] focus:border-[#5B4CE6] focus:outline-none dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]"
                  />
                </label>
              </div>
            </div>

            {/* Program Details */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="grid gap-1 text-xs font-semibold">
                University name *
                <input required value={university} onChange={(e) => setUniversity(e.target.value)} className={cls} />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                City
                <input value={city} onChange={(e) => setCity(e.target.value)} className={cls} />
              </label>
              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                Program / Course name *
                <input required value={name} onChange={(e) => setName(e.target.value)} className={cls} />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                Degree
                <input value={degree} onChange={(e) => setDegree(e.target.value)} className={cls} />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="grid gap-1 text-xs font-semibold">
                  ECTS
                  <input type="number" value={ects} onChange={(e) => setEcts(e.target.value)} className={cls} />
                </label>
                <label className="grid gap-1 text-xs font-semibold">
                  Semesters
                  <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className={cls} />
                </label>
              </div>

              <div className="flex items-center gap-4 pt-2 text-xs font-semibold">
                <span>Intake:</span>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={winter} onChange={(e) => setWinter(e.target.checked)} />
                  Winter (Oct)
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked={summer} onChange={(e) => setSummer(e.target.checked)} />
                  Summer (Apr)
                </label>
              </div>

              <label className="grid gap-1 text-xs font-semibold">
                Application deadline
                <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} className={cls} />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                Application route
                <select value={route} onChange={(e) => setRoute(e.target.value as ApplicationRoute)} className={cls}>
                  <option value="Uni portal without VPD">Uni portal without VPD</option>
                  <option value="VPD + Uni own portal">VPD + Uni own portal</option>
                  <option value="Uni-assist">Uni-assist</option>
                  <option value="Uni-assist + VPD">Uni-assist + VPD</option>
                  <option value="Uni portal + conditional uni-assist">Uni portal + conditional uni-assist</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Portal name
                <input
                  placeholder="e.g. TUMonline, campo, my.uni-assist"
                  value={portalName}
                  onChange={(e) => setPortalName(e.target.value)}
                  className={cls}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                VPD required
                <select value={vpd} onChange={(e) => setVpd(e.target.value as typeof vpd)} className={cls}>
                  {vpd === NOT_STATED && <option>{NOT_STATED}</option>}
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                  <option value="Conditional">Conditional</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Restricted
                <select
                  value={restricted}
                  onChange={(e) => setRestricted(e.target.value as typeof restricted)}
                  className={cls}
                >
                  {restricted === NOT_STATED && <option>{NOT_STATED}</option>}
                  <option value="No-NC">No-NC (Unrestricted)</option>
                  <option value="NC">NC (Restricted)</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                Min German GPA (blank if none)
                <input
                  type="number"
                  step="0.1"
                  placeholder="e.g. 2.5"
                  value={minGpa}
                  onChange={(e) => setMinGpa(e.target.value)}
                  className={cls}
                />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                IELTS minimum
                <input type="number" step="0.5" value={ielts} onChange={(e) => setIelts(e.target.value)} className={cls} />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                GRE requirement
                <select value={gre} onChange={(e) => setGre(e.target.value as typeof gre)} className={cls}>
                  {gre === NOT_STATED && <option>{NOT_STATED}</option>}
                  <option value="Not required">Not required</option>
                  <option value="Conditional">Conditional</option>
                  <option value="Required">Required</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Exam / interview
                <select value={exam} onChange={(e) => setExam(e.target.value as typeof exam)} className={cls}>
                  {exam === NOT_STATED && <option>{NOT_STATED}</option>}
                  <option value="None">None</option>
                  <option value="Interview">Interview</option>
                  <option value="Written / Online test">Written / Online test</option>
                  <option value="Test + Interview">Test + Interview</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                Tuition per semester (€)
                <input type="number" min="0" value={tuitionSem} onChange={(e) => setTuitionSem(e.target.value)} className={cls} />
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Application fee (€)
                <input type="number" min="0" value={fee} onChange={(e) => setFee(e.target.value)} className={cls} />
              </label>

              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                Application portal URL (optional)
                <input type="url" value={portalUrl} onChange={(e) => setPortalUrl(e.target.value)} className={cls} />
              </label>
            </div>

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
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#2EE5B0] px-4 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] hover:bg-[#23D4A0] disabled:opacity-50"
              >
                <SubmitLabel submission={submission} send="Submit request for review" />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
