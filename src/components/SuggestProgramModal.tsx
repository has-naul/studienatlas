import { CheckCircle2, Copy, Mail, Send, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { hasAutomatedEndpoint, SUBMISSION_CONFIG } from '../config/submission';
import type {
  ApplicationRoute,
  ExamInterviewType,
  GreStatus,
  Program,
  RestrictionStatus,
  VpdStatus,
} from '../types';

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
  const [vpd, setVpd] = useState<VpdStatus>(initial?.vpd_required ?? initial?.record.vpd.value ?? 'No');
  const [restricted, setRestricted] = useState<RestrictionStatus>(initial?.restricted ?? 'No-NC');
  const [minGpa, setMinGpa] = useState(initial?.min_gpa != null ? String(initial.min_gpa) : '');
  const [ielts, setIelts] = useState(initial?.ielts != null ? String(initial.ielts) : '6.5');
  const [gre, setGre] = useState<GreStatus>(initial?.gre ?? 'Not required');
  const [exam, setExam] = useState<ExamInterviewType>(initial?.exam_interview ?? 'None');
  const [tuitionSem, setTuitionSem] = useState(
    initial ? String(initial.tuition_semester ?? '') : '0'
  );
  const [fee, setFee] = useState(initial ? String(initial.fee ?? '') : '0');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedPayload, setSubmittedPayload] = useState<string | null>(null);
  const [sentAutomatically, setSentAutomatically] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const buildPayload = () => {
    const months: number[] = [];
    if (summer) months.push(4);
    if (winter) months.push(10);
    if (months.length === 0) months.push(10);
    const semNum = tuitionSem.trim() !== '' ? Number(tuitionSem) : null;

    return {
      request_type: isCorrection ? 'correction' : 'new_program',
      existing_program_id: initial?.id ?? null,
      submitted_at_utc: new Date().toISOString(),
      submitter: {
        email: submitterEmail.trim(),
        name: submitterName.trim() || null,
        notes: reasonNotes.trim() || null,
        source_url: sourceUrl.trim(),
      },
      proposed_program: {
        university: university.trim(),
        city: city.trim() || 'Germany',
        name: name.trim(),
        degree: degree.trim() || 'Master of Science',
        ects: ects.trim() ? Number(ects) : null,
        duration: duration.trim() ? Number(duration) : null,
        intakeMonths: months,
        deadline: deadline.trim() || null,
        application_route: route,
        portal_name: portalName.trim() || 'University Portal',
        portal_url: portalUrl.trim() || sourceUrl.trim(),
        vpd_required: vpd,
        restricted,
        min_gpa: minGpa.trim() ? Number(minGpa) : null,
        ielts: ielts.trim() ? Number(ielts) : null,
        gre,
        exam_interview: exam,
        tuition_semester: semNum,
        tuition: semNum === null ? null : semNum * 2,
        fee: fee.trim() ? Number(fee) : null,
        url: sourceUrl.trim(),
      },
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (botcheck) return; // Silent honeypot drop
    if (!submitterEmail.trim() || !university.trim() || !name.trim() || !sourceUrl.trim()) return;

    setErrorMsg(null);
    const payload = buildPayload();
    const prettyJson = JSON.stringify(payload, null, 2);
    const subject = isCorrection
      ? `[Studienatlas Correction] ${payload.proposed_program.university} — ${payload.proposed_program.name}`
      : `[Studienatlas New Program] ${payload.proposed_program.university} — ${payload.proposed_program.name}`;

    // If Web3Forms or Formspree is configured, submit directly
    if (hasAutomatedEndpoint()) {
      setSubmitting(true);
      try {
        if (SUBMISSION_CONFIG.web3formsKey) {
          const res = await fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              access_key: SUBMISSION_CONFIG.web3formsKey,
              subject,
              from_name: submitterName.trim() || 'Studienatlas Contributor',
              replyto: submitterEmail.trim(),
              submitter_email: submitterEmail.trim(),
              university: payload.proposed_program.university,
              program: payload.proposed_program.name,
              official_source_url: sourceUrl.trim(),
              notes: reasonNotes.trim() || '(none)',
              json_payload: prettyJson,
            }),
          });
          const data = (await res.json()) as { success?: boolean; message?: string };
          if (!res.ok || !data.success) {
            throw new Error(data.message || 'Submission failed');
          }
        } else if (SUBMISSION_CONFIG.formspreeEndpoint) {
          const res = await fetch(SUBMISSION_CONFIG.formspreeEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              _subject: subject,
              email: submitterEmail.trim(),
              name: submitterName.trim(),
              source_url: sourceUrl.trim(),
              notes: reasonNotes.trim(),
              json_payload: prettyJson,
            }),
          });
          if (!res.ok) throw new Error('Formspree rejected submission');
        }
        setSentAutomatically(true);
        setSubmittedPayload(prettyJson);
        onSubmittedToast('Submission sent for review!');
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Could not send automatically (${err.message}). You can still send via Email or Copy JSON below.`
            : 'Could not send automatically. Use Email or Copy JSON below.'
        );
        setSentAutomatically(false);
        setSubmittedPayload(prettyJson);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Fallback when endpoint key isn't configured yet: show ready-to-send Email / Copy JSON view
    setSentAutomatically(false);
    setSubmittedPayload(prettyJson);
  };

  const mailtoHref = submittedPayload
    ? `mailto:${encodeURIComponent(SUBMISSION_CONFIG.ownerEmail)}?subject=${encodeURIComponent(
        isCorrection
          ? `[Studienatlas Correction] ${university} — ${name}`
          : `[Studienatlas New Program] ${university} — ${name}`
      )}&body=${encodeURIComponent(
        `Submitter email: ${submitterEmail}\nOfficial URL: ${sourceUrl}\nNotes: ${reasonNotes || 'None'}\n\nStructured JSON for review:\n${submittedPayload}`
      )}`
    : '#';

  const copyPayload = async () => {
    if (!submittedPayload) return;
    try {
      await navigator.clipboard.writeText(submittedPayload);
      setCopied(true);
      onSubmittedToast('Request JSON copied to clipboard');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const cls =
    'h-9 w-full rounded-lg border-2 border-[#17162E]/70 bg-white px-2.5 text-sm text-[#17162E] focus:border-[#5B4CE6] focus:outline-none dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC] dark:focus:border-[#FACC15]';

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="suggest-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border-2 border-[#17162E] bg-white p-6 shadow-[6px_6px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-2xl"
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
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg border border-[#E2E7F0] p-1.5 text-[#526075] hover:bg-[#F1F4F9] dark:border-[#3A465C] dark:text-[#C3CFDF]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submittedPayload ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#B6E3C8] bg-[#E9F7EF] p-4 text-sm text-[#157347] dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5" />
                {sentAutomatically
                  ? 'Request submitted for review!'
                  : 'Request formatted & ready to send!'}
              </div>
              <p className="mt-1 text-xs leading-relaxed">
                {sentAutomatically
                  ? `Thank you! The maintainer will verify the details on the official university page and send feedback to ${submitterEmail}.`
                  : `Automated email delivery is not configured yet (add VITE_WEB3FORMS_ACCESS_KEY or VITE_FORMSPREE_ENDPOINT in .env). Meanwhile, send this request via email or copy the JSON below so the maintainer can review it and reply to ${submitterEmail}.`}
              </p>
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-[#F5C2C2] bg-[#FDECEC] px-3 py-2 text-xs text-[#B42318] dark:border-[#6E2626] dark:bg-[#3A1919] dark:text-[#FCA5A5]">
                {errorMsg}
              </p>
            )}

            {!sentAutomatically && (
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#2EE5B0] px-4 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E]"
                >
                  <Mail className="h-4 w-4" />
                  Open in Email Client
                </a>
                <button
                  type="button"
                  onClick={copyPayload}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#FFD426] px-4 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E]"
                >
                  <Copy className="h-4 w-4" />
                  {copied ? 'Copied!' : 'Copy Request JSON'}
                </button>
              </div>
            )}

            <details className="rounded-xl border border-[#E2E7F0] bg-[#F8F9FC] p-3 text-xs dark:border-[#252E42] dark:bg-[#0F131D]">
              <summary className="cursor-pointer font-semibold text-[#545270] dark:text-[#C3CFDF]">
                View structured submission payload
              </summary>
              <pre className="mt-2 max-h-56 overflow-auto text-[11px] text-[#17162E] dark:text-[#E2E8F0]">
                {submittedPayload}
              </pre>
            </details>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border-2 border-[#17162E] bg-[#5B4CE6] px-4 py-2 text-xs font-bold text-white"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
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
                <select value={vpd} onChange={(e) => setVpd(e.target.value as VpdStatus)} className={cls}>
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                  <option value="Conditional">Conditional</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Restricted
                <select
                  value={restricted}
                  onChange={(e) => setRestricted(e.target.value as RestrictionStatus)}
                  className={cls}
                >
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
                <select value={gre} onChange={(e) => setGre(e.target.value as GreStatus)} className={cls}>
                  <option value="Not required">Not required</option>
                  <option value="Conditional">Conditional</option>
                  <option value="Required">Required</option>
                </select>
              </label>
              <label className="grid gap-1 text-xs font-semibold">
                Exam / interview
                <select value={exam} onChange={(e) => setExam(e.target.value as ExamInterviewType)} className={cls}>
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

            <div className="flex items-center justify-end gap-2.5 border-t border-[#E2E7F0] pt-4 dark:border-[#252E42]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#D8DFE9] px-4 py-2 text-xs font-semibold text-[#526075] hover:bg-[#F1F4F9] dark:border-[#3A465C] dark:text-[#C3CFDF]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#2EE5B0] px-4 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] hover:bg-[#23D4A0] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? 'Sending…' : 'Submit request for review'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
