// T5, second round: two tabs, nearly full storage, odd keys, damaged backups, unsaved work.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { ErrorBoundary, ErrorScreen } from '../src/components/ErrorScreen';
import { useSavedState } from '../src/hooks/useSavedData';
import { downloadBackupFile, parseBackup, planRestore } from '../src/utils/backup';
import { clearSaved, readSaved, writeAllSaved, writeSaved } from '../src/utils/savedData';
import {
  AALEN_ELECTRICAL, AALEN_MARKETING, PREFIX, blobText, button, captureDownloads, nav, openApp,
  rowOf, store, stored,
} from './helpers';

const [A, B] = [AALEN_MARKETING.id, AALEN_ELECTRICAL.id];
const EMPTY_PROFILE = {
  germanGpa: '', ielts: '', hasGre: 'any', maxTuition: '', intake: 'all',
  preferNoNc: false, preferNoVpd: false, eligibleOnly: false,
};
const setRaw = (key: string, raw: string) => localStorage.setItem(PREFIX + key, raw);
const getRaw = (key: string) => localStorage.getItem(PREFIX + key);

// Work that could not be saved is remembered outside the page, so start each test without it.
beforeEach(() => {
  clearSaved();
  localStorage.clear();
});

/** Storage with room for this many characters, counted like a browser does. */
function limitStorage(room: number) {
  const real = Storage.prototype.setItem;
  const used = () => Object.entries(localStorage).reduce((n, [k, v]) => n + k.length + v.length, 0);
  const limit = used() + room;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    const old = this.getItem(k);
    if (used() - (old === null ? 0 : k.length + old.length) + k.length + v.length > limit) {
      throw new DOMException('full', 'QuotaExceededError');
    }
    real.call(this, k, v);
  });
}
function blockStorage() {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
}

