import { CheckCircle2, Copy, Flag, Mail, Send, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { hasAutomatedEndpoint, SUBMISSION_CONFIG } from '../config/submission';

interface ReportIssueModalProps {
  onClose: () => void;
  onSubmittedToast: (msg: string) => void;
}

type ReportCategory =
  | 'Incorrect program information'
  | 'Broken portal or webpage link'
  | 'Website bug / UI issue'
  | 'Feature request / feedback';

export function ReportIssueModal({ onClose, onSubmittedToast }: ReportIssueModalProps) {
  const [category, setCategory] = useState<ReportCategory>('Incorrect program information');
  const [programRef, setProgramRef] = useState('');
  const [email, setEmail] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [details, setDetails] = useState('');
  const [botcheck, setBotcheck] = useState('');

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (botcheck) return;
    if (!email.trim() || !details.trim()) return;

    setErrorMsg(null);
    const payload = {
      request_type: 'issue_or_feedback',
      category,
      affected_program: programRef.trim() || null,
      submitter_email: email.trim(),
      source_url: sourceUrl.trim() || null,
      details: details.trim(),
      page_url: window.location.href,
      submitted_at_utc: new Date().toISOString(),
    };
    const prettyJson = JSON.stringify(payload, null, 2);
    const subject = `[Studienatlas Report] ${category}${programRef.trim() ? ` — ${programRef.trim()}` : ''}`;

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
              from_name: 'Studienatlas User Report',
              replyto: email.trim(),
              submitter_email: email.trim(),
              category,
              affected_program: programRef.trim() || '(general)',
              source_url: sourceUrl.trim() || '(none)',
              details: details.trim(),
              json_payload: prettyJson,
            }),
          });
          const data = (await res.json()) as { success?: boolean; message?: string };
          if (!res.ok || !data.success) throw new Error(data.message || 'Submission failed');
        } else if (SUBMISSION_CONFIG.formspreeEndpoint) {
          const res = await fetch(SUBMISSION_CONFIG.formspreeEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              _subject: subject,
              email: email.trim(),
              category,
              affected_program: programRef.trim(),
              source_url: sourceUrl.trim(),
              details: details.trim(),
              json_payload: prettyJson,
            }),
          });
          if (!res.ok) throw new Error('Formspree rejected submission');
        }
        setSentAutomatically(true);
        setSubmittedPayload(prettyJson);
        onSubmittedToast('Report sent! Thank you for helping improve Studienatlas.');
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Could not send automatically (${err.message}). Use Email or Copy below.`
            : 'Could not send automatically. Use Email or Copy below.'
        );
        setSentAutomatically(false);
        setSubmittedPayload(prettyJson);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSentAutomatically(false);
    setSubmittedPayload(prettyJson);
  };

  const mailtoHref = submittedPayload
    ? `mailto:${encodeURIComponent(SUBMISSION_CONFIG.ownerEmail)}?subject=${encodeURIComponent(
        `[Studienatlas Report] ${category}`
      )}&body=${encodeURIComponent(
        `Category: ${category}\nAffected program: ${programRef || 'General'}\nReporter email: ${email}\nSource URL: ${sourceUrl || 'None'}\n\nDetails:\n${details}`
      )}`
    : '#';

  const copyPayload = async () => {
    if (!submittedPayload) return;
    try {
      await navigator.clipboard.writeText(submittedPayload);
      setCopied(true);
      onSubmittedToast('Report copied to clipboard');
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
      aria-labelledby="report-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-[#17162E] bg-white p-6 shadow-[6px_6px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:shadow-2xl"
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
                {sentAutomatically ? 'Report received!' : 'Report ready to send!'}
              </div>
              <p className="mt-1 text-xs leading-relaxed">
                {sentAutomatically
                  ? `Thanks for helping keep Studienatlas accurate. We’ll review your report and follow up at ${email}.`
                  : `Automated email delivery isn’t configured in .env yet — use the Email or Copy button below to send your report.`}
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
                  {copied ? 'Copied!' : 'Copy Report JSON'}
                </button>
              </div>
            )}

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
          <form onSubmit={handleSubmit} className="space-y-3.5">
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
                placeholder="e.g., TUM — M.Sc. Informatics"
                value={programRef}
                onChange={(e) => setProgramRef(e.target.value)}
                className={cls}
              />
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
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#17162E] bg-[#FFD426] px-4 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E] hover:bg-[#F5C818] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submitting ? 'Sending…' : 'Send report'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
