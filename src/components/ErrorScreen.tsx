import { Component, useState } from 'react';
import type { ReactNode } from 'react';
import { useSavedTheme } from '../hooks/useTheme';
import { downloadBackupFile, readSavedWork } from '../utils/backup';
import { clearSaved, hasUnsaved } from '../utils/savedData';
import { ClearDataDialog } from './ClearDataDialog';
import { buttonClass } from './Dialog';

interface ErrorScreenProps {
  error: unknown;
  onReload?: () => void;
}

// This screen must work when the rest of the site does not. Do not import the program data here.
export function ErrorScreen({ error, onReload = () => window.location.reload() }: ErrorScreenProps) {
  useSavedTheme();
  const [message, setMessage] = useState('');
  const [clearOpen, setClearOpen] = useState(false);

  const download = () => {
    try {
      downloadBackupFile();
      setMessage('Your saved data was downloaded.');
    } catch {
      setMessage('Your browser could not make the file.');
    }
  };
  const clear = () => {
    setClearOpen(false);
    if (!clearSaved()) {
      setMessage(
        'Your browser did not allow this. Delete the data of this site in your browser settings.'
      );
      return;
    }
    // A filter in the address could be the cause too, so start from the plain address.
    window.history.replaceState(null, '', window.location.pathname);
    onReload();
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center px-4 py-10">
      <div
        role="alert"
        className="rounded-2xl border-2 border-[#17162E] bg-white p-6 text-[#17162E] shadow-[6px_6px_0px_#17162E] dark:border-[#3B3870] dark:bg-[#141824] dark:text-[#F8FAFC] dark:shadow-2xl"
      >
        <p className="text-sm font-bold text-[#6F5CEB] dark:text-[#A99BFF]">Studienatlas</p>
        <h1 className="font-editorial mt-1 text-3xl font-extrabold">Something went wrong</h1>
        <div className="mt-3 space-y-2 text-sm leading-relaxed text-[#545270] dark:text-[#C3CFDF]">
          <p>The page could not open. Your saved data has not been deleted.</p>
          {hasUnsaved() && (
            <p className="font-bold">
              Some of your changes are not saved. Download your data before you reload.
            </p>
          )}
          <p>
            First, reload the page. If you see this message again, download your saved data and then
            clear it. The page will start fresh.
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <button type="button" onClick={onReload} className={buttonClass('main')}>
            Reload
          </button>
          <button type="button" onClick={download} className={buttonClass('plain')}>
            Download my saved data
          </button>
          <button type="button" onClick={() => setClearOpen(true)} className={buttonClass('danger')}>
            Clear my data
          </button>
        </div>
        <p role="status" className="mt-3 text-sm font-semibold">
          {message}
        </p>
        <details className="mt-3 text-xs text-[#545270] dark:text-[#9D9BB8]">
          <summary className="cursor-pointer">Technical details</summary>
          <p className="mt-1 break-words">{String(error)}</p>
        </details>
      </div>
      {clearOpen && (
        <ClearDataDialog
          current={readSavedWork()}
          onDownload={download}
          onConfirm={clear}
          onCancel={() => setClearOpen(false)}
        />
      )}
    </main>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
  onReload?: () => void;
}

/** Shows the error screen when anything inside it fails while drawing the page. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean; error: unknown }> {
  state = { failed: false, error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <ErrorScreen error={this.state.error} onReload={this.props.onReload} />;
  }
}
