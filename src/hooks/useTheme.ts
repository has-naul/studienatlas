import { useEffect } from 'react';
import { useSavedState } from './useSavedData';

export function useTheme() {
  const [dark, setDark] = useSavedState<boolean>(
    'dark',
    () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);

  return { dark, toggleDark: () => setDark((d) => !d) };
}
