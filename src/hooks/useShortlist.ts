import { useMemo, useState } from 'react';
import { useSavedState } from './useSavedData';

/** Shortlisted programs, the notes on them, and the selection for comparison. */
export function useShortlist(showToast: (msg: string) => void) {
  const [shortlistIds, setShortlistIds] = useSavedState<string[]>('shortlist', []);
  const [notes, setNotes] = useSavedState<Record<string, string>>('notes', {});
  const [compareIds, setCompareIds] = useState<Set<string>>(new Set());

  const shortlistSet = useMemo(() => new Set(shortlistIds), [shortlistIds]);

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
  const clearCompare = () => setCompareIds(new Set());

  return {
    shortlistIds,
    setShortlistIds,
    shortlistSet,
    toggleShortlist,
    notes,
    setNotes,
    setNote,
    compareIds,
    toggleCompare,
    clearCompare,
  };
}
