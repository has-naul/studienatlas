import { useEffect, useLayoutEffect } from 'react';
import { readCurrent } from '../utils/savedData';
import { useSavedState } from './useSavedData';

const deviceIsDark = () => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
const applyTheme = (dark: boolean) => document.documentElement.classList.toggle('dark', dark);

/** The theme for the error screen, which only reads the saved choice. */
export function useSavedTheme() {
  useLayoutEffect(() => void applyTheme(readCurrent('dark') ?? deviceIsDark()), []);
}

export function useTheme() {
  const [dark, setDark] = useSavedState<boolean>('dark', deviceIsDark);

  useEffect(() => void applyTheme(dark), [dark]);

  return { dark, toggleDark: () => setDark((d) => !d) };
}