describe('two tabs', () => {
  type Notes = Record<string, string>;
  const NONE: Notes = {};
  const NO_IDS: string[] = [];

  /** A tab with its own state. Events from other tabs arrive only when the test sends them. */
  function openTab() {
    const tab = {} as {
      notes: Notes; setNotes: (f: (n: Notes) => Notes) => void;
      ids: string[]; setIds: (f: (n: string[]) => string[]) => void;
      type: (id: string, text: string) => void;
    };
    const Tab = () => {
      [tab.notes, tab.setNotes] = useSavedState<Notes>('notes', NONE);
      [tab.ids, tab.setIds] = useSavedState<string[]>('shortlist', NO_IDS);
      return null;
    };
    render(<StrictMode><Tab /></StrictMode>);
    tab.type = (id, text) => {
      vi.setSystemTime(Date.now() + 50);
      act(() => tab.setNotes((n) => ({ ...n, [id]: text })));
    };
    return tab;
  }
  const deliver = (key = 'notes') =>
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: PREFIX + key })));

  it('keeps newer typing when an older value arrives', () => {
    const tab = openTab();
    tab.type(A, 'Hel');
    const older = getRaw('notes')!;
    tab.type(A, 'Hello');
    setRaw('notes', older);
    deliver();
    expect(tab.notes).toEqual({ [A]: 'Hello' });
    expect(stored('notes')).toEqual({ [A]: 'Hello' });
  });

  it('keeps newer typing in the app, and takes the other notes', async () => {
    const { user } = openApp('/?q=aalen');
    await user.click(button(AALEN_MARKETING.name));
    const box = document.querySelector('textarea')!;
    fireEvent.change(box, { target: { value: 'Hel' } });
    fireEvent.change(box, { target: { value: 'Hello' } });
    store('notes', { [A]: 'Hel', [B]: 'From the other tab' });
    deliver();
    expect(box.value).toBe('Hello');
    expect(stored('notes')).toEqual({ [A]: 'Hello', [B]: 'From the other tab' });
  });

  it('keeps both when each tab changes a different note before it hears of the other', () => {
    const [one, two] = [openTab(), openTab()];
    one.type(A, 'One');
    two.type(B, 'Two');
    expect(stored('notes')).toEqual({ [A]: 'One', [B]: 'Two' });
    deliver();
    for (const tab of [one, two]) expect(tab.notes).toEqual({ [A]: 'One', [B]: 'Two' });
  });

  it('uses the newest text of one note, whichever tab it is from', () => {
    const [one, two] = [openTab(), openTab()];
    one.type(A, 'First');
    two.type(A, 'Second');
    deliver();
    for (const tab of [one, two]) expect(tab.notes).toEqual({ [A]: 'Second' });
    one.type(A, '');
    deliver();
    for (const tab of [one, two]) expect(tab.notes).toEqual({ [A]: '' });
  });

  it('puts typing back that a simultaneous write of the other tab removed', () => {
    const [one, two] = [openTab(), openTab()];
    const [notes, times] = [getRaw('notes'), getRaw('edited:notes')];
    one.type(A, 'One');
    // The second tab read the storage before the first one wrote to it.
    setRaw('notes', notes!);
    if (times === null) localStorage.removeItem(`${PREFIX}edited:notes`);
    two.type(B, 'Two');
    deliver();
    for (const tab of [one, two]) expect(tab.notes).toEqual({ [A]: 'One', [B]: 'Two' });
    expect(stored('notes')).toEqual({ [A]: 'One', [B]: 'Two' });
  });

  it('keeps shortlist changes of both tabs', () => {
    store('shortlist', ['x', 'y']);
    const [one, two] = [openTab(), openTab()];
    act(() => one.setIds((ids) => [...ids, A]));
    act(() => two.setIds((ids) => ids.filter((id) => id !== 'x')));
    deliver('shortlist');
    for (const tab of [one, two]) expect(tab.ids).toEqual(['y', A]);
  });

  it('keeps typing that could not be saved when the other tab saves something', () => {
    const tab = openTab();
    limitStorage(20);
    tab.type(A, 'A long note that does not fit in here');
    expect(stored('notes')).toEqual({});
    setRaw('notes', '{"b":"x"}');
    deliver();
    expect(tab.notes).toEqual({ [A]: 'A long note that does not fit in here', b: 'x' });
  });

  it('deletes in every tab', () => {
    const [one, two] = [openTab(), openTab()];
    one.type(A, 'One');
    two.type(B, 'Two');
    vi.setSystemTime(Date.now() + 50);
    act(() => void clearSaved());
    deliver();
    for (const tab of [one, two]) expect(tab.notes).toEqual({});
    expect(stored('notes')).toEqual({});
  });

  it('does not bring notes back when it hears of the deletion halfway', () => {
    const tab = openTab();
    tab.type(A, 'One');
    vi.setSystemTime(Date.now() + 50);
    // Browsers tell other tabs about each deleted key, one after the other.
    const real = Storage.prototype.removeItem;
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, k) {
      real.call(this, k);
      if (k === `${PREFIX}notes`) deliver();
    });
    act(() => void clearSaved());
    deliver();
    expect(tab.notes).toEqual({});
    expect(stored('notes')).toEqual({});
  });

  it('forgets its own typing when a page that is not open here deleted everything', () => {
    const tab = openTab();
    tab.type(A, 'One');
    localStorage.clear();
    deliver();
    expect(tab.notes).toEqual({});
  });

  it('keeps its notes when the saved ones become unreadable', () => {
    const tab = openTab();
    tab.type(A, 'One');
    setRaw('notes', '{"broken');
    deliver();
    tab.type(B, 'Two');
    expect(stored('notes')).toEqual({ [A]: 'One', [B]: 'Two' });
    expect(getRaw('damaged:notes')).toBe('{"broken');
  });

  it('does not answer an event when there is nothing to add', () => {
    openTab();
    store('notes', { b: 'x', a: 'y' });
    const set = vi.spyOn(Storage.prototype, 'setItem');
    deliver();
    expect(set).not.toHaveBeenCalled();
  });
});

