import { useCallback, useEffect, useRef, useState } from 'react';
import { addressWith, linkedProgramId } from '../utils/programLink';

/** Marks the history entries that this page added, so that closing can step back over them. */
const OPENED_HERE = { openedHere: true };

/** The program whose details are open, kept in the page address so that Back, Forward and links work. */
export function useProgramLink() {
  const [programId, setProgramId] = useState(linkedProgramId);
  /** True while the browser is still stepping back after a close. */
  const steppingBack = useRef(false);
  /** A program that was opened during that time. */
  const openNext = useRef<string | null>(null);

  const selectProgram = useCallback((id: string | null) => {
    setProgramId(id);
    if (steppingBack.current) {
      openNext.current = id;
    } else if (id) {
      if (linkedProgramId()) window.history.replaceState(window.history.state, '', addressWith(id));
      else window.history.pushState(OPENED_HERE, '', addressWith(id));
    } else if (window.history.state?.openedHere) {
      steppingBack.current = true;
      window.history.back();
    } else {
      window.history.replaceState(null, '', addressWith(null));
    }
  }, []);

  useEffect(() => {
    const onMove = () => {
      const next = openNext.current;
      steppingBack.current = false;
      openNext.current = null;
      if (next) selectProgram(next);
      else setProgramId(linkedProgramId());
    };
    window.addEventListener('popstate', onMove);
    return () => window.removeEventListener('popstate', onMove);
  }, [selectProgram]);

  return [programId, selectProgram] as const;
}
