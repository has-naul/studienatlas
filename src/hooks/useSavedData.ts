import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, Dispatch, SetStateAction } from 'react';
import { exportBackupJSON } from '../utils/export';

const STORAGE_PREFIX = 'studienatlas-react:';

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key: string, value: unknown) {
  try {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

/** State that is read from this browser on load and written back on every change. */
export function useSavedState<T>(key: string, fallback: T | (() => T)) {
  const state = useState<T>(() =>
    readLS<T>(key, fallback instanceof Function ? fallback() : fallback)
  );
  const [value] = state;
  useEffect(() => writeLS(key, value), [key, value]);
  return state;
}

interface BackupOptions {
  shortlistIds: string[];
  notes: Record<string, string>;
  setShortlistIds: Dispatch<SetStateAction<string[]>>;
  setNotes: Dispatch<SetStateAction<Record<string, string>>>;
  showToast: (msg: string) => void;
}

export function useBackup({
  shortlistIds,
  notes,
  setShortlistIds,
  setNotes,
  showToast,
}: BackupOptions) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const downloadBackup = () => {
    exportBackupJSON({
      shortlist: shortlistIds,
      notes,
      customPrograms: [],
      editedPrograms: {},
    });
    showToast('Backup JSON downloaded');
  };

  const handleImportBackup = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.shortlist)) setShortlistIds(parsed.shortlist);
        if (parsed.notes && typeof parsed.notes === 'object') setNotes(parsed.notes);
        showToast('Backup restored successfully');
      } catch {
        showToast('Invalid backup JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return { fileInputRef, downloadBackup, handleImportBackup };
}
