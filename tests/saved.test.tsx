import { fireEvent, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  AALEN_ELECTRICAL, AALEN_MARKETING, PREFIX, basePrograms, blobText, button, captureDownloads, cells, count, nav,
  openApp, rowOf, rows, store, stored, summary,
} from './helpers';

const TWO = [AALEN_MARKETING.id, AALEN_ELECTRICAL.id];

describe('shortlist', () => {
  it('adds from the list, counts in the header, and removes', async () => {
    const { user } = openApp('/?q=aalen');
    await user.click(within(rowOf(AALEN_MARKETING.name)).getByRole('button', { name: 'Shortlist' }));
    expect(screen.getByRole('status').textContent).toBe('Added to shortlist');
    expect(stored('shortlist')).toEqual([AALEN_MARKETING.id]);
    expect(nav('Shortlist').textContent).toBe('Shortlist1');

    await user.click(nav('Shortlist'));
    expect(window.location.hash).toBe('#shortlist');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your Shortlisted Programs');
    expect(summary()).toBe('Showing 1–1 of 1 program');

    await user.click(within(rowOf(AALEN_MARKETING.name)).getByRole('button', { name: 'Saved' }));
    expect(screen.getByRole('status').textContent).toBe('Removed from shortlist');
    expect(stored('shortlist')).toEqual([]);
    expect(screen.getByText('Your shortlist is empty')).toBeTruthy();
    await user.click(button('Browse all programs'));
    expect(count()).toBe(4);
  });

  it('adds from the details', async () => {
    const { user } = openApp('/?q=aalen');
    await user.click(button(AALEN_MARKETING.name));
    await user.click(button('Add to shortlist'));
    expect(button('Saved to shortlist')).toBeTruthy();
    expect(stored('shortlist')).toEqual([AALEN_MARKETING.id]);
  });

  it('keeps ids that are no longer in the data but does not list them', () => {
    store('shortlist', [AALEN_MARKETING.id, 'gone']);
    openApp('/#shortlist');
    expect(count()).toBe(1);
    expect(nav('Shortlist').textContent).toBe('Shortlist1');
    expect(stored('shortlist')).toEqual([AALEN_MARKETING.id, 'gone']);
  });

  it('says the shortlist is empty when no saved program is in the data', () => {
    store('shortlist', ['gone']);
    openApp('/#shortlist');
    expect(screen.getByText('Your shortlist is empty')).toBeTruthy();
    expect(stored('shortlist')).toEqual(['gone']);
  });

  it('shows every shortlisted program, whatever the Explorer filters say', async () => {
    store('shortlist', TWO);
    const { user } = openApp('/?city=Berlin');
    await user.click(nav('Shortlist'));
    expect(nav('Shortlist').textContent).toBe('Shortlist2');
    expect(count()).toBe(2);
  });
});

