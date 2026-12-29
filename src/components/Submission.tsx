import { AlertTriangle, CheckCircle2, Copy, Mail, Send } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { hasAutomatedEndpoint, SUBMISSION_CONFIG } from '../config/submission';

const TIMEOUT_MS = 20_000;

export interface Message {
  subject: string;
  senderName: string;
  senderEmail: string;
  /** Every fact as its own line. Null = not given. */
  fields: Record<string, string | null>;
  /** The same facts for the maintainer's tools. */
  json: unknown;
}

const messageText = ({ fields }: Message) =>
  Object.entries(fields).map(([name, value]) => `${name}: ${value ?? '(none)'}`).join('\n');

const NO_ANSWER = 'No answer came, so it was probably not sent. Check your connection.';

/** Sends through the service that is set up. Throws an Error with a sentence for the student. */
async function send({ subject, senderName, senderEmail, fields, json }: Message) {
  const { web3formsKey, formspreeEndpoint } = SUBMISSION_CONFIG;
  const content = { ...fields, json_payload: JSON.stringify(json, null, 2) };
  const body = web3formsKey
    ? { access_key: web3formsKey, subject, from_name: senderName, replyto: senderEmail, ...content }
    : { _subject: subject, email: senderEmail, name: senderName, ...content };
  let response: Response;
  try {
    response = await fetch(web3formsKey ? 'https://api.web3forms.com/submit' : formspreeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error(NO_ANSWER);
  }
  const answer = (await response.json().catch(() => null)) as { success?: boolean; ok?: boolean; next?: string } | null;
  // Both services say in their answer that they took it. A web page instead, such as a captcha, means that nothing was taken.
  if (!response.ok || !answer || !(web3formsKey ? answer.success : answer.ok || answer.next)) {
    throw new Error('It was not sent, because the mail service refused it.');
  }
}

type Outcome =
  | { kind: 'sent' }
  | { kind: 'failed'; text: string }
  | { kind: 'email' }
  | { kind: 'copied' }
  | { kind: 'not-copied'; message: string };

interface SubmissionOptions {
  /** Read when a button is pressed. */
  message: () => Message;
  /** Filled in only by programs that send spam. */
  trap: string;
  onSent: () => void;
}

export function useSubmission({ message, trap, onSent }: SubmissionOptions) {
  const [submitting, setSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const hasEmail = SUBMISSION_CONFIG.ownerEmail !== '';
  const way: 'send' | 'email' | 'copy' = hasAutomatedEndpoint() ? 'send' : hasEmail ? 'email' : 'copy';

  const copy = async () => {
    const { json, ...rest } = message();
    const text = `${rest.subject}\n\n${messageText({ json, ...rest })}\n\n${JSON.stringify(json, null, 2)}`;
    try {
      await navigator.clipboard.writeText(text);
      setOutcome({ kind: 'copied' });
    } catch {
      setOutcome({ kind: 'not-copied', message: text });
    }
  };

  const openEmail = () => {
    const current = message();
    const link = document.createElement('a');
    link.href = `mailto:${encodeURIComponent(SUBMISSION_CONFIG.ownerEmail)}` +
      `?subject=${encodeURIComponent(current.subject)}&body=${encodeURIComponent(messageText(current))}`;
    link.click();
    setOutcome({ kind: 'email' });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (way === 'copy') return copy();
    if (way === 'email') return openEmail();
    setSubmitting(true);
    setOutcome(null);
    try {
      if (trap) throw new Error('It was not sent, because it looked like spam.');
      await send(message());
      setOutcome({ kind: 'sent' });
      onSent();
    } catch (err) {
      setOutcome({ kind: 'failed', text: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  return { way, hasEmail, submitting, outcome, submit, copy, openEmail };
}

type Submission = ReturnType<typeof useSubmission>;

const small =
  'inline-flex items-center gap-1.5 rounded-xl border-2 border-[#17162E] px-4 py-2 text-xs font-extrabold text-[#17162E] shadow-[2px_2px_0px_#17162E]';

/** What happened, and other ways to pass the text on. The form stays filled in. */
export function SubmissionNotice({ submission }: { submission: Submission }) {
  const { way, hasEmail, outcome, copy, openEmail } = submission;
  const failed = outcome?.kind === 'failed';
  const others = outcome && way !== 'copy' && (
    <div className="mt-2.5 flex flex-wrap gap-2.5">
      {failed && hasEmail && (
        <button type="button" onClick={openEmail} className={`${small} bg-[#2EE5B0]`}>
          <Mail className="h-4 w-4" />
          Open in email app
        </button>
      )}
      <button type="button" onClick={copy} className={`${small} bg-[#FFD426]`}>
        <Copy className="h-4 w-4" />
        Copy text
      </button>
    </div>
  );

  if (failed) {
    return (
      <div role="alert" className="rounded-lg border border-[#F5C2C2] bg-[#FDECEC] px-3 py-2 text-xs text-[#B42318] dark:border-[#6E2626] dark:bg-[#3A1919] dark:text-[#FCA5A5]">
        <p className="flex items-center gap-1.5 font-bold"><AlertTriangle className="h-4 w-4" />Sending failed</p>
        <p className="mt-1">{outcome.text} What you wrote is still here. Try again, or use another way.</p>
        {others}
      </div>
    );
  }
  if (!outcome || outcome.kind === 'sent') return null;
  return (
    <div role="alert" className="rounded-lg border border-[#D8DFE9] bg-[#F8F9FC] px-3 py-2 text-xs text-[#101828] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]">
      {outcome.kind === 'email' && (
        <p>Your email app should open now. Nothing is sent until you press Send there.</p>
      )}
      {outcome.kind === 'copied' && <p>Text copied. Nothing has been sent.</p>}
      {outcome.kind === 'not-copied' && (
        <>
          <p>Your browser did not allow copying. Nothing has been sent. Select the text here:</p>
          <textarea readOnly rows={5} aria-label="Text to copy" value={outcome.message} className="mt-1.5 w-full rounded border border-current bg-transparent p-2" />
        </>
      )}
      {others}
    </div>
  );
}

/** Said before anyone starts to write. */
export function CannotSendNotice({ submission: { way } }: { submission: Submission }) {
  if (way !== 'copy') return null;
  return (
    <p className="rounded-lg border border-[#B54708] bg-[#FFF6E5] px-3 py-2 text-xs text-[#7A2E0E] dark:border-[#FACC15] dark:bg-[#2B2410] dark:text-[#FDE68A]">
      This form cannot send messages yet. You can only copy what you write here.
    </p>
  );
}

const BUTTON_ICON = { send: Send, email: Mail, copy: Copy };

/** Says only what the button really does. */
export function SubmitLabel({ submission: { way, submitting }, send: label }: { submission: Submission; send: string }) {
  const Icon = BUTTON_ICON[way];
  const text = { send: submitting ? 'Sending…' : label, email: 'Open in email app', copy: 'Copy text' }[way];
  return <><Icon className="h-3.5 w-3.5" />{text}</>;
}

/** Shown only after the mail service accepted the message. */
export function SentMessage({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#B6E3C8] bg-[#E9F7EF] p-4 text-sm text-[#157347] dark:border-[#1E6B53] dark:bg-[#0F3329] dark:text-[#6EE7B7]">
        <div className="flex items-center gap-2 font-bold">
          <CheckCircle2 className="h-5 w-5" />
          {title}
        </div>
        <p className="mt-1 text-xs leading-relaxed">{children}</p>
      </div>
      <div className="flex justify-end pt-2">
        <button
          type="button"
          autoFocus
          onClick={onClose}
          className="rounded-xl border-2 border-[#17162E] bg-[#5B4CE6] px-4 py-2 text-xs font-bold text-white"
        >
          Done
        </button>
      </div>
    </div>
  );
}
