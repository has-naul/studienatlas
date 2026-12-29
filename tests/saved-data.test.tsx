// T5: saved data that is old, empty or damaged, backup and restore, "Clear my data", and the
// error screen.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary, ErrorScreen } from '../src/components/ErrorScreen';
import { parseBackup, planRestore } from '../src/utils/backup';
import { readDamaged, readSaved, writeSaved, type SavedKey } from '../src/utils/savedData';
import {
  AALEN_ELECTRICAL, AALEN_MARKETING, PREFIX, blobText, button, captureDownloads, count, nav,
  openApp, rowOf, store, stored,
} from './helpers';

const [A, B] = [AALEN_MARKETING.id, AALEN_ELECTRICAL.id];
const KEYS: SavedKey[] = [
  'shortlist', 'notes', 'profile', 'applicantGroup', 'hiddenColumns', 'pageSize', 'dark',
];
const EMPTY_PROFILE = {
  germanGpa: '', ielts: '', hasGre: 'any', maxTuition: '', intake: 'all',
  preferNoNc: false, preferNoVpd: false, eligibleOnly: false,
};
const setRaw = (key: string, raw: string) => localStorage.setItem(PREFIX + key, raw);
const getRaw = (key: string) => localStorage.getItem(PREFIX + key);
const damagedKeys = () => Object.keys(localStorage).filter((k) => k.includes(':damaged:'));

/** Makes the browser refuse to save, as when its storage is full. */
function fillStorage(refuse: (key: string, value: string) => boolean = () => true) {
  const real = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
    if (refuse(k, v)) throw new DOMException('full', 'QuotaExceededError');
    real.call(this, k, v);
  });
}

