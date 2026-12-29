import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AALEN_ELECTRICAL, AALEN_MARKETING, RETIRED, button, count, nav, openApp, rowOf, rows, store, stored,
} from './helpers';

describe('calendar', () => {
  const months = () => [...document.querySelectorAll('main section h2')].map((h) => h.textContent);

  // Existing fault, fixed in T9: the calendar opens on months whose dates have passed.
  it('lists every month from the earliest date, starting in the past', async () => {
    const { user } = openApp();
    await user.click(nav('Deadline calendar'));
    expect(window.location.hash).toBe('#calendar');
    expect(months()).toEqual([
      'November 2026(20 deadlines)', 'December 2026(40 deadlines)', 'January 2027(54 deadlines)',
      'February 2027(18 deadlines)', 'March 2027(26 deadlines)', 'April 2027(26 deadlines)',
      'May 2027(49 deadlines)', 'June 2027(17 deadlines)', 'July 2027(19 deadlines)',
      'August 2027(3 deadlines)', 'September 2027(2 deadlines)', 'October 2027(3 deadlines)',
      'November 2027(1 deadline)', 'Without a dated cutoff (15)',
    ]);
    const first = document.querySelector('main section li')!;
    expect(first.textContent).toMatch(/^30Past/);
    expect(screen.queryByPlaceholderText(/^Search university/)).toBeNull();
  });

  it('counts the days to coming dates', () => {
    openApp('/#calendar');
    const item = screen.getByRole('button', { name: `${AALEN_MARKETING.name} (M.A.)` }).closest('li')!;
    expect(item.textContent).toMatch(/^1576d/);
  });

  it('narrows to the shortlist, saves from the list and opens details', async () => {
    const { user } = openApp('/#calendar');
    await user.click(button('Shortlisted only (0)'));
    expect(screen.getByText(/^No shortlisted programs yet/)).toBeTruthy();
    await user.click(button('All programs (283)'));
    const title = `${AALEN_MARKETING.name} (M.A.)`;
    const item = screen.getByRole('button', { name: title }).closest('li')!;
    await user.click(within(item).getByRole('button', { name: 'Shortlist' }));
    expect(stored('shortlist')).toEqual([AALEN_MARKETING.id]);
    await user.click(button('Shortlisted only (1)'));
    expect(months()).toEqual(['March 2027(1 deadline)']);
    await user.click(button(title));
    expect(screen.getByRole('dialog', { name: AALEN_MARKETING.name })).toBeTruthy();
  });
});

describe('profile', () => {
  it('shows matches once a value is set, hides mismatches on request, and clears', async () => {
    const { user } = openApp();
    const bar = within(screen.getByRole('region', { name: 'My eligibility profile' }));
    expect(document.querySelector('thead')!.textContent).not.toContain('Match');
    await user.selectOptions(bar.getByLabelText('Your IELTS score (optional)'), '6.5');
    expect(bar.getByText(/225 match/).textContent).toBe('225 match · 9 check / 283');
    expect(document.querySelector('thead')!.textContent).toContain('Match');
    expect(within(rowOf(AALEN_MARKETING.name)).getByText('Matches profile')).toBeTruthy();
    expect(stored('profile').ielts).toBe('6.5');
    expect(count()).toBe(283);

    await user.click(bar.getByLabelText('Hide mismatches'));
    expect(count()).toBe(234);
    await user.click(bar.getByRole('button', { name: 'Clear profile' }));
    expect(count()).toBe(283);
    expect(stored('profile')).toMatchObject({ ielts: '', eligibleOnly: false });
  });

  it.each([
    ['German GPA (optional)', '2.5', '181 match · 83 check / 283'],
    ['GRE score (optional)', 'no', '222 match · 61 check / 283'],
    ['Max annual tuition / fees (optional)', '3000', '223 match · 1 check / 283'],
    ['Target intake (optional)', 'summer', '168 match / 283'],
  ])('%s', async (label, value, expected) => {
    const { user } = openApp();
    await user.selectOptions(screen.getByLabelText(label), value);
    expect(screen.getByText(/\d+ match/).textContent).toBe(expected);
  });

  it.each([
    ['Prefer No-NC (optional)', '207 match / 283'],
    ['Prefer No VPD (optional)', '220 match · 3 check / 283'],
  ])('%s', async (label, expected) => {
    const { user } = openApp();
    await user.click(screen.getByLabelText(label));
    expect(screen.getByText(/\d+ match/).textContent).toBe(expected);
  });

  it('explains a mismatch in the details', async () => {
    const { user } = openApp();
    await user.selectOptions(screen.getByLabelText('German GPA (optional)'), '3.0');
    expect(within(rowOf(AALEN_MARKETING.name)).getByText('Mismatch')).toBeTruthy();
    await user.click(button(AALEN_MARKETING.name));
    const drawer = screen.getByRole('dialog');
    expect(drawer.textContent)
      .toContain('Profile check: Does not match one or more profile criteria');
    expect(drawer.textContent).toContain('Needs German GPA ≤ 2.5 (yours: 3.0)');
  });

  it('sorts by match', async () => {
    const { user } = openApp();
    await user.selectOptions(screen.getByLabelText('Target intake (optional)'), 'summer');
    await user.click(within(document.querySelector('thead')!).getByRole('button', { name: 'Match' }));
    expect(rows().every((r) => r.textContent!.includes('Matches profile'))).toBe(true);
  });

  // Existing fault, fixed in T6: replaced and closed programs are shown as matches.
  it('calls a replaced program and a closed program a match', async () => {
    store('shortlist', [RETIRED.id, AALEN_ELECTRICAL.id]);
    const { user } = openApp('/#shortlist');
    await user.selectOptions(screen.getByLabelText('GRE score (optional)'), 'yes');
    const replaced = rowOf(`${RETIRED.name} (check with the university for updates)`);
    expect(replaced.textContent).toContain('Program replaced');
    expect(within(replaced).getByText('Matches profile')).toBeTruthy();
    expect(rowOf(AALEN_ELECTRICAL.name).textContent).toContain('15 Dec 2026');
    expect(within(rowOf(AALEN_ELECTRICAL.name)).getByText('Matches profile')).toBeTruthy();
  });
});
