import { useMemo, useState } from 'react';
import { recordById } from '../utils/programs';
import { useSavedState } from './useSavedData';

/** Shortlisted programs, the notes on them, and the selection for comparison. */
export function useShortlist(showToast: (msg: string) => void) {
  const [shortlistIds, setShortlistIds] = useSavedState<string[]>('shortlist', []);
  const [notes, setNotes] = useSavedState<Record<string, string>>('notes', {});
  const [chosenIds, setCompareIds] = useState<Set<string>>(new Set());

  const shortlistSet = useMemo(
    () => new Set(shortlistIds.filter((id) => recordById.has(id))),
    [shortlistIds]
  );
  // Programs that left the data stay saved until the student takes them off. They are not counted.
  const missingIds = useMemo(() => shortlistIds.filter((id) => !recordById.has(id)), [shortlistIds]);
  // A restore or a deletion can take programs out of the shortlist.
  const compareIds = useMemo(
    () => new Set([...chosenIds].filter((id) => shortlistSet.has(id))),
    [chosenIds, shortlistSet]
  );

  const toggleShortlist = (id: string) => {
    setShortlistIds((prev) => {
      const exists = prev.includes(id);
      if (exists) {
        setCompareIds((c) => {
          const next = new Set(c);
          next.delete(id);
          return next;
        });
        showToast('Removed from shortlist');
        return prev.filter((x) => x !== id);
      }
      showToast('Added to shortlist');
      return [...prev, id];
    });
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const setNote = (id: string, text: string) => setNotes((prev) => ({ ...prev, [id]: text }));
  /** Safe for any id, also one like "constructor" from a damaged file or link. */
  const noteOf = (id: string) => (Object.hasOwn(notes, id) ? notes[id] : '');
  const clearCompare = () => setCompareIds(new Set());

  return {
    shortlistIds,
    missingIds,
    shortlistSet,
    toggleShortlist,
    notes,
    noteOf,
    setNote,
    compareIds,
    toggleCompare,
    clearCompare,
  };
}
