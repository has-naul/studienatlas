import { useEffect, useRef, useState } from 'react';

/**
 * The current moment, renewed at the start of every minute and when the page is looked at again.
 * With `matters`, only a moment for which it returns true causes a new render.
 */
export function useNow(matters: (from: Date, to: Date) => boolean = () => true): Date {
  const [now, setNow] = useState(() => new Date());
  const mattersRef = useRef(matters);
  mattersRef.current = matters;

  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const next = new Date();
      setNow((prev) => (mattersRef.current(prev, next) ? next : prev));
      timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    timer = window.setTimeout(tick, 60_000 - (Date.now() % 60_000));
    // Browsers slow timers down in the background.
    const onVisible = () => document.visibilityState === 'visible' && tick();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  return now;
}
