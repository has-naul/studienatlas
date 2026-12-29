// The Non-EU / EU switch and the time in Germany, on every screen (T3.1, T3.5, T4).
import { act, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  blobText, button, captureDownloads, nav, openApp, rowOf, rows, store, stored,
} from './helpers';

// 15 Jan (non-EU) or 15 Mar (EU), 1,500 EUR or free.
const BIOINFORMATICS = { id: '6119', name: 'Bioinformatics (MSc)' };
const MEDICAL = { id: '6104', name: 'Medical Informatics (MSc)' };
const toEu = () => button('EU');

describe('applicant group', () => {
  it('opens as non-EU, changes the list, and is remembered', async () => {
    const { user, unmount } = openApp('/?q=bioinformatics');
    expect(button('Non-EU').getAttribute('aria-pressed')).toBe('true');
    const row = () => rowOf(BIOINFORMATICS.name).textContent;
    expect(row()).toContain('15 Jan 2027');
    expect(row()).toContain('€1,500/sem');
    expect(row()).not.toContain('Needs checking');

    await user.click(toEu());
    expect(row()).toContain('15 Mar 2027');
    expect(row()).toContain('Free (€0)');
    expect(row()).toContain('Needs checking');
    expect(stored('applicantGroup')).toBe('eu');

    unmount();
    openApp('/?q=bioinformatics');
    expect(toEu().getAttribute('aria-pressed')).toBe('true');
    expect(row()).toContain('15 Mar 2027');
  });

  it('falls back to non-EU when the saved group is not known', () => {
    store('applicantGroup', { a: 1 });
    openApp();
    expect(button('Non-EU').getAttribute('aria-pressed')).toBe('true');
  });

  it('gives the same date and fee in cards, details, requirements, comparison, calendar and export', async () => {
    const files = captureDownloads();
    store('shortlist', [BIOINFORMATICS.id, MEDICAL.id]);
    const { user } = openApp('/#shortlist');
    for (const [group, date, iso, fee] of [
      ['Non-EU', '15 Jan 2027', '2027-01-15', '€1,500'], ['EU', '15 Mar 2027', '2027-03-15', 'Free (€0)'],
    ]) {
      await user.click(button(group));
      const table = rowOf(BIOINFORMATICS.name);
      expect(table.textContent).toContain(date);

      await user.click(within(table).getByRole('button', { name: /View reqs/ }));
      expect(screen.getByRole('dialog').textContent).toContain(`Deadline: Expected ${date}`);
      expect(screen.getByRole('dialog').textContent).toContain(fee);
      await user.keyboard('{Escape}');

      await user.click(within(table).getByRole('button', { name: BIOINFORMATICS.name }));
      expect(screen.getByRole('dialog').textContent).toContain(`Deadlines for ${group === 'EU' ? 'EU' : 'non-EU'} applicants`);
      expect(screen.getByRole('dialog').textContent).toContain(`${date}, 23:59 in Germany`);
      expect(screen.getByRole('dialog').textContent).toContain(fee);
      await user.keyboard('{Escape}');

      for (const { name } of group === 'Non-EU' ? [BIOINFORMATICS, MEDICAL] : []) {
        await user.click(screen.getByLabelText(`Select ${name} for comparison`));
      }
      await user.click(button('Compare (2)'));
      expect(screen.getByRole('dialog').textContent).toContain(date);
      expect(screen.getByRole('dialog').textContent).toContain(fee);
      await user.click(button('Close comparison'));

      await user.click(button('Cards'));
      expect(document.querySelector('main article')!.textContent).toContain(date);
      expect(document.querySelector('main article')!.textContent).toContain(fee);
      await user.click(button('Table'));

      await user.click(button('Export CSV'));
      expect((await blobText(files.at(-1)!.blob)).split('\r\n')[1]).toContain(`"${group}","${iso}"`);

      await user.click(nav('Deadline calendar'));
      await user.click(button('Shortlisted only (2)'));
      const item = screen.getAllByRole('button', { name: `${BIOINFORMATICS.name} (M.Sc.)` })[0].closest('li')!;
      expect(item.textContent).toMatch(new RegExp(`^15${group === 'EU' ? 76 : 17}d`));
      expect(item.textContent).toContain(fee);
      await user.click(nav('Shortlist'));
    }
  });

  it('shows the deadline of the intake chosen in the banner or the profile', async () => {
    const { user } = openApp('/?q=bioinformatics');
    await user.click(button('Winter (Sep/Oct)'));
    expect(rowOf(BIOINFORMATICS.name).textContent).toContain('Expected 15 Jul 2027');
    await user.click(button('All intakes'));
    await user.selectOptions(screen.getByLabelText('Target intake (optional)'), 'winter');
    expect(rowOf(BIOINFORMATICS.name).textContent).toContain('Expected 15 Jul 2027');
  });
});

describe('details of a deadline', () => {
  const details = async (id: string, eu = false) => {
    store('shortlist', [id]);
    if (eu) store('applicantGroup', 'eu');
    const { user } = openApp('/#shortlist');
    await user.click(within(rows()[0]).getAllByRole('button')[0]);
    return screen.getByRole('dialog');
  };

  it('shows confidence, check date and source', async () => {
    const drawer = await details('3685');
    expect(drawer.textContent).toMatch(/Checked (twice|once) · 2\d Dec 2026/);
    expect(within(drawer).getAllByRole('link', { name: 'Source page' })[0].getAttribute('href')).toMatch(/^https?:/);
  });

  it('shows the other day and page when official pages disagree', async () => {
    const drawer = await details('4879');
    expect(drawer.textContent).toContain('Official pages disagree, earliest day shown. Other day given: 15 July');
    expect(within(drawer).getByRole('link', { name: '15 July' }).getAttribute('href')).toContain('fh-dortmund.de/mdt');
  });

  it('lists dates for some applicants apart, with who they are for', async () => {
    const drawer = await details('3614');
    expect(drawer.textContent).toContain('Extra dates that only some non-EU applicants can use');
    expect(drawer.textContent).toContain('Only with a degree or certificate from Germany');
  });
});

it('shows the time in Germany and moves on at midnight without a reload', () => {
  vi.useRealTimers();
  vi.useFakeTimers({ now: new Date('2027-01-15T22:58:30Z') });
  openApp('/?q=bioinformatics');
  const clock = () => document.querySelector('header time')!.textContent;
  expect(clock()).toBe('15 Jan, 23:58');
  expect(rowOf(BIOINFORMATICS.name).textContent).toContain('Expected 15 Jan 2027');
  act(() => vi.advanceTimersByTime(30_000));
  expect(clock()).toBe('15 Jan, 23:59');
  expect(rowOf(BIOINFORMATICS.name).textContent).toContain('Expected 15 Jan 2027');
  act(() => vi.advanceTimersByTime(60_000));
  expect(clock()).toBe('16 Jan, 00:00');
  expect(rowOf(BIOINFORMATICS.name).textContent).toContain('Expected 15 Jul 2027');
});