describe('compare', () => {
  it('needs two programs, then shows them side by side in the order chosen', async () => {
    store('shortlist', TWO);
    const { user } = openApp('/#shortlist');
    expect(button('Compare (0)')).toHaveProperty('disabled', true);
    await user.click(screen.getByLabelText(`Select ${AALEN_ELECTRICAL.name} for comparison`));
    expect(button('Compare (1)')).toHaveProperty('disabled', true);
    await user.click(screen.getByLabelText(`Select ${AALEN_MARKETING.name} for comparison`));
    await user.click(button('Compare (2)'));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading').textContent)
      .toBe('Side-by-side comparison (2 programs)');
    const heads = [...dialog.querySelectorAll('thead th')].map((h) => h.textContent);
    expect(heads[1]).toContain(AALEN_ELECTRICAL.name);
    expect(heads[2]).toContain(AALEN_MARKETING.name);
    expect([...dialog.querySelectorAll('tbody th')].map((h) => h.textContent)).toEqual([
      'City', 'Degree & ECTS', 'Intake', 'Deadline', 'Application route', 'Portal', 'VPD required',
      'Restricted', 'Minimum grade (German scale)', 'Subject credits (ECTS)', 'IELTS', 'GRE', 'Exam / interview', 'Tuition per semester', 'Application fee',
      'QS / THE Rank',
    ]);
    expect(dialog.querySelectorAll('tbody tr')[3].textContent)
      .toBe('Deadline15 Jun 2027 · Opening date unknown · Winter 2027/28 start' +
        '15 Mar 2027 · Opening date unknown · Winter 2027/28 start');

    await user.click(button('Close comparison'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(button('Clear selection'));
    expect(button('Compare (0)')).toBeTruthy();
  });

  it('drops a program from the selection when it leaves the shortlist', async () => {
    store('shortlist', TWO);
    const { user } = openApp('/#shortlist');
    await user.click(screen.getByLabelText(`Select ${AALEN_MARKETING.name} for comparison`));
    await user.click(within(rowOf(AALEN_MARKETING.name)).getByRole('button', { name: 'Saved' }));
    expect(button('Compare (0)')).toBeTruthy();
  });
});

describe('CSV export', () => {
  it('exports every result, not only the page shown', async () => {
    const files = captureDownloads();
    store('notes', { [AALEN_MARKETING.id]: 'Say "hello", twice' });
    const { user } = openApp('/?closed=show');
    await user.click(button('Export CSV'));
    expect(screen.getByRole('status').textContent).toBe('CSV exported');
    expect(files.map((f) => f.name)).toEqual(['studienatlas-programs.csv']);
    expect(files[0].blob.type).toBe('text/csv;charset=utf-8');

    const text = await blobText(files[0].blob);
    // Every column from before T8 keeps its name and order.
    const [headers, ...programs] = text.slice(1).split('\r\n').map(cells);
    const old = ['University', 'City', 'Course', 'Degree', 'ECTS', 'Duration (sem)', 'Intake', 'Applicant Group',
      'Deadline', 'Deadline Status', 'Deadline Note', 'Start of Studies', 'Application Route', 'Portal Name', 'Portal URL',
      'VPD Required', 'Restricted', 'IELTS', 'GRE', 'Exam / Interview', 'Exam Details', 'Tuition / Sem (EUR)',
      'Annual Tuition (EUR)', 'Tuition Note', 'Application Fee (EUR)', 'QS Rank', 'THE Rank', 'Course URL', 'DAAD URL',
      'Personal Notes'];
    expect(headers.filter((name) => old.includes(name))).toEqual(old);
    expect(programs).toHaveLength(283);
    const url = 'https://www.hs-aalen.de/en/study-programmes/economy-management/master/marketing-and-artificial-intelligence/';
    const row = programs.find((p) => p[2] === AALEN_MARKETING.name)!;
    expect(old.map((name) => row[headers.indexOf(name)])).toEqual([
      'Aalen University', 'Aalen', AALEN_MARKETING.name, 'Master of Arts', '90', '3', 'Winter & Summer',
      'Non-EU', '2027-03-15', 'Opening date unknown', '', 'winter 2027/28',
      'VPD + Uni own portal (not confirmed)', 'Aalen Application Portal', url, 'Yes', 'NC', '6',
      'Not required (not confirmed)', 'None (not confirmed)', 'None (document and grade review) (not confirmed)',
      '1500', '3000', '', '75', '', '', url,
      'https://www2.daad.de/deutschland/studienangebote/international-programmes/en/detail/9129/',
      'Say "hello", twice',
    ]);
  });

  it('exports the shortlist under its own name', async () => {
    const files = captureDownloads();
    store('shortlist', TWO);
    const { user } = openApp('/#shortlist');
    await user.click(button('Export CSV'));
    expect(files[0].name).toBe('studienatlas-shortlist.csv');
    expect((await blobText(files[0].blob)).split('\r\n')).toHaveLength(3);
  });
});

describe('saved data', () => {
  it('uses these keys and no others', () => {
    openApp();
    expect(Object.keys(localStorage).sort()).toEqual(
      ['applicantGroup', 'dark', 'hiddenColumns', 'notes', 'pageSize', 'profile', 'shortlist'].map((k) => PREFIX + k)
    );
    expect(stored('applicantGroup')).toBe('non_eu');
    expect(stored('shortlist')).toEqual([]);
    expect(stored('notes')).toEqual({});
    expect(stored('pageSize')).toBe(25);
    expect(stored('hiddenColumns')).toEqual([]);
    expect(stored('profile')).toEqual({
      germanGpa: '', ielts: '', hasGre: 'any', maxTuition: '', intake: 'all',
      preferNoNc: false, preferNoVpd: false, eligibleOnly: false,
    });
  });

  it('reads everything back on the next visit', () => {
    store('shortlist', TWO);
    store('pageSize', 50);
    store('dark', true);
    store('hiddenColumns', ['gre']);
    store('profile', { germanGpa: '', ielts: '6.5', hasGre: 'any', maxTuition: '', intake: 'all', preferNoNc: false, preferNoVpd: false, eligibleOnly: true });
    openApp('/?closed=show');
    expect(summary()).toBe('Showing 1–50 of 221 programs');
    expect(nav('Shortlist').textContent).toBe('Shortlist2');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(button('+ GRE')).toBeTruthy();
  });
});

describe('print', () => {
  it('opens the print dialog from the shortlist only', async () => {
    store('shortlist', TWO);
    const { user } = openApp();
    expect(screen.queryByRole('button', { name: 'Print / PDF' })).toBeNull();
    await user.click(nav('Shortlist'));
    await user.click(button('Print / PDF'));
    expect(window.print).toHaveBeenCalledTimes(1);
  });

  it('leaves the whole screen out of the print, which has its own page', () => {
    store('shortlist', basePrograms.slice(0, 30).map((p) => p.id));
    store('hiddenColumns', ['gre']);
    openApp('/#shortlist');
    const hidden = (el: Element | null) => Boolean(el!.closest('.no-print'));
    expect(hidden(document.querySelector('header'))).toBe(true);
    expect(hidden(document.querySelector('footer'))).toBe(true);
    expect(hidden(screen.getByLabelText('Programs per page'))).toBe(true);
    expect(hidden(button('Compare (0)'))).toBe(true);
    expect(hidden(button('+ GRE'))).toBe(true);
    expect(hidden(screen.getByRole('navigation', { name: 'Pagination' }))).toBe(true);
    expect(hidden(document.querySelector('main table'))).toBe(true);
    expect(hidden(screen.getByRole('region', { name: 'Shortlist for printing' }))).toBe(false);
    const css = readFileSync('src/index.css', 'utf8');
    expect(css).toMatch(/@media print \{\s*\.no-print \{\s*display: none !important;/);
  });

  it('prints all 30 of 30 shortlisted programs', () => {
    store('shortlist', basePrograms.slice(0, 30).map((p) => p.id));
    openApp('/#shortlist');
    expect(count()).toBe(30);
    expect(rows()).toHaveLength(25);
    expect(screen.getByRole('region', { name: 'Shortlist for printing' }).querySelectorAll('ol > li')).toHaveLength(30);
  });
});

describe('links', () => {
  it('opens with the filters in the address', () => {
    openApp('/?q=data&intake=winter&route=Uni-assist&fee=75&deadline=2027-06-30');
    expect(screen.getByPlaceholderText(/^Search university/)).toHaveProperty('value', 'data');
    expect(button('Winter (Sep/Oct)').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Known deadline on or before')).toHaveProperty('value', '2027-06-30');
    expect(window.location.search)
      .toBe('?q=data&intake=winter&route=Uni-assist&fee=75&deadline=2027-06-30');
  });

  it('translates the old tuition address, drops unknown parts and repeats', () => {
    openApp('/?tuition=3000&intake=autumn&city=Berlin&city=Berlin&other=1');
    expect(window.location.search).toBe('?city=Berlin&tuitionBand=0&tuitionBand=1500&tuitionBand=3000');
  });

  it('opens the tab named in the address and updates it', () => {
    openApp('/#calendar');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Application Deadline Calendar');
    fireEvent.click(nav('Explorer'));
    expect(window.location.hash).toBe('');
  });

  it('ignores an unknown tab', () => {
    openApp('/#nowhere');
    expect(count()).toBe(270);
    expect(window.location.hash).toBe('');
  });

  it('opens outside pages in a new tab without giving them access to this one', () => {
    openApp();
    const outside = [...document.querySelectorAll<HTMLAnchorElement>('main a')];
    expect(outside.length).toBeGreaterThan(25);
    for (const a of outside) {
      expect(a.getAttribute('href')).toMatch(/^https?:\/\//);
      expect(a.target).toBe('_blank');
      expect(a.rel).toBe('noopener noreferrer');
    }
    expect(screen.getByRole('link', { name: 'Studienatlas home' }).getAttribute('href')).toBe('./');
  });
});
