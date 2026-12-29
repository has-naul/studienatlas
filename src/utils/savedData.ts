import type { ToggleableColumnId } from '../features/explorer/ProgramTable';
import type { StudentProfile } from '../types';
import { currentId } from './currentId';

// Everything the site saves in this browser. All reads and writes go through this file.
// It must not import the program data: the error screen needs it when that data fails.

export const STORAGE_PREFIX = 'studienatlas-react:';
const DAMAGED = 'damaged:';
const DAMAGED_SLOTS = ['', ':2', ':3'];

// When each part of a value was last changed, so that two open tabs can agree on the newest.
const EDITED = 'edited:';

/** Tells the page to read its saved data again. The detail lists the keys. */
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
  if (typeof x === 'number') return Number.isSafeInteger(x) ? currentId(String(x)) : null;
  if (typeof x !== 'string') return null;
  const id = x.trim();
  return id && id.length <= MAX_ID_LENGTH ? currentId(id) : null;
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
  const value = new Map<string, string>();
  for (const [id, text] of good) {
    // Notes on two entries that became one are both kept.
    const first = value.get(id) ?? '';
    if (!first.trim()) value.set(id, text);
    else if (text.trim() && first !== text) value.set(id, `${first}\n\n${text}`);
  }
  return { value: Object.fromEntries(value), skipped: all.length - good.length };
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

/** When each part of a value was last changed. '' stands for all parts. */
export type EditTimes = Map<string, number>;

export function readEditTimes(key: SavedKey): EditTimes {
  try {
    const saved: unknown = JSON.parse(getRaw(EDITED + key) ?? '{}');
    if (!isObject(saved)) return new Map();
    return new Map(Object.entries(saved).filter((e): e is [string, number] => Number.isFinite(e[1])));
  } catch {
    return new Map();
  }
}

const timeOf = (times: EditTimes, id: string) => Math.max(times.get(id) ?? 0, times.get('') ?? 0);

/** Notes by program, answers by field, lists by entry. Any other value is one part. */
function partsOf(value: unknown): Map<string, unknown> {
  if (value === undefined) return new Map();
  if (Array.isArray(value)) return new Map(value.map((id) => [String(id), true]));
  return new Map(isObject(value) ? Object.entries(value) : [['', value]]);
}

/** Notes the time for every part that differs between two values. */
export function markEdits(times: EditTimes, known: EditTimes, before: unknown, after: unknown) {
  const [old, now] = [partsOf(before), partsOf(after)];
  for (const id of new Set([...old.keys(), ...now.keys()])) {
    if (old.has(id) && now.has(id) && old.get(id) === now.get(id)) continue;
    // Later than any time known, even if the clock was changed. The fraction avoids a draw
    // between two tabs.
    const last = Math.max(timeOf(times, id), timeOf(known, id));
    times.set(id, Math.max(Date.now(), last + 1) + Math.random());
  }
}

/**
 * Puts this tab's changes on top of the saved value, except where the saved one is newer.
 * Changes that are out of date are removed from `mine`. Returns the times for the result.
 */
export function mergeEdits<T>(mine: { value: T; times: EditTimes }, saved: T, savedTimes: EditTimes) {
  const own = partsOf(mine.value);
  const parts = partsOf(saved);
  const times = new Map(savedTimes);
  for (const [id, time] of mine.times) {
    if (time < timeOf(savedTimes, id)) {
      mine.times.delete(id);
      continue;
    }
    times.set(id, time);
    if (own.has(id)) parts.set(id, own.get(id));
    else parts.delete(id);
  }
  const value = Array.isArray(saved)
    ? [...parts.keys()]
    : isObject(saved) ? Object.fromEntries(parts) : parts.get('');
  return { value: value as T, times };
}

/** False when the browser blocks reading, or when nothing under the key can be understood. */
export function canRead(key: SavedKey): boolean {
  try {
    const s = storage();
    if (!s) return false;
    const { value, skipped } = clean(key, s.getItem(STORAGE_PREFIX + key));
    return value !== undefined || skipped === 0;
  } catch {
    return false;
  }
}

type SetRaw = (name: string, raw: string | null) => boolean;

