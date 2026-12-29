import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The buttons. The one marked with data-autofocus gets the focus first. */
  actions: ReactNode;
}

/** A pop-up that keeps the keyboard inside, closes with Escape, and then returns the focus. */
export function Dialog({ title, onClose, children, actions }: DialogProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const panel = panelRef.current!;
    const opener = document.activeElement;
    (panel.querySelector<HTMLElement>('[data-autofocus]') ?? panel).focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeRef.current();
      }
      if (e.key !== 'Tab') return;
      const stops = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), summary, a[href]')];
      const at = stops.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at === -1 || at === stops.length - 1) {
        e.preventDefault();
        stops[e.shiftKey ? stops.length - 1 : 0]?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border-2 border-[#17162E] bg-white p-6 text-[#17162E] shadow-[6px_6px_0px_#17162E] focus:outline-none dark:border-[#3B3870] dark:bg-[#141824] dark:text-[#F8FAFC] dark:shadow-2xl"
      >
        <h2 id={`${id}-title`} className="font-editorial text-2xl font-extrabold">
          {title}
        </h2>
        <div id={`${id}-text`} className="mt-3 space-y-3 text-sm leading-relaxed text-[#545270] dark:text-[#C3CFDF]">
          {children}
        </div>
        <div className="mt-5 flex flex-wrap justify-end gap-2.5">{actions}</div>
      </div>
    </div>
  );
}

const TONES = {
  plain:
    'border-[#D8DFE9] bg-white text-[#101828] hover:bg-[#F8F9FC] dark:border-[#3A465C] dark:bg-[#0F131D] dark:text-[#F8FAFC]',
  main: 'border-[#17162E] bg-[#FFD426] text-[#17162E] hover:bg-[#FFDF5C] dark:border-[#FACC15]',
  danger:
    'border-[#B42318] bg-white text-[#B42318] hover:bg-[#FDECEC] dark:border-[#FCA5A5] dark:bg-[#0F131D] dark:text-[#FCA5A5] dark:hover:bg-[#3A1919]',
};

export const buttonClass = (tone: keyof typeof TONES) =>
  `rounded-lg border-2 px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-45 ${TONES[tone]}`;