describe('storage that is nearly full', () => {
  const long = 'Weeks of work. '.repeat(20);
  const DAMAGED = JSON.stringify({ [A]: long, [B]: null });

  it.each([0, 10, 60, 200, 310, 330, 350, 400, 1000])(
    'keeps the readable notes with room for %i more characters', (room) => {
      setRaw('notes', DAMAGED);
      limitStorage(room);
      writeSaved('notes', { [A]: long });
      expect(readSaved('notes')).toEqual({ [A]: long });
      writeSaved('notes', { [A]: long, c: long });
      expect(readSaved('notes')![A]).toBe(long);
      // The damaged part is somewhere too: in place, or as a copy.
      expect([getRaw('notes'), getRaw('damaged:notes')]).toContain(DAMAGED);
    }
  );

  it('keeps everything when the browser refuses every write', () => {
    setRaw('notes', DAMAGED);
    setRaw('shortlist', 'bad');
    store('profile', { ...EMPTY_PROFILE, ielts: '7.0' });
    const before = JSON.stringify(localStorage);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    writeSaved('notes', {});
    writeSaved('shortlist', []);
    expect(writeAllSaved({ profile: {}, shortlist: [A], notes: {} })).toBe(false);
    expect(JSON.stringify(localStorage)).toBe(before);
  });

  it.each([0, 20, 100, 300, 500])('undoes a restore that does not fit, with room for %i', (room) => {
    store('shortlist', [A, B, 'x'.repeat(90)]);
    setRaw('notes', DAMAGED);
    const before = { ...localStorage };
    limitStorage(room);
    expect(writeAllSaved({ shortlist: [], notes: { c: 'y'.repeat(2000) } })).toBe(false);
    expect({ ...localStorage }).toEqual(before);
  });

  it('can still shorten a note', () => {
    store('notes', { [A]: long });
    openApp('/?q=aalen');
    limitStorage(0);
    fireEvent.click(button(AALEN_MARKETING.name));
    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'Short' } });
    expect(stored('notes')).toEqual({ [A]: 'Short' });
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('backup files', () => {
  const choose = async (content: object) => {
    const view = openApp('/#shortlist');
    const file = new File([JSON.stringify({ app: 'Studienatlas', formatVersion: 2, ...content })], 'b.json');
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
    return { ...view, dialog: await screen.findByRole('dialog') };
  };
  const inDialog = (name: string) => within(screen.getByRole('dialog')).getByRole('button', { name });

  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty'])(
    'accepts a note with the key %s', async (key) => {
      const notes = JSON.parse(`{"${key}":"Hi"}`);
      const { user, dialog } = await choose({ shortlist: [key], notes });
      expect(dialog.textContent).toContain('adds 1 program and 1 note.');
      await user.click(inDialog('Add to my list'));
      expect(getRaw('notes')).toBe(`{"${key}":"Hi"}`);
      expect(stored('shortlist')).toEqual([key]);
    }
  );

  it('counts a saved note with such a key as lost', () => {
    const backup = parseBackup('{"app":"Studienatlas","notes":{}}');
    if (!('backup' in backup)) throw new Error('unreadable');
    const notes = JSON.parse('{"__proto__":"Mine"}');
    expect(planRestore({ shortlist: [], notes }, backup.backup).lostNotes).toBe(1);
  });

  const MINE = { ...EMPTY_PROFILE, ielts: '6.0', germanGpa: '2.0' };
  it.each<[string, unknown]>([
    ['text', 'x'], ['a list', []], ['only damaged answers', { ielts: 'bad', germanGpa: {} }],
  ])('keeps the profile when the one in the file is %s', async (_, profile) => {
    store('profile', MINE);
    const { user, dialog } = await choose({ shortlist: [A], notes: {}, profile });
    expect(dialog.textContent).toContain('The profile in the file is damaged. Replace keeps yours.');
    expect(dialog.textContent).not.toContain('It also replaces');
    await user.click(inDialog('Replace'));
    expect(stored('shortlist')).toEqual([A]);
    expect(stored('profile')).toEqual(MINE);
  });

  it('keeps the current answer where the one in the file is damaged', async () => {
    store('profile', MINE);
    const { user, dialog } = await choose({
      shortlist: [A], notes: {}, profile: { ...EMPTY_PROFILE, ielts: '7.5', germanGpa: 'bad' },
    });
    expect(dialog.textContent).toContain('Replace keeps your current answers for them.');
    await user.click(inDialog('Replace'));
    expect(stored('profile')).toEqual({ ...EMPTY_PROFILE, ielts: '7.5', germanGpa: '2.0' });
  });

  it('keeps the shortlist when no program in the file can be read', async () => {
    store('shortlist', [A, B]);
    const { user, dialog } = await choose({ shortlist: [null, {}], notes: { [A]: 'Hi' }, applicantGroup: 7 });
    expect(dialog.textContent)
      .toContain('The shortlist and applicant group in the file are damaged. Replace keeps yours.');
    expect(dialog.textContent).toContain('No saved program or note is deleted.');
    await user.click(inDialog('Replace'));
    expect(stored('shortlist')).toEqual([A, B]);
    expect(stored('notes')).toEqual({ [A]: 'Hi' });
  });
});

