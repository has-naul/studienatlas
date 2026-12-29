import { Dialog, buttonClass } from '../../components/Dialog';

/** For a link to a program that is not in the data. */
export function UnknownProgram({ onClose }: { onClose: () => void }) {
  return (
    <Dialog
      title="We could not find this program"
      onClose={onClose}
      actions={
        <button type="button" data-autofocus onClick={onClose} className={buttonClass('main')}>
          Go to the list
        </button>
      }
    >
      <p>The link may be incomplete, or the program is no longer on Studienatlas.</p>
      <p>Try searching for the university or the program name in the list.</p>
    </Dialog>
  );
}
