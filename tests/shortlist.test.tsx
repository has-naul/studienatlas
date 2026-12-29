import { passedText } from '../src/rules/text';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUBMISSION_CONFIG } from '../src/config/submission';
import { exportProgramsCSV, roundText } from '../src/utils/export';
import { programsFor } from '../src/utils/programs';
import {
  AALEN_ELECTRICAL, AALEN_MARKETING, CLOSED, RETIRED, basePrograms, blobText, button, captureDownloads, cells, count,
  nav, openApp, rows, store, stored,
} from './helpers';
import { NOW } from './setup';

// The copy of the data still holds the programs that were removed, so other ids stand in for them.
vi.mock('../data/removed-programs.json', () => ({
  default: [{ id: 900001, name: 'Epidemiology', university: 'Mainz', reason: 'It has no computing.' }],
}));
const REMOVED = '900001';

const TWO = [AALEN_MARKETING.id, AALEN_ELECTRICAL.id];
const THIRTY = [RETIRED.id, CLOSED.id, ...basePrograms.map((p) => p.id).filter((id) => id !== RETIRED.id && id !== CLOSED.id).slice(0, 28)];
const paper = () => screen.getByRole('region', { name: 'Shortlist for printing' });
const printed = () => [...paper().querySelectorAll('ol > li')];

async function exported(files: { blob: Blob }[]) {
  const [headers, ...lines] = (await blobText(files.at(-1)!.blob)).slice(1).split('\r\n').map(cells);
  return lines.map((line) => Object.fromEntries(headers.map((name, i) => [name, line[i]])));
}