describe('loading saved data', () => {
  const DAMAGED = [
    '', ' ', 'null', 'not json', '["9129"', '{"a":', 'undefined', 'NaN', 'true', 'false', '0', '-1',
    '1e999', '"text"', '""', '[]', '{}', '[null]', '[[]]', '[{}]', '[1.5,-0,1e30]', '{"a":1}',
    '{"a":null}', '{"a":{}}', '{"length":3}', '{"__proto__":{"x":1}}', '{"__proto__":"x"}',
    '{"ielts":null,"germanGpa":[]}', '{"hasGre":"maybe","preferNoNc":"yes","maxTuition":{}}',
    '["constructor","__proto__"]', JSON.stringify(['9'.repeat(100_000)]),
    JSON.stringify(Array.from({ length: 6000 }, (_, i) => i)),
  ];
  const label = (raw: string) => (raw.length > 60 ? `${raw.slice(0, 12)}… (${raw.length})` : raw);

  it.each(DAMAGED.map((raw) => [label(raw), raw]))('opens when every key holds %s', (_, raw) => {
    for (const key of KEYS) setRaw(key, raw);
    openApp('/#shortlist');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your Shortlisted Programs');
    expect(Array.isArray(stored('shortlist'))).toBe(true);
    expect(Object.keys(stored('profile')).sort()).toEqual(Object.keys(EMPTY_PROFILE).sort());
    expect(([] as unknown[]).concat(stored('pageSize'))[0]).toBeTypeOf('number');
    expect(stored('dark')).toBeTypeOf('boolean');
    cleanup();
    openApp('/#shortlist');
    expect(screen.queryByRole('alert')).toBeNull(); // repaired, so there is no second warning
  });

  it.each<[SavedKey, string, unknown]>([
    ['shortlist', `["${A}",null,{},"","  ",${B},"${A}"]`, [A, B]],
    ['shortlist', JSON.stringify([A, 'x'.repeat(101)]), [A]],
    ['notes', `{"${A}":"Hi","${B}":null,"x":["y"]}`, { [A]: 'Hi' }],
    ['notes', '["Hi"]', {}],
    ['profile', '{"ielts":"6.5","intake":"autumn","preferNoNc":1}', { ...EMPTY_PROFILE, ielts: '6.5' }],
    ['profile', '[]', EMPTY_PROFILE],
    ['hiddenColumns', '["gre",7]', ['gre']],
    ['pageSize', '"50"', 25],
    ['dark', '"yes"', false],
  ])('keeps the good parts of %s %s, and a copy of the rest', (key, raw, expected) => {
    setRaw(key, raw);
    openApp();
    expect(stored(key)).toEqual(expected);
    expect(getRaw(`damaged:${key}`)).toBe(raw);
    expect(damagedKeys()).toHaveLength(1);
    expect(screen.getByRole('alert').textContent).toContain('Part of your saved data was damaged');
    fireEvent.click(button('Close message'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each<[string, SavedKey, string, unknown]>([
    ['a missing field', 'profile', '{"ielts":"7.0"}', { ...EMPTY_PROFILE, ielts: '7.0' }],
    ['no fields', 'profile', '{}', EMPTY_PROFILE],
    ['scores saved as numbers', 'profile', '{"germanGpa":2,"ielts":"7","maxTuition":3000}',
      { ...EMPTY_PROFILE, germanGpa: '2.0', ielts: '7.0', maxTuition: '3000' }],
    ['ids saved as numbers, and repeats', 'shortlist', `[${A},"${A}",${B}]`, [A, B]],
    ['a column that no longer exists', 'hiddenColumns', '["gre","old","gre"]', ['gre']],
    ['a page size that no longer exists', 'pageSize', '15', 25],
    ['nothing', 'shortlist', 'null', []],
  ])('repairs %s without a warning', (_, key, raw, expected) => {
    setRaw(key, raw);
    openApp();
    expect(stored(key)).toEqual(expected);
    expect(damagedKeys()).toEqual([]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reads what v1.0.0 wrote without any change', () => {
    const v1 = {
      dark: 'true',
      shortlist: `["${A}","${B}"]`,
      notes: `{"${A}":"Ask about ECTS","${B}":""}`,
      profile: '{"germanGpa":"2.3","ielts":"6.5","hasGre":"no","maxTuition":"3000","intake":"winter","preferNoNc":true,"preferNoVpd":false,"eligibleOnly":true}',
      pageSize: '0',
      hiddenColumns: '["gre","qs_the"]',
    };
    for (const [key, raw] of Object.entries(v1)) setRaw(key, raw);
    openApp();
    for (const [key, raw] of Object.entries(v1)) expect(getRaw(key)).toBe(raw);
    // The applicant group is new: it starts as non-EU.
    expect(getRaw('applicantGroup')).toBe('"non_eu"');
    expect(Object.keys(localStorage)).toHaveLength(7);
    expect(nav('Shortlist').textContent).toBe('Shortlist2');
  });

  // The saved profile only accepts these choices, so a new choice must be added there as well.
  it('accepts every choice in the profile, every page size and every column', async () => {
    const { user } = openApp();
    const fields = ['germanGpa', 'ielts', 'hasGre', 'maxTuition', 'intake'] as const;
    const selects = [...document.querySelectorAll<HTMLSelectElement>('main select')];
    const size = screen.getByLabelText<HTMLSelectElement>('Programs per page');
    const profileSelects = selects.filter((s) => s !== size).slice(0, fields.length);
    profileSelects.forEach((select, i) => {
      for (const { value } of select.options) {
        fireEvent.change(select, { target: { value } });
        expect(stored('profile')[fields[i]]).toBe(value);
        expect(readSaved('profile')![fields[i]]).toBe(value);
      }
      fireEvent.change(select, { target: { value: select.options[0].value } });
    });
    for (const { value } of size.options) {
      fireEvent.change(size, { target: { value } });
      expect(readSaved('pageSize')).toBe(Number(value));
    }
    fireEvent.change(size, { target: { value: '20' } });
    await user.click(button('Hide / show columns'));
    for (const box of screen.getByText('Visible columns').closest('div')!.parentElement!
      .querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) fireEvent.click(box);
    expect(stored('hiddenColumns').length).toBeGreaterThan(10);
    expect(readSaved('hiddenColumns')).toEqual(stored('hiddenColumns'));
  });

  it('keeps up to three different damaged copies of one key', () => {
    for (const raw of ['bad 1', 'bad 2', 'bad 1', 'bad 3', 'bad 4']) {
      setRaw('shortlist', raw);
      writeSaved('shortlist', []);
    }
    expect(readDamaged()).toEqual({
      shortlist: 'bad 1', 'shortlist:2': 'bad 2', 'shortlist:3': 'bad 4',
    });
  });

  it('opens and warns when the browser blocks saved data', async () => {
    const files = captureDownloads();
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const { user } = openApp('/?q=aalen');
    expect(count()).toBe(4);
    expect(screen.getByRole('alert').textContent).toContain('not saving your changes');
    await user.click(within(rowOf(AALEN_MARKETING.name)).getByRole('button', { name: 'Shortlist' }));
    await user.click(button('Download backup'));
    expect(JSON.parse(await blobText(files[0].blob)).shortlist).toEqual([A]);
    await user.click(button('Close message'));
    await user.click(within(rowOf(AALEN_ELECTRICAL.name)).getByRole('button', { name: 'Shortlist' }));
    expect(nav('Shortlist').textContent).toBe('Shortlist2');
    expect(screen.queryByRole('alert')).toBeNull(); // a closed warning does not come back
  });

  it('opens and warns when storage is full, and leaves saved data alone', async () => {
    store('shortlist', [A]);
    fillStorage();
    const { user } = openApp('/?q=aalen');
    expect(nav('Shortlist').textContent).toBe('Shortlist1');
    await user.click(within(rowOf(AALEN_ELECTRICAL.name)).getByRole('button', { name: 'Shortlist' }));
    expect(nav('Shortlist').textContent).toBe('Shortlist2');
    expect(screen.getByRole('alert').textContent).toContain('storage is full or blocked');
    expect(stored('shortlist')).toEqual([A]);
  });

  it('never overwrites damaged data that it cannot copy', () => {
    setRaw('shortlist', 'bad');
    fillStorage((k) => k.includes('damaged:'));
    openApp();
    expect(getRaw('shortlist')).toBe('bad');
    expect(screen.getByRole('alert').textContent).toContain('not saving your changes');
  });

  it('moves damaged data when there is no room for a second copy', () => {
    setRaw('shortlist', 'bad');
    fillStorage((k) => k.includes('damaged:') && getRaw('shortlist') !== null);
    openApp();
    expect(getRaw('damaged:shortlist')).toBe('bad');
    expect(stored('shortlist')).toEqual([]);
  });

  it('follows a change made in another tab', () => {
    openApp();
    store('shortlist', [A, B]);
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: `${PREFIX}shortlist` })));
    expect(nav('Shortlist').textContent).toBe('Shortlist2');
  });
});

describe('backup and restore', () => {
  const v1File = (part: object) => JSON.stringify({
    app: 'Studienatlas', exportedAt: '2026-12-02T09:00:00.000Z', shortlist: [], notes: {},
    customPrograms: [], editedPrograms: {}, ...part,
  });
  const choose = async (content: string | File) => {
    const view = openApp('/#shortlist');
    button('Restore').focus();
    const file = typeof content === 'string'
      ? new File([content], 'backup.json', { type: 'application/json' })
      : content;
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
    return { ...view, dialog: await screen.findByRole('dialog') };
  };
  const inDialog = (name: string) => within(screen.getByRole('dialog')).getByRole('button', { name });

  it('writes a file with a format version, and reads it back', async () => {
    const files = captureDownloads();
    const work = { shortlist: [A, 'gone'], notes: { [A]: 'First choice' } };
    store('shortlist', work.shortlist);
    store('notes', work.notes);
    store('applicantGroup', 'eu');
    const { user } = openApp('/#shortlist');
    await user.click(button('Backup JSON'));
    expect(files[0].name).toBe('studienatlas-backup.json');
    expect(files[0].blob.type).toBe('application/json;charset=utf-8');
    const text = await blobText(files[0].blob);
    expect(JSON.parse(text)).toEqual({
      app: 'Studienatlas', formatVersion: 2, exportedAt: '2026-12-29T12:00:00.000Z', ...work,
      profile: EMPTY_PROFILE, applicantGroup: 'eu',
    });
    expect(parseBackup(text)).toEqual({
      backup: {
        exportedAt: new Date('2026-12-29T12:00:00Z'), ...work,
        profile: EMPTY_PROFILE, applicantGroup: 'eu', skipped: 0,
      },
    });
  });

  it('puts damaged data in the backup file', async () => {
    const files = captureDownloads();
    setRaw('notes', '{"9129":"Important');
    const { user } = openApp('/#shortlist');
    await user.click(button('Backup JSON'));
    const file = JSON.parse(await blobText(files[0].blob));
    expect(file.damaged).toEqual({ notes: '{"9129":"Important' });
    expect(file.applicantGroup).toBe('non_eu');
  });

  it('shows what a v1.0.0 file holds and changes nothing before a choice', async () => {
    store('shortlist', [B]);
    store('notes', { [B]: 'Mine' });
    const { user, dialog } = await choose(v1File({
      shortlist: [Number(A), B, 'gone', null], notes: { [A]: 'Hi', [B]: 'Old' },
    }));
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const text = dialog.textContent!;
    expect(text).toContain('In the file: 3 programs, 2 notes. Saved on 2 Dec 2026.');
    expect(text).toContain('In this browser now: 1 program, 1 note.');
    expect(text).toContain(AALEN_MARKETING.name);
    expect(text).toContain('1 program in the file is not on the site now.');
    expect(text).toContain('1 part of the file is damaged and will be left out.');
    expect(text).toContain('adds 2 programs and 1 note. Nothing is deleted. 1 note in the file is different from yours. Yours stay.');
    expect(text).toContain('This deletes 1 saved note. You cannot undo this.');
    expect(stored('shortlist')).toEqual([B]);

    await user.click(inDialog('Add to my list'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Added 2 programs and 1 note');
    expect(stored('shortlist')).toEqual([B, A, 'gone']);
    expect(stored('notes')).toEqual({ [A]: 'Hi', [B]: 'Mine' });
    expect(count()).toBe(2);
  });

  it('replaces after a yes, and drops lost programs from the comparison', async () => {
    store('shortlist', [B]);
    store('profile', { ...EMPTY_PROFILE, ielts: '6.0' });
    const { user, dialog } = await choose(JSON.stringify({
      app: 'Studienatlas', formatVersion: 2, shortlist: [A], notes: { [A]: 'Hi' },
      profile: { ielts: '7.5' }, applicantGroup: 'eu',
    }));
    expect(dialog.textContent).toContain('This deletes 1 saved program.');
    expect(dialog.textContent).toContain('It also replaces your profile and your applicant group.');
    fireEvent.click(screen.getByLabelText(`Select ${AALEN_ELECTRICAL.name} for comparison`));
    expect(button('Compare (1)')).toBeTruthy();
    await user.click(inDialog('Replace'));
    expect(screen.getByRole('status').textContent).toBe('Backup restored');
    expect(stored('shortlist')).toEqual([A]);
    expect(stored('notes')).toEqual({ [A]: 'Hi' });
    expect(stored('profile')).toEqual({ ...EMPTY_PROFILE, ielts: '7.5' });
    expect(stored('applicantGroup')).toBe('eu');
    expect(button('Compare (0)')).toBeTruthy();
  });

  it('erases nothing for an empty backup unless Replace is chosen', async () => {
    store('shortlist', [A, B]);
    store('notes', { [A]: 'Weeks of work' });
    const { user, dialog } = await choose(v1File({}));
    expect(dialog.textContent).toContain('This backup is empty.');
    expect(dialog.textContent).toContain('This deletes 2 saved programs and 1 saved note.');
    expect(inDialog('Add to my list')).toHaveProperty('disabled', true);
    expect(document.activeElement).toBe(inDialog('Cancel'));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(stored('shortlist')).toEqual([A, B]);
    expect(stored('notes')).toEqual({ [A]: 'Weeks of work' });
  });

  it('can be used with the keyboard and gives the focus back', async () => {
    const { user } = await choose(v1File({ shortlist: [A] }));
    const summary = screen.getByText('Show the programs in the file');
    const order = [inDialog('Cancel'), inDialog('Replace'), inDialog('Add to my list'), summary];
    for (const el of [...order, order[0]]) {
      expect(document.activeElement).toBe(el);
      await user.tab();
    }
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(summary);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(button('Restore'));
    expect(stored('shortlist')).toEqual([]);
  });

  it.each([
    ['text', 'not json', 'damaged, or it is not a backup'],
    ['an empty file', '', 'damaged, or it is not a backup'],
    ['null', 'null', 'not a Studienatlas backup'],
    ['a list', '[1]', 'not a Studienatlas backup'],
    ['another JSON file', '{"hello":1}', 'not a Studienatlas backup'],
    ['a file of another app', '{"app":"Other","shortlist":["9129"],"notes":{}}', 'not a Studienatlas backup'],
    ['a file without content', '{"app":"Studienatlas"}', 'no list and no notes that we can read'],
    ['a file with damaged content', '{"app":"Studienatlas","shortlist":"x","notes":[]}', 'no list and no notes that we can read'],
    ['a later format', '{"app":"Studienatlas","formatVersion":3,"shortlist":[]}', 'newer version'],
  ])('refuses %s', async (_, content, reason) => {
    store('shortlist', [A]);
    const { user, dialog } = await choose(content);
    expect(dialog.textContent).toContain('This file cannot be restored');
    expect(dialog.textContent).toContain(reason);
    expect(within(dialog).getAllByRole('button')).toHaveLength(1);
    await user.click(inDialog('Close'));
    expect(stored('shortlist')).toEqual([A]);
  });

  it('refuses a very large file without reading it', async () => {
    const file = new File(['{}'], 'big.json', { type: 'application/json' });
    Object.defineProperty(file, 'size', { value: 60_000_000 });
    const { dialog } = await choose(file);
    expect(dialog.textContent).toContain('too large');
  });

  it('changes nothing when the browser cannot save the backup', async () => {
    store('shortlist', [B]);
    store('notes', { [B]: 'Mine' });
    const { user, dialog } = await choose(v1File({ shortlist: [A], notes: { [A]: 'Too long' } }));
    fillStorage((_k, v) => v.includes('Too long'));
    await user.click(inDialog('Replace'));
    expect(within(dialog).getByRole('alert').textContent).toContain('Nothing was changed');
    expect(stored('shortlist')).toEqual([B]);
    expect(stored('notes')).toEqual({ [B]: 'Mine' });
  });

  it('leaves a part alone when the file does not have it', () => {
    const current = { shortlist: [A], notes: { [A]: 'Mine' } };
    expect(planRestore(current, { exportedAt: null, shortlist: [A], skipped: 0 }))
      .toMatchObject({ lostPrograms: 0, lostNotes: 0, newPrograms: 0, added: current });
  });
});

describe('Clear my data', () => {
  it('asks first, then deletes only the data of this site', async () => {
    store('shortlist', [A, B]);
    store('notes', { [A]: 'Hi' });
    store('applicantGroup', 'eu');
    store('profile', { ...EMPTY_PROFILE, ielts: '6.0' });
    store('hiddenColumns', ['gre']);
    setRaw('dark', '"damaged"');
    localStorage.setItem('another-site', 'keep');
    const { user } = openApp();
    await user.click(button('Clear my data'));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('your shortlist (2 programs)');
    expect(dialog.textContent).toContain('your notes (1 note)');
    expect(dialog.textContent).toContain('your profile and applicant group');
    expect(dialog.textContent).toContain('copies of damaged data');
    await user.keyboard('{Escape}');
    expect(stored('shortlist')).toEqual([A, B]);

    await user.click(button('Clear my data'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear my data' }));
    expect(screen.getByRole('status').textContent).toBe('Your data was deleted from this browser');
    expect(nav('Shortlist').textContent).toBe('Shortlist0');
    expect(screen.queryByRole('button', { name: '+ GRE' })).toBeNull();
    expect(localStorage.getItem('another-site')).toBe('keep');
    expect(getRaw('applicantGroup')).toBe('"non_eu"'); // back to the starting value
    expect(damagedKeys()).toEqual([]);
    // Only the starting values are written again.
    expect(stored('shortlist') ?? []).toEqual([]);
    expect(stored('notes') ?? {}).toEqual({});
    expect(stored('profile') ?? EMPTY_PROFILE).toEqual(EMPTY_PROFILE);
  });
});

describe('error screen', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
  const quiet = (e: Event) => e.preventDefault();
  beforeEach(() => window.addEventListener('error', quiet));
  afterEach(() => window.removeEventListener('error', quiet));

  const Broken = (): never => {
    throw new Error('Test fault');
  };

  it('replaces a page that fails, and offers three ways out', async () => {
    const files = captureDownloads();
    const onReload = vi.fn();
    const user = userEvent.setup();
    store('shortlist', [A]);
    setRaw('notes', 'bad');
    window.history.replaceState(null, '', '/?q=x#shortlist');
    render(<ErrorBoundary onReload={onReload}><Broken /></ErrorBoundary>);
    expect(screen.getByRole('heading').textContent).toBe('Something went wrong');
    expect(screen.getByText('Error: Test fault')).toBeTruthy();

    await user.click(button('Reload'));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(stored('shortlist')).toEqual([A]);

    await user.click(button('Download my saved data'));
    const file = JSON.parse(await blobText(files[0].blob));
    expect(file).toMatchObject({ shortlist: [A], notes: {}, damaged: { 'notes:now': 'bad' } });
    expect(screen.getByRole('status').textContent).toBe('Your saved data was downloaded.');

    await user.click(button('Clear my data'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(stored('shortlist')).toEqual([A]);
    await user.click(button('Clear my data'));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear my data' }));
    expect(localStorage).toHaveLength(0);
    expect(onReload).toHaveBeenCalledTimes(2);
    expect(window.location.href).not.toContain('q=x');
  });

  it('says so when the browser does not allow deleting', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    const onReload = vi.fn();
    render(<ErrorScreen error="x" onReload={onReload} />);
    fireEvent.click(button('Clear my data'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Clear my data' }));
    expect(screen.getByRole('status').textContent).toContain('did not allow this');
    expect(onReload).not.toHaveBeenCalled();
  });

  it.each([
    ['cannot load', () => { throw new Error('No data'); }],
    ['fails while drawing', () => ({ default: Broken })],
  ])('is shown by main.tsx when the app %s', async (_, app) => {
    vi.resetModules();
    vi.doMock('../src/App', app);
    document.body.innerHTML = '<div id="root"></div>';
    await act(async () => void (await import('../src/main')));
    await waitFor(() => expect(document.body.textContent).toContain('Something went wrong'));
    vi.doUnmock('../src/App');
    document.body.innerHTML = '';
  });
});
