import { amount, countNotes, type SavedWork } from '../utils/backup';
import { readDamaged } from '../utils/savedData';
import { buttonClass, Dialog } from './Dialog';

interface ClearDataDialogProps {
  current: SavedWork;
  onDownload: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ClearDataDialog({ current, onDownload, onConfirm, onCancel }: ClearDataDialogProps) {
  return (
    <Dialog
      title="Clear my data?"
      onClose={onCancel}
      actions={
        <>
          <button type="button" data-autofocus onClick={onCancel} className={buttonClass('plain')}>
            Cancel
          </button>
          <button type="button" onClick={onDownload} className={buttonClass('plain')}>
            Download backup
          </button>
          <button type="button" onClick={onConfirm} className={buttonClass('danger')}>
            Clear my data
          </button>
        </>
      }
    >
      <p>This deletes everything that Studienatlas saved in this browser:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>your shortlist ({amount(current.shortlist.length, 'program')})</li>
        <li>your notes ({amount(countNotes(current.notes), 'note')})</li>
        <li>your profile and applicant group</li>
        <li>your settings: dark mode, hidden columns and programs per page</li>
        {Object.keys(readDamaged()).length > 0 && <li>copies of damaged data</li>}
      </ul>
      <p>
        You cannot undo this. Files that you downloaded are not deleted. If you want to keep your
        list, download a backup first.
      </p>
    </Dialog>
  );
}
