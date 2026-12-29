import { Dialog, buttonClass } from '../../components/Dialog';
import { isRemoved, removedText } from '../shortlist/removed';

interface UnknownProgramProps {
  id: string;
  isSaved: boolean;
  note: string;
  onTakeOff: () => void;
  onClose: () => void;
}

/** For a link to a program that is not in the data. */
export function UnknownProgram({ id, isSaved, note, onTakeOff, onClose }: UnknownProgramProps) {
  const removed = isRemoved(id);
  return (
    <Dialog
      title={removed ? 'This program was removed' : 'We could not find this program'}
      onClose={onClose}
      actions={
        <>
          {isSaved && (
            <button type="button" onClick={onTakeOff} className={buttonClass('plain')}>
              Take off my shortlist
            </button>
          )}
          <button type="button" data-autofocus onClick={onClose} className={buttonClass('main')}>
            Go to the list
          </button>
        </>
      }
    >
      {removed ? <p>{removedText(id)}</p> : (
        <>
          <p>The link may be incomplete, or the program is no longer on Studienatlas.</p>
          <p>Try searching for the university or the program name in the list.</p>
        </>
      )}
      {note && <p className="whitespace-pre-wrap break-words">Your note: {note}</p>}
    </Dialog>
  );
}