describe('the shortlist', () => {
  it('shows, prints and exports all 30 programs, whatever is set in the Explorer', async () => {
    const files = captureDownloads();
    store('shortlist', THIRTY);
    store('profile', { germanGpa: '3.5', ielts: '5.5', hasGre: 'no', maxTuition: '0', intake: 'summer', preferNoNc: true, preferNoVpd: true, eligibleOnly: true });
    const { user } = openApp('/?q=nothing&city=Berlin&gre=Required&category=Cybersecurity&deadline=2027-01-01&tuitionBand=0&fee=0&ielts=6');
    expect(count()).toBe(0);
    await user.click(nav('Shortlist'));
    expect(nav('Shortlist').textContent).toBe('Shortlist30');
    expect(count()).toBe(30);
    expect(printed()).toHaveLength(30);
    expect(screen.queryByRole('checkbox', { name: 'Hide mismatches' })).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    await user.click(button('Export CSV'));
    expect(await exported(files)).toHaveLength(30);
    await user.selectOptions(screen.getByLabelText('Programs per page'), '0');
    expect(rows()).toHaveLength(30);
  });

  it('changes the dates with the group and the intake', async () => {
    store('shortlist', ['3685']);
    const { user } = openApp('/#shortlist');
    const texts = [paper().textContent];
    await user.click(button('EU'));
    texts.push(paper().textContent);
    expect(texts[1]).toContain('for EU applicants, winter and summer starts');
    await user.click(button('Winter (Sep/Oct)'));
    texts.push(paper().textContent);
    expect(texts[2]).toContain('for EU applicants, winter start');
    expect(new Set(texts.map((t) => t!.match(/Deadline:.*?All dates/)![0])).size).toBeGreaterThan(1);
    expect(count()).toBe(1);
  });

  it('says why a saved program is gone, keeps its note, and takes it off', async () => {
    store('shortlist', [AALEN_MARKETING.id, REMOVED, '77']);
    store('notes', { [REMOVED]: 'Ask Anna' });
    const { user } = openApp('/#shortlist');
    expect(nav('Shortlist').textContent).toBe('Shortlist1');
    expect(count()).toBe(1);
    const gone = screen.getByRole('region', { name: 'Saved programs that are no longer listed' });
    expect(gone.textContent).toContain('Epidemiology (Mainz) was removed: It has no computing.');
    expect(gone.textContent).toContain('Your note: Ask Anna');
    expect(gone.textContent).toContain('The program with the number 77 is not on Studienatlas.');
    expect(paper().textContent).toContain('Epidemiology (Mainz) was removed');
    expect(paper().textContent).toContain('Ask Anna');

    await user.click(button('Take off my shortlist: Epidemiology (Mainz)'));
    expect(stored('shortlist')).toEqual([AALEN_MARKETING.id, '77']);
    expect(gone.textContent).not.toContain('Epidemiology');
    await user.click(nav('Deadline calendar'));
    expect(button('Shortlisted only (1)')).toBeTruthy();
  });

  it('gives the reason for an old link too', async () => {
    store('shortlist', [REMOVED]);
    store('notes', { [REMOVED]: 'Ask Anna' });
    const { user } = openApp(`/?program=${REMOVED}`);
    const dialog = screen.getByRole('dialog', { name: 'This program was removed' });
    expect(dialog.textContent).toContain('Epidemiology (Mainz) was removed: It has no computing.');
    expect(dialog.textContent).toContain('Ask Anna');
    await user.click(within(dialog).getByRole('button', { name: 'Take off my shortlist' }));
    expect(stored('shortlist')).toEqual([]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens a link with any text as the id', () => {
    openApp('/?program=__proto__');
    expect(screen.getByRole('dialog', { name: 'We could not find this program' })).toBeTruthy();
  });

  it('prints notes, the date and the group', () => {
    store('shortlist', TWO);
    store('notes', { [AALEN_MARKETING.id]: 'Line one\nLine two' });
    openApp('/#shortlist');
    expect(paper().textContent).toContain('Printed on 29 Dec 2026 for non-EU applicants');
    expect(paper().textContent).toContain('My note: Line one\nLine two');
    expect(within(paper()).queryByRole('button')).toBeNull();
  });
});

describe('compare', () => {
  it('shows grade and credits, and works with the keyboard alone', async () => {
    store('shortlist', TWO);
    const { user } = openApp('/#shortlist');
    for (const { name } of [AALEN_MARKETING, AALEN_ELECTRICAL]) {
      await user.click(screen.getByLabelText(`Select ${name} for comparison`));
    }
    const opener = button('Compare (2)');
    await user.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Side-by-side comparison (2 programs)' });
    const row = (name: string) => within(dialog).getByRole('rowheader', { name }).parentElement!.textContent;
    expect(row('Minimum grade (German scale)')).toMatch(/≤ \d\.\d|Unknown/);
    expect(row('Subject credits (ECTS)')).toContain('ECTS');
    expect(row('Subject credits (ECTS)')).toContain('(not confirmed)');

    expect(dialog.contains(document.activeElement)).toBe(true);
    await user.tab({ shift: true });
    expect(document.activeElement!.textContent).toContain('Webpage');
    await user.tab();
    expect(document.activeElement).toBe(button('Close comparison'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('CSV', () => {
  const exportOne = async (note: string, id = AALEN_MARKETING.id) => {
    const files = captureDownloads();
    exportProgramsCSV(basePrograms.filter((p) => p.id === id), { [id]: note }, 'x.csv');
    return (await exported(files))[0];
  };

  it.each([
    ['=1+1', "'=1+1"], ['+49 123', "'+49 123"], ['- ask first', "'- ask first"], ['@SUM(A1)', "'@SUM(A1)"],
    ['\t=1', "'\t=1"], [' =1', "' =1"], ['-1.5', '-1.5'], ['-20', '-20'], ['-1+1', "'-1+1"], ['a=b, "c"', 'a=b, "c"'],
    ['Good - maybe', 'Good - maybe'],
  ])('writes the note %j as %j', async (note, cell) => {
    expect((await exportOne(note))['Personal Notes']).toBe(cell);
  });

  it('has every round, the fees with their start, and the sources', async () => {
    for (const group of ['non_eu', 'eu'] as const) {
      const files = captureDownloads();
      const programs = programsFor({ group, intake: 'all' }, new Date(NOW));
      exportProgramsCSV(programs, {}, 'x.csv');
      const lines = await exported(files);
      programs.forEach((p, i) => {
        const line = lines[i];
        expect(line['All Deadlines']).toBe([...p.deadlines.map(roundText), ...p.passedDeadlines.map(passedText)].join(' | '));
        expect(line['Deadlines for Some Applicants'].split(' | ').filter(Boolean)).toHaveLength(p.extraDeadlines.length);
        expect(line['Deadline Time (Germany)']).toBe(p.next.deadline?.closesTime ?? '');
        expect(line['Applications Open']).toBe(p.next.deadline?.opensOn ?? '');
        expect(line['Tuition for Start']).toMatch(/^(winter|summer) 20\d\d/);
        expect(line.Sources).toBe(p.record.sources.join(' '));
        expect(line['Last Checked']).toBe(p.record.last_checked);
        expect(line['Studienatlas Link']).toContain(`?program=${p.id}`);
      });
    }
  });

  it('says when a date is expected, disputed or limited', () => {
    const all = basePrograms.flatMap((p) => [...p.deadlines, ...p.extraDeadlines]);
    const disputed = all.find((d) => d.expected && d.conflicts.some((c) => c.about === 'closing'))!;
    expect(roundText(disputed)).toMatch(/(Winter|Summer) intake; .* start; .*Closes: Expected .* in Germany; .*Official pages disagree/);
    expect(roundText(all.find((d) => d.record.limited_to === 'german_degree')!))
      .toContain('Only with a degree or certificate from Germany');
  });
});

describe('forms', () => {
  const start = { ...SUBMISSION_CONFIG };
  afterEach(() => {
    Object.assign(SUBMISSION_CONFIG, start);
    vi.unstubAllGlobals();
  });

  /** No real message is ever sent. */
  function fakeFetch(answer: () => Promise<unknown>) {
    const fetch = vi.fn((_url: string, _init: RequestInit) => answer());
    vi.stubGlobal('fetch', fetch);
    return { fetch, body: (call = 0) => JSON.parse(fetch.mock.calls[call][1].body as string) };
  }
  const accepted = async () => ({ ok: true, json: async () => ({ success: true, ok: true, next: '/thanks' }) });

  async function report() {
    const { user } = openApp(`/?program=${AALEN_MARKETING.id}`);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Report issue' }));
    const form = screen.getByRole('dialog', { name: 'Report an issue or feedback' });
    fireEvent.change(within(form).getByLabelText(/^Your email/), { target: { value: 'a@example.com' } });
    fireEvent.change(within(form).getByLabelText(/^What needs/), { target: { value: 'Wrong fee' } });
    return { user, form };
  }

  it('sends the name, id and link of the program, and closes on top of the details', async () => {
    SUBMISSION_CONFIG.web3formsKey = 'test';
    const { body } = fakeFetch(accepted);
    const { user, form } = await report();
    await user.click(within(form).getByRole('button', { name: 'Send report' }));
    expect(await screen.findByText('Report received!')).toBeTruthy();
    expect(body()).toMatchObject({
      program: AALEN_MARKETING.name, program_id: AALEN_MARKETING.id, details: 'Wrong fee', replyto: 'a@example.com',
      program_link: `${window.location.origin}/?program=${AALEN_MARKETING.id}`,
    });
    await user.keyboard('{Escape}');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(button('Close program details')).toBeTruthy();
  });

  it('finds the program that is typed in the general form', async () => {
    SUBMISSION_CONFIG.formspreeEndpoint = 'https://formspree.test/f/x';
    const { fetch, body } = fakeFetch(accepted);
    const { user } = openApp();
    await user.click(button('Report issue'));
    const p = basePrograms[0];
    fireEvent.change(screen.getByLabelText(/^Affected/), { target: { value: `${p.name} (${p.university}, ${p.city})` } });
    fireEvent.change(screen.getByLabelText(/^Your email/), { target: { value: 'a@example.com' } });
    fireEvent.change(screen.getByLabelText(/^What needs/), { target: { value: 'Hi' } });
    await user.click(button('Send report'));
    await screen.findByText('Report received!');
    expect(fetch.mock.calls[0][0]).toBe('https://formspree.test/f/x');
    expect(body()).toMatchObject({ program_id: p.id, program: p.name });
  });

  it.each([
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a refusal', async () => ({ ok: false, json: async () => ({ success: false }) })],
    ['a refusal with a good status', async () => ({ ok: true, json: async () => ({ success: false }) })],
    ['an answer that is not JSON', async () => ({ ok: true, json: async () => { throw new SyntaxError(); } })],
  ])('says that sending failed and keeps the text: %s', async (_, answer) => {
    SUBMISSION_CONFIG.web3formsKey = 'test';
    fakeFetch(answer);
    const { user, form } = await report();
    await user.click(within(form).getByRole('button', { name: 'Send report' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Sending failed.*not sent.*still here/);
    expect(within(form).getByLabelText(/^What needs/)).toHaveProperty('value', 'Wrong fee');
    expect(screen.queryByText('Report received!')).toBeNull();
    fakeFetch(accepted);
    await user.click(within(form).getByRole('button', { name: 'Send report' }));
    expect(await screen.findByText('Report received!')).toBeTruthy();
  });

  it.each([['a web page', () => { throw new SyntaxError(); }], ['errors', () => ({ errors: [{ message: 'x' }] })], ['nothing', () => ({})]])(
    'does not take %s from Formspree for a confirmation', async (_, json) => {
      Object.assign(SUBMISSION_CONFIG, { web3formsKey: '', formspreeEndpoint: 'https://formspree.test/f/x' });
      fakeFetch(async () => ({ ok: true, json: async () => json() }));
      const { user, form } = await report();
      await user.click(within(form).getByRole('button', { name: 'Send report' }));
      expect((await screen.findByRole('alert')).textContent).toContain('Sending failed');
    }
  );

  it('does not pretend to send when nothing is set up', async () => {
    Object.assign(SUBMISSION_CONFIG, { web3formsKey: '', formspreeEndpoint: '', ownerEmail: '' });
    const { fetch } = fakeFetch(accepted);
    const { user, form } = await report();
    expect(form.textContent).toContain('This form cannot send messages yet.');
    expect(within(form).queryByRole('button', { name: /send/i })).toBeNull();
    await user.click(within(form).getByRole('button', { name: 'Copy text' }));
    expect(form.textContent).toContain('Text copied. Nothing has been sent.');
    expect(await navigator.clipboard.readText()).toContain(`program_id: ${AALEN_MARKETING.id}`);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('opens an e-mail when only an address is set up', async () => {
    Object.assign(SUBMISSION_CONFIG, { web3formsKey: '', formspreeEndpoint: '', ownerEmail: 'owner@example.com' });
    const opened: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      opened.push(this.href);
    });
    const { user, form } = await report();
    await user.click(within(form).getByRole('button', { name: 'Open in email app' }));
    expect(decodeURIComponent(opened[0])).toContain(`?program=${AALEN_MARKETING.id}`);
    expect(form.textContent).toContain('Nothing is sent until you press Send there.');
  });

  it('sends a correction with only what was changed', async () => {
    SUBMISSION_CONFIG.web3formsKey = 'test';
    const { body } = fakeFetch(accepted);
    const { user } = openApp(`/?program=${AALEN_MARKETING.id}`);
    await user.click(button('Suggest correction'));
    fireEvent.change(screen.getByLabelText(/^Your email/), { target: { value: 'a@example.com' } });
    fireEvent.change(screen.getByLabelText('Application fee (€)'), { target: { value: '80' } });
    await user.click(button('Submit request for review'));
    await screen.findByText('Request submitted for review!');
    const sent = body();
    expect(Object.keys(sent).filter((key) => key.startsWith('change_'))).toEqual(['change_fee']);
    expect(sent).toMatchObject({
      change_fee: '75 -> 80', program_id: AALEN_MARKETING.id, shown_for: 'non-EU applicants, winter 2027/28 start',
      program_link: `${window.location.origin}/?program=${AALEN_MARKETING.id}`,
    });
    expect(JSON.parse(sent.json_payload).changed_fields).toEqual(['fee']);
  });

  it('stays open while a message is on its way', async () => {
    SUBMISSION_CONFIG.web3formsKey = 'test';
    let answer!: (value: unknown) => void;
    fakeFetch(() => new Promise((done) => { answer = done; }));
    const { user, form } = await report();
    await user.click(within(form).getByRole('button', { name: 'Send report' }));
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Report an issue or feedback' })).toBeTruthy();
    await act(async () => answer({ ok: false, json: async () => null }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Sending failed'));
  });
});
