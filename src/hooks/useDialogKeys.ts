import { useEffect, useRef, type RefObject } from 'react';

const STOPS = 'button, summary, a[href], input, select, textarea';

/** Tab goes round inside the pop-up. */
export function trapTab(panel: HTMLElement, e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>) {
  if (e.key !== 'Tab') return;
  const stops = [...panel.querySelectorAll<HTMLElement>(STOPS)]
    .filter((el) => !el.matches(':disabled, [tabindex="-1"]'));
  const at = stops.indexOf(document.activeElement as HTMLElement);
  if (e.shiftKey ? at <= 0 : at === -1 || at === stops.length - 1) {
    e.preventDefault();
    stops[e.shiftKey ? stops.length - 1 : 0]?.focus();
  }
}

/** Keeps the keyboard inside a pop-up, closes it with Escape, and then returns the focus. */
export function useDialogKeys(panelRef: RefObject<HTMLElement | null>, onClose: () => void) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const panel = panelRef.current!;
    const opener = document.activeElement;
    (panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel).focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // the details below stay open
        closeRef.current();
      }
      trapTab(panel, e);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      // The row with the button can be gone, for example after a program was taken off the shortlist.
      const target = opener?.isConnected ? opener : document.querySelector('main');
      if (target instanceof HTMLElement) target.focus();
    };
  }, [panelRef]);
}
