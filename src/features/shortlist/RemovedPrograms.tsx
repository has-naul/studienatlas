import { buttonClass } from '../../components/Dialog';
import { removedText } from './removed';

interface RemovedProgramsProps {
  ids: string[];
  noteOf: (id: string) => string;
  onTakeOff: (id: string) => void;
}

/** Saved programs that are no longer in the data, with the reason and the student's note. */
export function RemovedPrograms({ ids, noteOf, onTakeOff }: RemovedProgramsProps) {
  if (ids.length === 0) return null;
  return (
    <section
      aria-label="Saved programs that are no longer listed"
      className="mb-3 rounded-xl border-2 border-[#B54708] bg-[#FFF6E5] px-4 py-1 text-sm text-[#7A2E0E] dark:border-[#FACC15] dark:bg-[#2B2410] dark:text-[#FDE68A]"
    >
      <ul className="divide-y divide-[#B54708]/30 dark:divide-[#FACC15]/30">
        {ids.map((id) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div className="min-w-0 flex-1 basis-64 break-words">
              <p>{removedText(id)}</p>
              {noteOf(id) && <p className="mt-1 whitespace-pre-wrap">Your note: {noteOf(id)}</p>}
            </div>
            <button
              type="button"
              aria-label={`Take off my shortlist: ${removedText(id).split(' was removed:')[0]}`}
              onClick={() => onTakeOff(id)}
              className={buttonClass('plain')}
            >
              Take off my shortlist
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