/** Runs writes that belong together. If one fails, everything is put back as it was. */
function allOrNothing(write: (set: SetRaw) => boolean): boolean {
  const before = new Map<string, string | null>();
  const set: SetRaw = (name, raw) => {
    const now = getRaw(name);
    if (!before.has(name)) before.set(name, now);
    if (now === raw) return true;
    return raw === null ? removeRaw(name) : setRaw(name, raw);
  };
  if (write(set)) return true;
  // Twice, because one value may only fit again after another one has shrunk. Nothing is removed
  // to make room: if the browser refuses to write, what is there now must stay.
  for (let round = 0; round < 2; round++) for (const [name, raw] of before) set(name, raw);
  return false;
}

/** Copies damaged content to a key of its own. */
function keepDamaged(key: SavedKey, raw: string, set: SetRaw): boolean {
  const free = DAMAGED_SLOTS.map((slot) => DAMAGED + key + slot).find((name) => {
    const copy = getRaw(name);
    return copy === null || copy === raw;
  });
  const name = free ?? DAMAGED + key + DAMAGED_SLOTS[DAMAGED_SLOTS.length - 1];
  if (set(name, raw)) return true;
  // There may be no room for both. Move it instead, but only if no part of it can be read and
  // the browser still accepts writes, so that it can be put back.
  if (clean(key, raw).value !== undefined || !setRaw(key, raw)) return false;
  return set(key, null) && set(name, raw);
}

type WriteResult = 'saved' | 'damaged' | 'not-saved';

/** Writes a value with its times. Damaged content is never overwritten before a copy is kept. */
function put(key: SavedKey, value: unknown, times: EditTimes, set: SetRaw): WriteResult {
  const next = JSON.stringify(value);
  const raw = getRaw(key);
  const damaged = raw !== null && raw !== next && clean(key, raw).skipped > 0;
  if (damaged && !keepDamaged(key, raw, set)) return 'not-saved';
  const setTimes = () =>
    times.size === 0 || set(EDITED + key, JSON.stringify(Object.fromEntries(times)));
  // The times go first, so that no other tab sees the new value with old times. If there is no
  // room for them, a shorter value may make it.
  const saved = setTimes() ? set(key, next) : set(key, next) && setTimes();
  if (!saved) return 'not-saved';
  return damaged ? 'damaged' : 'saved';
}

/** The newest values that the browser did not save. The backup needs them. */
const unsaved = new Map<SavedKey, unknown>();
export const hasUnsaved = () => unsaved.size > 0;

/** The newest value under a key, also when the browser could not save it. */
export function readCurrent<K extends SavedKey>(key: K): SavedValues[K] | undefined {
  return unsaved.has(key) ? (unsaved.get(key) as SavedValues[K]) : readSaved(key);
}

/** Saves a value. If that fails, what was saved before stays as it was. */
export function writeSaved(key: SavedKey, value: unknown, times: EditTimes = new Map()): boolean {
  let result: WriteResult = 'saved';
  const saved = allOrNothing((set) => (result = put(key, value, times, set)) !== 'not-saved');
  if (saved) unsaved.delete(key);
  else unsaved.set(key, value);
  if (result !== 'saved') report(result);
  return saved;
}

function reload(keys: SavedKey[]) {
  for (const key of keys) unsaved.delete(key);
  window.dispatchEvent(new CustomEvent(RELOAD_EVENT, { detail: keys }));
}

/** Saves several values, or none of them if one cannot be saved. */
export function writeAllSaved(values: { [K in SavedKey]?: SavedValues[K] }): boolean {
  const keys = SAVED_KEYS.filter((key) => values[key] !== undefined);
  const results: WriteResult[] = [];
  const saved = allOrNothing((set) =>
    keys.every((key) => {
      const times = readEditTimes(key);
      markEdits(times, times, readSaved(key), values[key]);
      results.push(put(key, values[key], times, set));
      return results[results.length - 1] !== 'not-saved';
    })
  );
  if (!saved) report('not-saved');
  else if (results.includes('damaged')) report('damaged');
  if (saved) reload(keys);
  return saved;
}

/** Deletes everything this site saved, and nothing else. */
export function clearSaved(): boolean {
  // The times go first. Another tab that hears of a deleted value while its times are still there
  // would take it for a mistake and put it back.
  const isTime = (name: string) => name.startsWith(EDITED);
  const names = savedNames().sort((a, b) => Number(isTime(b)) - Number(isTime(a)));
  const done = storage() !== null && names.map(removeRaw).every(Boolean);
  reload(SAVED_KEYS);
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
