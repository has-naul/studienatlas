import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AALEN_MARKETING, CLOSED, RETIRED, button, count, nav, openApp, rowOf, rows, store, stored,
} from './helpers';

describe('calendar', () => {
  const months = () => [...document.querySelectorAll('main section h2')].map((h) => h.textContent);

  it('lists every month from today in Germany on', async () => {
    const { user } = openApp();
    await user.click(nav('Deadline calendar'));
    expect(window.location.hash).toBe('#calendar');
    expect(months()).toEqual([
      'December 2026(5 deadlines)', 'January 2027(64 deadlines)', 'February 2027(20 deadlines)',
      'March 2027(30 deadlines)', 'April 2027(28 deadlines)', 'May 2027(87 deadlines)',
      'June 2027(45 deadlines)', 'July 2027(56 deadlines)', 'August 2027(12 deadlines)',
      'September 2027(7 deadlines)', 'October 2027(1 deadline)', 'November 2027(7 deadlines)',
      'Closed rounds (111)', 'Without a dated cutoff (25)',
    ]);
    const first = document.querySelector('main section li')!;
    expect(first.textContent).toMatch(/^312d/);
    expect(document.querySelector('main')!.textContent).not.toContain('Past');
    expect(screen.queryByPlaceholderText(/^Search university/)).toBeNull();
  });

  it('shows every intake with its start, and a closed one apart from the coming deadlines', () => {
    openApp('/#calendar');
    const items = screen.getAllByRole('button', { name: new RegExp(`^${AALEN_MARKETING.name}( \\(M\\.A\\.\\))?$`) })
      .map((title) => title.closest('li')!.textContent);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatch(/^1576d.*winter 2027\/28 start · Opening date unknown · Tuition €1,500\/sem/);
    expect(items[1]).toMatch(/Closed for summer 2027 · Next: expected 15 Sept? 2027 for the summer 2028 start/);
  });

  it('narrows to the shortlist, saves from the list and opens details', async () => {
    const { user } = openApp('/#calendar');
    await user.click(button('Shortlisted only (0)'));
    expect(screen.getByText(/^No shortlisted programs yet/)).toBeTruthy();
    await user.click(button('All programs (283)'));
    const title = `${AALEN_MARKETING.name} (M.A.)`;
    const item = screen.getAllByRole('button', { name: title })[0].closest('li')!;
    await user.click(within(item).getByRole('button', { name: 'Shortlist' }));
    expect(stored('shortlist')).toEqual([AALEN_MARKETING.id]);
    await user.click(button('Shortlisted only (1)'));
    expect(months()).toEqual(['March 2027(1 deadline)', 'Closed rounds (1)']);
    await user.click(screen.getAllByRole('button', { name: title })[0]);
    expect(screen.getByRole('dialog', { name: AALEN_MARKETING.name })).toBeTruthy();
  });
});

describe('profile', () => {
  it('shows matches once a value is set, hides mismatches on request, and clears', async () => {
    const { user } = openApp('/?closed=show');
    const bar = within(screen.getByRole('region', { name: 'My eligibility profile' }));
    expect(document.querySelector('thead')!.textContent).not.toContain('Match');
    await user.selectOptions(bar.getByLabelText('Your IELTS score (optional)'), '6.5');
    expect(bar.getByText(/0 match/).textContent).toBe('0 match · 222 check / 283');
    expect(document.querySelector('thead')!.textContent).toContain('Match');
    await user.click(within(document.querySelector('thead')!).getByRole('button', { name: 'University' }));
    expect(within(rowOf(AALEN_MARKETING.name)).getByText('Check')).toBeTruthy();
    expect(stored('profile').ielts).toBe('6.5');
    expect(count()).toBe(283);

    await user.click(bar.getByLabelText('Hide mismatches'));
    expect(count()).toBe(222);
    await user.click(bar.getByRole('button', { name: 'Clear profile' }));
    expect(count()).toBe(283);
    expect(stored('profile')).toMatchObject({ ielts: '', eligibleOnly: false });
  });

  it.each([
    ['German GPA (optional)', '2.5', '0 match · 249 check / 283'],
    ['GRE score (optional)', 'no', '0 match · 271 check / 283'],
    ['Max annual tuition / fees (optional)', '3000', '0 match · 215 check / 283'],
    ['Target intake (optional)', 'summer', '0 match · 77 check / 283'],
  ])('%s', async (label, value, expected) => {
    const { user } = openApp();
    await user.selectOptions(screen.getByLabelText(label), value);
    expect(screen.getByText(/\d+ match/).textContent).toBe(expected);
  });

  it.each([
    ['Prefer No-NC (optional)', '0 match · 200 check / 283'],
    ['Prefer No VPD (optional)', '0 match · 249 check / 283'],
  ])('%s', async (label, expected) => {
    const { user } = openApp();
    await user.click(screen.getByLabelText(label));
    expect(screen.getByText(/\d+ match/).textContent).toBe(expected);
  });

  it('explains a mismatch in the details', async () => {
    const { user } = openApp('/?q=aalen');
    await user.selectOptions(screen.getByLabelText('German GPA (optional)'), '3.0');
    expect(within(rowOf(AALEN_MARKETING.name)).getByText('Mismatch')).toBeTruthy();
    await user.click(button(AALEN_MARKETING.name));
    const drawer = screen.getByRole('dialog');
    expect(drawer.textContent)
      .toContain('Profile check: Does not match one or more profile criteria');
    expect(drawer.textContent).toContain('German grade: not met. Yours: 3.0. Program: 2.5 or better.');
  });

  it('sorts by match', async () => {
    const { user } = openApp();
    await user.selectOptions(screen.getByLabelText('German GPA (optional)'), '1.5');
    await user.selectOptions(screen.getByLabelText('Your IELTS score (optional)'), '7.5');
    await user.selectOptions(screen.getByLabelText('GRE score (optional)'), 'yes');
    await user.click(within(document.querySelector('thead')!).getByRole('button', { name: 'Match' }));
    expect(rows().every((r) => r.textContent!.includes('Matches profile'))).toBe(true);
  });

  it('calls a replaced program and a closed program closed, not a match', async () => {
    store('shortlist', [RETIRED.id, CLOSED.id]);
    const { user } = openApp('/#shortlist');
    await user.selectOptions(screen.getByLabelText('GRE score (optional)'), 'yes');
    const replaced = rowOf(`${RETIRED.name} (check with the university for updates)`);
    expect(replaced.textContent).toContain('Program replaced');
    expect(within(replaced).getByText('Closed')).toBeTruthy();
    expect(rowOf(CLOSED.name).textContent).toContain('Closed for summer 2027');
    expect(within(rowOf(CLOSED.name)).getByText('Closed')).toBeTruthy();
  });
});
