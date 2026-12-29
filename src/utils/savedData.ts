import type { ToggleableColumnId } from '../features/explorer/ProgramTable';
import type { StudentProfile } from '../types';

// Everything the site saves in this browser. All reads and writes go through this file.
// It must not import the program data: the error screen needs it when that data fails.

export const STORAGE_PREFIX = 'studienatlas-react:';
const DAMAGED = 'damaged:';
const DAMAGED_SLOTS = ['', ':2', ':3'];

/** Tells the page to read its saved data again. */
export const RELOAD_EVENT = 'studienatlas:reload-saved-data';
/** Reports a problem. The detail is a SavedDataProblem. */
export const PROBLEM_EVENT = 'studienatlas:saved-data-problem';
export type SavedDataProblem = 'damaged' | 'not-saved';

export type ApplicantGroup = 'non_eu' | 'eu';
export type Notes = Record<string, string>;

interface SavedValues {
  shortlist: string[];
  notes: Notes;
  /** Only the fields that could be read. The page fills in the rest. */
  profile: Partial<StudentProfile>;
  applicantGroup: ApplicantGroup;
  hiddenColumns: ToggleableColumnId[];
  pageSize: number;
  dark: boolean;
}
export type SavedKey = keyof SavedValues;

export interface Cleaned<T> {
  /** Missing when nothing could be read. */
  value?: T;
  /** How many parts were damaged and left out. */
  skipped: number;
}

const MAX_ENTRIES = 5000;
const MAX_ID_LENGTH = 100;

// The choices offered in the profile. A new choice must be added here too; a test checks this.
const PROFILE_CHOICES: Record<keyof StudentProfile, readonly (string | boolean)[]> = {
  germanGpa: ['', '1.5', '2.0', '2.3', '2.5', '2.7', '3.0', '3.5'],
  ielts: ['', '5.5', '6.0', '6.5', '7.0', '7.5'],
  hasGre: ['any', 'no', 'yes'],
  maxTuition: ['', '0', '1500', '3000', '6000', '12000'],
  intake: ['all', 'winter', 'summer'],
  preferNoNc: [true, false],
  preferNoVpd: [true, false],
  eligibleOnly: [true, false],
};
const PAGE_SIZES = [20, 25, 30, 50, 100, 0];
const COLUMNS: Record<ToggleableColumnId, true> = {
  eligibility: true, intake: true, deadline: true, route: true, vpd: true, restricted: true,
  ielts: true, gre: true, gpa: true, exam: true, tuition: true, fee: true, qs_the: true,
  actions: true,
};

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

/** Program ids are text, but may have been saved as numbers. */
function cleanId(x: unknown): string | null {
  if (typeof x === 'number') return Number.isSafeInteger(x) ? String(x) : null;
  if (typeof x !== 'string') return null;
  const id = x.trim();
  return id && id.length <= MAX_ID_LENGTH ? id : null;
}

export function cleanShortlist(x: unknown): Cleaned<string[]> {
  if (!Array.isArray(x)) return { skipped: 1 };
  const all = x.map(cleanId);
  const ids = new Set(all.filter((id): id is string => id !== null));
  const value = [...ids].slice(0, MAX_ENTRIES);
  return { value, skipped: all.filter((id) => id === null).length + ids.size - value.length };
}

export function cleanNotes(x: unknown): Cleaned<Notes> {
  if (!isObject(x)) return { skipped: 1 };
  const all = Object.entries(x);
  const good = all.flatMap(([key, text]): [string, string][] => {
    const id = cleanId(key);
    if (id === null || (typeof text !== 'string' && typeof text !== 'number')) return [];
    return [[id, String(text)]];
  }).slice(0, MAX_ENTRIES);
  return { value: Object.fromEntries(good), skipped: all.length - good.length };
}

export function cleanProfile(x: unknown): Cleaned<Partial<StudentProfile>> {
  if (!isObject(x)) return { skipped: 1 };
  const value: Record<string, unknown> = {};
  let skipped = 0;
  for (const [field, choices] of Object.entries(PROFILE_CHOICES)) {
    const saved = x[field];
    if (saved === undefined || saved === null) continue;
    // A score may be saved as a number, or written differently: 2, "2" and "2.0" are the same.
    const isNumber = typeof saved === 'number' || (typeof saved === 'string' && saved.trim() !== '');
    const choice =
      choices.find((c) => c === saved) ??
      (isNumber ? choices.find((c) => typeof c === 'string' && c !== '' && Number(c) === Number(saved)) : undefined);
    if (choice === undefined) skipped++;
    else value[field] = choice;
  }
  return { value: value as Partial<StudentProfile>, skipped };
}

export function cleanApplicantGroup(x: unknown): Cleaned<ApplicantGroup> {
  return x === 'non_eu' || x === 'eu' ? { value: x, skipped: 0 } : { skipped: 1 };
}