describe('work that is not saved', () => {
  const chooseIelts = (value: string) => {
    const select = [...document.querySelectorAll<HTMLSelectElement>('main select')]
      .find((s) => [...s.options].some((o) => o.value === '7.5'))!;
    fireEvent.change(select, { target: { value } });
  };

  it('is in the backup, with the profile and the group', async () => {
    const files = captureDownloads();
    blockStorage();
    openApp('/#shortlist');
    chooseIelts('7.5');
    fireEvent.click(button('Backup JSON'));
    const file = JSON.parse(await blobText(files[0].blob));
    expect(file.profile).toEqual({ ...EMPTY_PROFILE, ielts: '7.5' });
    expect(file.applicantGroup).toBe('non_eu');
  });

  it('is in the backup from the error screen, which warns before a reload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const quiet = (e: Event) => e.preventDefault();
    window.addEventListener('error', quiet);
    const files = captureDownloads();
    blockStorage();
    const Page = ({ broken = false }) => {
      if (broken) throw new Error('Test fault');
      return <App />;
    };
    window.history.replaceState(null, '', '/?q=aalen');
    const { rerender } = render(<ErrorBoundary><Page /></ErrorBoundary>);
    fireEvent.click(within(rowOf(AALEN_MARKETING.name)).getByRole('button', { name: 'Shortlist' }));
    rerender(<ErrorBoundary><Page broken /></ErrorBoundary>);
    window.removeEventListener('error', quiet);
    expect(screen.getByRole('alert').textContent).toContain('Some of your changes are not saved');
    fireEvent.click(button('Download my saved data'));
    expect(JSON.parse(await blobText(files[0].blob)).shortlist).toEqual([A]);
  });

  it('stays when a backup is added', async () => {
    openApp('/#shortlist');
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
      if (k.includes('profile')) throw new DOMException('full', 'QuotaExceededError');
      real.call(this, k, v);
    });
    chooseIelts('7.5');
    const file = new File([JSON.stringify({ app: 'Studienatlas', shortlist: [A], notes: {} })], 'b.json');
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Add to my list' }));
    expect(nav('Shortlist').textContent).toBe('Shortlist1');
    const files = captureDownloads();
    downloadBackupFile();
    expect(JSON.parse(await blobText(files[0].blob)).profile.ielts).toBe('7.5');
  });
});

describe('error screen in dark mode', () => {
  const isDark = () => document.documentElement.classList.contains('dark');

  it.each([[true, true], [false, false]])('follows the saved choice %s', (dark, expected) => {
    store('dark', dark);
    document.documentElement.classList.toggle('dark', !dark);
    render(<ErrorScreen error="x" />);
    expect(isDark()).toBe(expected);
  });

  it('follows the device when nothing is saved, and saves nothing', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<ErrorScreen error="x" />);
    expect(isDark()).toBe(true);
    expect(localStorage).toHaveLength(0);
    vi.unstubAllGlobals();
  });
});
