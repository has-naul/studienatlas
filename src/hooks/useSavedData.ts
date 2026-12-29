import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, SetStateAction } from 'react';
import {
  MAX_BACKUP_BYTES, amount, downloadBackupFile, parseBackup, planRestore, type ParsedBackup,
} from '../utils/backup';
import {
  RELOAD_EVENT, STORAGE_PREFIX, canRead, clearSaved, markEdits, mergeEdits, readCurrent,
  readEditTimes, readSaved, writeAllSaved, writeSaved, type EditTimes, type Notes, type SavedKey,
} from '../utils/savedData';

function load<T>(key: SavedKey, fallback: T | (() => T)): T {
  const standard = fallback instanceof Function ? fallback() : fallback;
  const saved = readSaved(key) as T | undefined;
  if (saved === undefined) return standard;
  const isObject = typeof saved === 'object' && saved !== null && !Array.isArray(saved);
  return isObject ? { ...standard, ...saved } : saved;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * State that is read from this browser on load and written back on every change.
 * It also follows changes made by a restore, by "Clear my data", or in another tab.
 * When two tabs change the same data, the newest change of each part stays.
 */
export function useSavedState<T>(key: SavedKey, fallback: T | (() => T)) {
  const [value, setValue] = useState<T>(() => load(key, fallback));
  // `times` holds only the changes made in this tab.
  const latest = useRef({ value, times: new Map() as EditTimes, saved: false });
  const fallbackRef = useRef(fallback);
  fallbackRef.current = fallback;

  const show = useCallback((next: T) => {
    if (same(latest.current.value, next)) return;
    latest.current.value = next;
    setValue(next);
  }, []);

  /** Brings this tab and the saved data together, after a change here or in another tab. */
  const sync = useCallback((change?: { to: T }) => {
    const mine = latest.current;
    const savedTimes = readEditTimes(key);
    // Another tab deleted everything.
    if (mine.saved && savedTimes.size === 0 && canRead(key)) mine.times.clear();
    const edited = { value: change ? change.to : mine.value, times: mine.times };
    if (change) markEdits(mine.times, savedTimes, mine.value, change.to);
    const found = canRead(key) ? load(key, fallbackRef.current) : edited.value;
    const merged = mergeEdits(edited, found, savedTimes);
    show(merged.value);
    // Without a change here, write only if another tab removed something newer.
    if (change || !same(merged.value, found)) {
      mine.saved = writeSaved(key, merged.value, merged.times) && merged.times.size > 0;
    }
  }, [key, show]);

  const update = useCallback((action: SetStateAction<T>) => {
    const before = latest.current.value;
    sync({ to: action instanceof Function ? action(before) : action });
  }, [sync]);

  useEffect(() => {
    sync({ to: latest.current.value }); // repairs what is saved

    const onReload = (e: Event) => {
      if (!(e as CustomEvent<SavedKey[]>).detail.includes(key)) return;
      latest.current.times.clear();
      show(load(key, fallbackRef.current));
      const times = readEditTimes(key);
      // After "Clear my data", older changes in other tabs must not come back.
      if (times.size === 0) times.set('', Date.now());
      latest.current.saved = writeSaved(key, latest.current.value, times);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === STORAGE_PREFIX + key) sync();
    };
    // A page that comes back with the Back button has missed the changes of other tabs.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) sync();
    };
    window.addEventListener(RELOAD_EVENT, onReload);
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener(RELOAD_EVENT, onReload);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [key, show, sync]);

  return [value, update] as const;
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
      mode === 'add'
        ? plan.added
        : {
            shortlist,
            notes: fileNotes,
            // An answer that is missing or damaged in the file keeps its current value.
            profile: profile && { ...readCurrent('profile'), ...profile },
            applicantGroup,
          }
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