const cleaners: { [K in SavedKey]: (x: unknown) => Cleaned<SavedValues[K]> } = {
  shortlist: cleanShortlist,
  notes: cleanNotes,
  profile: cleanProfile,
  applicantGroup: cleanApplicantGroup,
  // A column or page size that the site no longer offers is out of date, not damaged.
  hiddenColumns: (x) => {
    if (!Array.isArray(x)) return { skipped: 1 };
    const names = x.filter((c): c is string => typeof c === 'string');
    const value = [...new Set(names)].filter((c): c is ToggleableColumnId => Object.hasOwn(COLUMNS, c));
    return { value, skipped: x.length - names.length };
  },
  pageSize: (x) => {
    if (typeof x !== 'number') return { skipped: 1 };
    return { value: PAGE_SIZES.includes(x) ? x : undefined, skipped: 0 };
  },
  dark: (x) => (typeof x === 'boolean' ? { value: x, skipped: 0 } : { skipped: 1 }),
};
const SAVED_KEYS = Object.keys(cleaners) as SavedKey[];

function storage(): Storage | null {
  try {
    return window.localStorage ?? null;
  } catch {
    return null; // blocked in the browser settings
  }
}

function getRaw(name: string): string | null {
  try {
    return storage()?.getItem(STORAGE_PREFIX + name) ?? null;
  } catch {
    return null;
  }
}

function setRaw(name: string, raw: string): boolean {
  try {
    const s = storage();
    s?.setItem(STORAGE_PREFIX + name, raw);
    return s !== null;
  } catch {
    return false; // full or blocked
  }
}

function removeRaw(name: string): boolean {
  try {
    const s = storage();
    s?.removeItem(STORAGE_PREFIX + name);
    return s !== null;
  } catch {
    return false;
  }
}

function savedNames(): string[] {
  try {
    const s = storage();
    if (!s) return [];
    return Array.from({ length: s.length }, (_, i) => s.key(i) ?? '')
      .filter((k) => k.startsWith(STORAGE_PREFIX))
      .map((k) => k.slice(STORAGE_PREFIX.length));
  } catch {
    return [];
  }
}

function clean<K extends SavedKey>(key: K, raw: string | null): Cleaned<SavedValues[K]> {
  if (!raw?.trim()) return { skipped: 0 };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { skipped: 1 };
  }
  return parsed === null ? { skipped: 0 } : cleaners[key](parsed);
}

/** The value saved under a key, without its damaged parts, or undefined. */
export function readSaved<K extends SavedKey>(key: K): SavedValues[K] | undefined {
  return clean(key, getRaw(key)).value;
}

function report(problem: SavedDataProblem) {
  window.dispatchEvent(new CustomEvent(PROBLEM_EVENT, { detail: problem }));
}

/** Copies damaged content to a key of its own. */
function keepDamaged(key: SavedKey, raw: string): boolean {
  const free = DAMAGED_SLOTS.map((slot) => DAMAGED + key + slot).find((name) => {
    const copy = getRaw(name);
    return copy === null || copy === raw;
  });
  const name = free ?? DAMAGED + key + DAMAGED_SLOTS[DAMAGED_SLOTS.length - 1];
  if (setRaw(name, raw)) return true;
  // There may be no room for both. Move it instead, and put it back if that fails too.
  removeRaw(key);
  if (setRaw(name, raw)) return true;
  setRaw(key, raw);
  return false;
}

/** Saves a value. Damaged content is never overwritten before a copy of it is kept. */
export function writeSaved(key: SavedKey, value: unknown): boolean {
  const next = JSON.stringify(value);
  const raw = getRaw(key);
  if (raw === next) return true;
  if (raw !== null && clean(key, raw).skipped > 0) {
    if (!keepDamaged(key, raw)) {
      report('not-saved');
      return false;
    }
    report('damaged');
  }
  const saved = setRaw(key, next);
  if (!saved) report('not-saved');
  return saved;
}

/** Saves several values, or none of them if one cannot be saved. */
export function writeAllSaved(values: { [K in SavedKey]?: SavedValues[K] }): boolean {
  const before = new Map<SavedKey, string | null>();
  for (const [key, value] of Object.entries(values) as [SavedKey, unknown][]) {
    if (value === undefined) continue;
    before.set(key, getRaw(key));
    if (writeSaved(key, value)) continue;
    // Free the room first, so that the old values fit again.
    for (const changed of before.keys()) removeRaw(changed);
    for (const [changed, raw] of before) if (raw !== null) setRaw(changed, raw);
    return false;
  }
  window.dispatchEvent(new Event(RELOAD_EVENT));
  return true;
}

/** Deletes everything this site saved, and nothing else. */
export function clearSaved(): boolean {
  const done = storage() !== null && savedNames().map(removeRaw).every(Boolean);
  window.dispatchEvent(new Event(RELOAD_EVENT));
  return done;
}

/** Damaged content as it was found: copies kept earlier, and any that is still in place. */
export function readDamaged(): Record<string, string> {
  const found: Record<string, string> = {};
  for (const name of savedNames()) {
    const raw = getRaw(name);
    if (raw === null) continue;
    if (name.startsWith(DAMAGED)) found[name.slice(DAMAGED.length)] = raw;
  }
  for (const key of SAVED_KEYS) {
    const raw = getRaw(key);
    if (raw === null || clean(key, raw).skipped === 0) continue;
    if (!Object.values(found).includes(raw)) found[`${key}:now`] = raw;
  }
  return found;
}
