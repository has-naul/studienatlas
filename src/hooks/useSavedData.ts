import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import {
  MAX_BACKUP_BYTES, amount, downloadBackupFile, parseBackup, planRestore, type ParsedBackup,
} from '../utils/backup';
import {
  RELOAD_EVENT, STORAGE_PREFIX, clearSaved, readSaved, writeAllSaved, writeSaved, type Notes,
  type SavedKey,
} from '../utils/savedData';

function load<T>(key: SavedKey, fallback: T | (() => T)): T {
  const standard = fallback instanceof Function ? fallback() : fallback;
  const saved = readSaved(key) as T | undefined;
  if (saved === undefined) return standard;
  const isObject = typeof saved === 'object' && saved !== null && !Array.isArray(saved);
  return isObject ? { ...standard, ...saved } : saved;
}

/**
 * State that is read from this browser on load and written back on every change.
 * It also follows changes made by a restore, by "Clear my data", or in another tab.
 */
export function useSavedState<T>(key: SavedKey, fallback: T | (() => T)) {
  const state = useState<T>(() => load(key, fallback));
  const [value, setValue] = state;
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;

  useEffect(() => {
    writeSaved(key, value);
  }, [key, value]);

  useEffect(() => {
    const reload = () => {
      const next = load(key, fallbackRef.current);
      setValue((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === STORAGE_PREFIX + key) reload();
    };
    window.addEventListener(RELOAD_EVENT, reload);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(RELOAD_EVENT, reload);
      window.removeEventListener('storage', onStorage);
    };
  }, [key, setValue]);

  return state;
}

interface BackupOptions {
  shortlistIds: string[];
  notes: Notes;
  showToast: (msg: string) => void;
}

/** Backup, restore and "Clear my data". SavedDataPanel shows the dialogs for them. */
export function useBackup({ shortlistIds, notes, showToast }: BackupOptions) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [chosenFile, setChosenFile] = useState<ParsedBackup | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const current = { shortlist: shortlistIds, notes };

  const downloadBackup = () => {
    downloadBackupFile(current);
    showToast('Backup JSON downloaded');
  };

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setChosenFile({ error: 'This file is too large to be a Studienatlas backup.' });
      return;
    }
    const text = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(null);
      reader.readAsText(file);
    });
    setChosenFile(text === null ? { error: 'Your browser could not read this file.' } : parseBackup(text));
  };

  /** Returns false, with nothing changed, if the browser cannot save. */
  const restore = (mode: 'add' | 'replace'): boolean => {
    if (!chosenFile || !('backup' in chosenFile)) return false;
    const { backup } = chosenFile;
    const plan = planRestore(current, backup);
    const { shortlist, notes: fileNotes, profile, applicantGroup } = backup;
    const saved = writeAllSaved(
      mode === 'add' ? plan.added : { shortlist, notes: fileNotes, profile, applicantGroup }
    );
    if (!saved) return false;
    setChosenFile(null);
    showToast(
      mode === 'add'
        ? `Added ${amount(plan.newPrograms, 'program')} and ${amount(plan.newNotes, 'note')}`
        : 'Backup restored'
    );
    return true;
  };

  const clear = () => {
    const done = clearSaved();
    setClearOpen(false);
    showToast(
      done
        ? 'Your data was deleted from this browser'
        : 'Your browser did not allow this. Delete the data of this site in your browser settings.'
    );
  };

  return {
    current,
    fileInputRef,
    downloadBackup,
    handleImportBackup,
    chosenFile,
    restore,
    cancelRestore: () => setChosenFile(null),
    clearOpen,
    askToClear: () => setClearOpen(true),
    cancelClear: () => setClearOpen(false),
    clear,
  };
}

export type BackupControls = ReturnType<typeof useBackup>;
