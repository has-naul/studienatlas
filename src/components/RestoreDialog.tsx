import { useState } from 'react';
import {
  amount, countNotes, planRestore, type ParsedBackup, type SavedWork,
} from '../utils/backup';
import { recordById } from '../utils/programs';
import { buttonClass, Dialog } from './Dialog';

interface RestoreDialogProps {
  file: ParsedBackup;
  current: SavedWork;
  onRestore: (mode: 'add' | 'replace') => boolean;
  onCancel: () => void;
}

const strong = 'font-bold text-[#17162E] dark:text-[#F8FAFC]';

export function RestoreDialog({ file, current, onRestore, onCancel }: RestoreDialogProps) {
  const [failed, setFailed] = useState(false);

  if ('error' in file) {
    return (
      <Dialog
        title="This file cannot be restored"
        onClose={onCancel}
        actions={
          <button type="button" data-autofocus onClick={onCancel} className={buttonClass('plain')}>
            Close
          </button>
        }
      >
        <p>{file.error}</p>
        <p>Nothing was changed. Your saved data is still here.</p>
      </Dialog>
    );
  }

  const { backup } = file;
  const plan = planRestore(current, backup);
  const ids = backup.shortlist ?? [];
  const known = ids.flatMap((id) => recordById.get(id) ?? []);
  const missing = ids.length - known.length;
  const noteCount = countNotes(backup.notes);
  const settings = [
    backup.profile && 'your profile',
    backup.applicantGroup && 'your applicant group',
  ].filter(Boolean).join(' and ');
  const unreadable = backup.unreadable ?? [];
  const nothingToAdd = plan.newPrograms === 0 && plan.newNotes === 0;
  const lost = [
    plan.lostPrograms > 0 && amount(plan.lostPrograms, 'saved program'),
    plan.lostNotes > 0 && amount(plan.lostNotes, 'saved note'),
  ].filter(Boolean).join(' and ');
  const run = (mode: 'add' | 'replace') => setFailed(!onRestore(mode));

  return (
    <Dialog
      title="Restore this backup?"
      onClose={onCancel}
      actions={
        <>
          <button type="button" data-autofocus onClick={onCancel} className={buttonClass('plain')}>
            Cancel
          </button>
          <button type="button" onClick={() => run('replace')} className={buttonClass('danger')}>
            Replace
          </button>
          <button
            type="button"
            disabled={nothingToAdd}
            onClick={() => run('add')}
            className={buttonClass('main')}
          >
            Add to my list
          </button>
        </>
      }
    >
      <div>
        <p>
          <strong className={strong}>In the file:</strong> {amount(ids.length, 'program')},{' '}
          {amount(noteCount, 'note')}
          {settings && `, ${settings}`}
          {backup.exportedAt &&
            `. Saved on ${backup.exportedAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`}
          .
        </p>
        <p>
          <strong className={strong}>In this browser now:</strong>{' '}
          {amount(current.shortlist.length, 'program')}, {amount(countNotes(current.notes), 'note')}.
        </p>
      </div>
      {ids.length === 0 && noteCount === 0 && (
        <p className={strong}>This backup is empty. It has no programs and no notes.</p>
      )}
      {known.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold">Show the programs in the file</summary>
          <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5 text-xs">
            {known.map((p) => (
              <li key={p.id}>
                {p.name}, {p.university}
              </li>
            ))}
          </ul>
        </details>
      )}
      {missing > 0 && (
        <p>
          {missing === 1 ? '1 program in the file is' : `${missing} programs in the file are`} not
          on the site now. We keep {missing === 1 ? 'it' : 'them'} and show{' '}
          {missing === 1 ? 'it' : 'them'} again if {missing === 1 ? 'it comes' : 'they come'} back.
        </p>
      )}
      {backup.skipped > 0 && (
        <p>
          {backup.skipped === 1 ? '1 part of the file is' : `${backup.skipped} parts of the file are`}{' '}
          damaged and will be left out.
        </p>
      )}
      <ul className="space-y-2 rounded-xl border border-[#DFDCF0] p-3 dark:border-[#3A465C]">
        <li>
          <strong className={strong}>Add to my list:</strong>{' '}
          {nothingToAdd
            ? 'there is nothing new to add.'
            : `adds ${amount(plan.newPrograms, 'program')} and ${amount(plan.newNotes, 'note')}. Nothing is deleted.`}
          {plan.differentNotes > 0 &&
            ` ${amount(plan.differentNotes, 'note')} in the file ${plan.differentNotes === 1 ? 'is' : 'are'} different from yours. Yours stay.`}
          {!nothingToAdd && settings && ' Your profile and settings do not change.'}
        </li>
        <li>
          <strong className={strong}>Replace:</strong> uses the file instead of what is saved now.{' '}
          {lost ? (
            <strong className="text-[#B42318] dark:text-[#FCA5A5]">
              This deletes {lost}. You cannot undo this.
            </strong>
          ) : (
            'No saved program or note is deleted.'
          )}
          {settings && ` It also replaces ${settings}.`}
          {unreadable.length > 0 &&
            ` The ${new Intl.ListFormat('en-GB').format(unreadable)} in the file ${unreadable.length === 1 && unreadable[0] !== 'notes' ? 'is' : 'are'} damaged. Replace keeps yours.`}
          {backup.profileGaps &&
            ' Some profile answers in the file are damaged. Replace keeps your current answers for them.'}
        </li>
      </ul>
      {failed && (
        <p role="alert" className="font-bold text-[#B42318] dark:text-[#FCA5A5]">
          Your browser could not save this. Its storage is full or blocked. Nothing was changed.
        </p>
      )}
    </Dialog>
  );
}
