import type { StudentProfile } from '../types';
import { triggerDownload } from './download';
import {
  cleanApplicantGroup, cleanNotes, cleanProfile, cleanShortlist, readCurrent, readDamaged,
  type ApplicantGroup, type Cleaned, type Notes,
} from './savedData';

// Files from v1.0.0 have no format version and hold only the shortlist and the notes.
const FORMAT_VERSION = 2;
// Well above what a browser can save, even with copies of damaged data in the file.
export const MAX_BACKUP_BYTES = 50_000_000;

/** What the student has saved: the part of the data that a backup can add to or replace. */
export interface SavedWork {
  shortlist: string[];
  notes: Notes;
}

/** A checked backup file. A part that the file does not have, or that is unreadable, is missing. */
export interface Backup {
  exportedAt: Date | null;
  shortlist?: string[];
  notes?: Notes;
  profile?: Partial<StudentProfile>;
  applicantGroup?: ApplicantGroup;
  /** Damaged parts that were left out. */
  skipped: number;
  /** The parts that the file has, but that are unreadable. */
  unreadable?: string[];
  /** The profile is there, but some of its answers are unreadable. */
  profileGaps?: boolean;
}

export type ParsedBackup = { backup: Backup } | { error: string };

// A key in a file can be anything, also the name of something that every object has.
const noteOf = (notes: Notes, id: string) => (Object.hasOwn(notes, id) ? notes[id] : undefined);
export const hasText = (note: string | undefined) => Boolean(note?.trim());
export const countNotes = (notes: Notes = {}) => Object.values(notes).filter(hasText).length;

export const readSavedWork = (): SavedWork => ({
  shortlist: readCurrent('shortlist') ?? [],
  notes: readCurrent('notes') ?? {},
});

/** Downloads the given work together with the current profile and group, saved or not. */
export function downloadBackupFile(work: SavedWork = readSavedWork()) {
  const damaged = readDamaged();
  const json = JSON.stringify(
    {
      app: 'Studienatlas',
      formatVersion: FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      ...work,
      profile: readCurrent('profile'),
      applicantGroup: readCurrent('applicantGroup'),
      damaged: Object.keys(damaged).length > 0 ? damaged : undefined,
    },
    null,
    2
  );
  triggerDownload(
    new Blob([json], { type: 'application/json;charset=utf-8' }),
    'studienatlas-backup.json'
  );
}

export function parseBackup(text: string): ParsedBackup {
  let file: Record<string, unknown> | null;
  try {
    file = JSON.parse(text);
  } catch {
    return { error: 'This file is damaged, or it is not a backup file.' };
  }
  if (typeof file !== 'object' || file?.app !== 'Studienatlas') {
    return { error: 'This file is not a Studienatlas backup.' };
  }
  const version = file.formatVersion ?? 1;
  if (typeof version === 'number' && version > FORMAT_VERSION) {
    return {
      error: 'This backup was made with a newer version of Studienatlas. Reload the page and try again.',
    };
  }

  let skipped = 0;
  const unreadable: string[] = [];
  const part = <T>(name: string, value: unknown, clean: (x: unknown) => Cleaned<T>): T | undefined => {
    if (value === undefined || value === null) return undefined;
    const result = clean(value);
    skipped += result.skipped;
    // When every entry is damaged, what is left looks empty. It must not replace good data.
    const nothingLeft =
      result.value === undefined ||
      (typeof result.value === 'object' && Object.keys(result.value as object).length === 0);
    if (result.skipped === 0 || !nothingLeft) return result.value;
    unreadable.push(name);
    return undefined;
  };
  const shortlist = part('shortlist', file.shortlist, cleanShortlist);
  const notes = part('notes', file.notes, cleanNotes);
  const beforeProfile = skipped;
  const profile = part('profile', file.profile, cleanProfile);
  const profileGaps = profile !== undefined && skipped > beforeProfile;
  const applicantGroup = part('applicant group', file.applicantGroup, cleanApplicantGroup);
  if (!shortlist && !notes) {
    return { error: 'This backup is damaged. It has no list and no notes that we can read.' };
  }
  const date = typeof file.exportedAt === 'string' ? new Date(file.exportedAt) : null;
  return {
    backup: {
      exportedAt: date && !Number.isNaN(date.getTime()) ? date : null,
      shortlist, notes, profile, applicantGroup, skipped,
      unreadable: unreadable.length > 0 ? unreadable : undefined,
      profileGaps: profileGaps || undefined,
    },
  };
}

/** Compares a backup with the current work: what each choice in the restore dialog would do. */
export function planRestore(current: SavedWork, backup: Backup) {
  const inFile = new Set(backup.shortlist);
  const here = new Set(current.shortlist);
  const fileNotes = Object.entries(backup.notes ?? {}).filter(([, text]) => hasText(text));
  const newNotes = fileNotes.filter(([id]) => !hasText(noteOf(current.notes, id)));
  const newPrograms = [...inFile].filter((id) => !here.has(id));

  return {
    /** The result of "Add to my list". Nothing that is saved now changes. */
    added: {
      shortlist: [...current.shortlist, ...newPrograms],
      notes: { ...current.notes, ...Object.fromEntries(newNotes) },
    } satisfies SavedWork,
    newPrograms: newPrograms.length,
    newNotes: newNotes.length,
    /** Notes that differ. Adding keeps the current ones. */
    differentNotes: fileNotes.filter(
      ([id, text]) => hasText(noteOf(current.notes, id)) && noteOf(current.notes, id) !== text
    ).length,
    /** What "Replace" would delete. */
    lostPrograms: backup.shortlist ? current.shortlist.filter((id) => !inFile.has(id)).length : 0,
    lostNotes: backup.notes
      ? Object.entries(current.notes).filter(
          ([id, text]) => hasText(text) && noteOf(backup.notes!, id) !== text
        ).length
      : 0,
  };
}

/** "1 program", "2 programs" */
export const amount = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
