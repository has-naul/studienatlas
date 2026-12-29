import { useEffect, useRef, useState } from 'react';
import type { BackupControls } from '../hooks/useSavedData';
import { PROBLEM_EVENT, type SavedDataProblem } from '../utils/savedData';
import { ClearDataDialog } from './ClearDataDialog';
import { buttonClass } from './Dialog';
import { RestoreDialog } from './RestoreDialog';

const MESSAGES: Record<SavedDataProblem, string> = {
  damaged:
    'Part of your saved data was damaged and could not be read. The rest is loaded. We kept a copy of the damaged part.',
  'not-saved':
    'Your browser is not saving your changes, because its storage is full or blocked. Download a backup before you close this page.',
};

/** The warning about saved data, and the dialogs to restore a backup or clear everything. */
export function SavedDataPanel({ backup }: { backup: BackupControls }) {
  const [problem, setProblem] = useState<SavedDataProblem | null>(null);
  const closed = useRef(new Map<SavedDataProblem, number>());

  useEffect(() => {
    const onProblem = (e: Event) => {
      const next = (e as CustomEvent<SavedDataProblem>).detail;
      // Every change that is not saved reports again. Once closed, that message rests for two minutes.
      const closedAt = closed.current.get(next);
      if (closedAt !== undefined && (next !== 'not-saved' || Date.now() - closedAt < 120_000)) return;
      // Work that is not being saved is the more urgent of the two.
      setProblem((now) => (now === 'not-saved' ? now : next));
    };
    window.addEventListener(PROBLEM_EVENT, onProblem);
    return () => window.removeEventListener(PROBLEM_EVENT, onProblem);
  }, []);

  const close = () => {
    if (problem) closed.current.set(problem, Date.now());
    setProblem(null);
  };

  return (
    <>
      {problem && (
        <div
          role="alert"
          className="no-print mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#B54708] bg-[#FFF6E5] px-4 py-3 text-sm text-[#7A2E0E] sm:mx-6 lg:mx-8 dark:border-[#FACC15] dark:bg-[#2B2410] dark:text-[#FDE68A]"
        >
          <p className="min-w-0 flex-1 basis-64">{MESSAGES[problem]}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={backup.downloadBackup} className={buttonClass('plain')}>
              Download backup
            </button>
            <button type="button" onClick={close} className={buttonClass('plain')}>
              Close message
            </button>
          </div>
        </div>
      )}
      {backup.chosenFile && (
        <RestoreDialog
          file={backup.chosenFile}
          current={backup.current}
          onRestore={backup.restore}
          onCancel={backup.cancelRestore}
        />
      )}
      {backup.clearOpen && (
        <ClearDataDialog
          current={backup.current}
          onDownload={backup.downloadBackup}
          onConfirm={backup.clear}
          onCancel={backup.cancelClear}
        />
      )}
    </>
  );
}
