import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  AALEN_MARKETING, button, count, filterBox, openApp, rowOf, rows, stored, summary,
} from './helpers';

describe('explorer list', () => {
  it('opens on 25 of 283 programs, open ones first and closed ones hidden', () => {
    openApp();
    expect(summary()).toBe('Showing 1–25 of 271 programs');
    expect(document.body.textContent).toContain('12 closed programs are hidden Show closed (12)');
    expect(rows()).toHaveLength(25);
    expect(rows().every((row) => row.textContent!.includes('Open now'))).toBe(true);
  });

  it('counts free, unrestricted and VPD-free programs', () => {
    openApp('/?closed=show');
    expect(summary()).toBe('Showing 1–25 of 283 programs');
    expect(document.body.textContent).toContain('Free tuition: 160');
    expect(document.body.textContent).toContain('No-NC: 208 (77 not confirmed)');
    expect(document.body.textContent).toContain('No VPD: 221 (104 not confirmed)');
    expect(document.querySelector('footer')!.textContent).toContain(
      'Studienatlas · 283 Master’s Programs'
    );
  });

  it('switches to cards and back', async () => {
    const { user } = openApp();
    await user.click(button('Cards'));
    expect(document.querySelectorAll('main article')).toHaveLength(25);
    expect(rows()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Hide / show columns' })).toBeNull();
    await user.click(button('Table'));
    expect(rows()).toHaveLength(25);
  });

  it('hides and restores columns', async () => {
    const { user } = openApp();
    const heads = () => [...document.querySelectorAll('thead th')].map((h) => h.textContent);
    expect(heads()).toEqual([
      'University/Program', 'Intake', 'Deadline', 'Portal & Route', 'VPD', 'Restricted', 'IELTS',
      'GRE', 'Min GPA / Reqs', 'Exam / Interview', 'Tuition / Fees', 'App fee', 'QS/THE', 'Actions',
    ]);
    await user.click(button('Hide / show columns'));
    await user.click(screen.getByRole('checkbox', { name: 'IELTS' }));
    expect(heads()).not.toContain('IELTS');
    expect(stored('hiddenColumns')).toEqual(['ielts']);
    await user.click(button('+ IELTS'));
    expect(heads()).toContain('IELTS');
    expect(stored('hiddenColumns')).toEqual([]);
  });

  it('turns dark mode on', async () => {
    const { user } = openApp();
    expect(stored('dark')).toBe(false);
    await user.click(button('Toggle dark mode'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(stored('dark')).toBe(true);
  });
});

describe('search', () => {
  const box = () => screen.getByPlaceholderText(/^Search university, course/);

  it('narrows the list as text is typed, ignoring accents', async () => {
    const { user } = openApp();
    await user.type(box(), 'munchen');
    expect(count()).toBe(16);
    expect(window.location.search).toBe('?q=munchen');
  });

  it('offers a reset when nothing is found', async () => {
    const { user } = openApp();
    fireEvent.change(box(), { target: { value: 'zzzz' } });
    expect(summary()).toBe('Showing 0 of 0 programs');
    expect(screen.getByText('No programs match your current filters')).toBeTruthy();
    expect(button('Export CSV')).toHaveProperty('disabled', true);
    await user.click(button('Reset filters'));
    expect(count()).toBe(271);
    expect(box()).toHaveProperty('value', '');
  });
});

describe('filters', () => {
  it.each([
    ['Application route', 'Uni-assist', 71, 73, 'route=Uni-assist'],
    ['Admission restriction', 'NC (Restricted)', 71, 75, 'restricted=NC'],
    ['VPD required', 'Conditional', 39, 40, 'vpd=Conditional'],
    ['Exam / interview', 'Test + Interview', 17, 18, 'exam=Test+%2B+Interview'],
    ['City', 'Berlin', 13, 13, 'city=Berlin'],
    ['Annual tuition / fees', '€0 per year', 155, 160, 'tuitionBand=0'],
    ['Application fee', 'Free (€0)', 30, 32, 'fee=0'],
    ['IELTS requirement', '6.0 or lower', 135, 143, 'ielts=6'],
    ['GRE requirement', 'Conditional', 46, 46, 'gre=Conditional'],
  ])('%s: %s', async (label, option, notClosed, all, query) => {
    const { user } = openApp();
    await user.click(within(filterBox(label)).getByLabelText(option));
    expect(count()).toBe(notClosed);
    expect(window.location.search).toBe(`?${query}`);
    if (notClosed < all) await user.click(button(`Show closed (${all - notClosed})`));
    expect(count()).toBe(all);
    await user.click(button('Clear all filters'));
    expect(count()).toBe(notClosed < all ? 283 : 271);
    expect(window.location.search).toBe(notClosed < all ? '?closed=show' : '');
  });

  it('adds up several choices in one filter and narrows across filters', async () => {
    const { user } = openApp('/?closed=show');
    await user.click(within(filterBox('City')).getByLabelText('Berlin'));
    await user.click(within(filterBox('City')).getByLabelText('Aachen'));
    expect(count()).toBe(21);
    expect(filterBox('City').querySelector('summary')!.textContent).toBe('2 selected');
    await user.click(within(filterBox('Admission restriction')).getByLabelText('NC (Restricted)'));
    expect(count()).toBeLessThan(21);
    await user.click(within(filterBox('City')).getByText('Clear selection'));
    expect(count()).toBe(75);
  });

  it('searches the city options', async () => {
    const { user } = openApp();
    await user.click(filterBox('City').querySelector('summary')!);
    await user.type(within(filterBox('City')).getByLabelText('Search city options'), 'munch');
    expect(within(filterBox('City')).getAllByRole('checkbox', { hidden: true }).length)
      .toBeLessThan(5);
    expect(within(filterBox('City')).getByLabelText('München')).toBeTruthy();
  });

  it('filters by intake from the banner', async () => {
    const { user } = openApp('/?closed=show');
    await user.click(button('Summer (Mar/Apr)'));
    expect(count()).toBe(172);
    await user.click(button('Winter (Sep/Oct)'));
    expect(count()).toBe(282);
    await user.click(button('All intakes'));
    expect(count()).toBe(283);
  });

  it('keeps the banner intake when the other filters are cleared', async () => {
    const { user } = openApp('/?intake=summer&city=Berlin&closed=show');
    await user.click(button('Clear all filters'));
    expect(count()).toBe(172);
    expect(window.location.search).toBe('?intake=summer&closed=show');
  });

  it('filters by known deadline', () => {
    openApp();
    fireEvent.change(screen.getByLabelText('Known deadline on or before'), {
      target: { value: '2026-12-31' },
    });
    expect(count()).toBe(10);
    expect(window.location.search).toBe('?deadline=2026-12-31');
  });

  it('puts programs without a general date for the student’s group in a separate group', async () => {
    const { user } = openApp('/?intake=summer&deadline=2027-01-15');
    const text = document.querySelector('main')!.textContent!;
    const toConfirm = Number(text.match(/(\d+) with a deadline to confirm/)![1]);
    expect(toConfirm).toBeGreaterThan(0);
    expect(toConfirm).toBeLessThan(count());
    if (screen.queryByRole('button', { name: 'View group' })) {
      await user.click(button('View group'));
    }
    expect(screen.getByRole('heading', { name: 'Deadline needs confirmation' })).toBeTruthy();
    expect(rows().at(-1)!.textContent).toContain('Needs checking');
  });
});

describe('sorting', () => {
  it('sorts by a column, then reverses it', async () => {
    const { user } = openApp();
    const head = within(document.querySelector('thead')!);
    await user.click(head.getByRole('button', { name: 'QS' }));
    const up = rows()[0].textContent;
    expect(up).toContain('Technical University of Munich');
    await user.click(head.getByRole('button', { name: 'QS' }));
    expect(rows()[0].textContent).not.toBe(up);
    await user.click(head.getByRole('button', { name: 'University' }));
    expect(rows()[0].textContent).toContain('Aalen University');
    await user.click(head.getByRole('button', { name: 'University' }));
    expect(rows()[0].textContent).not.toContain('Aalen University');
  });

  it('starts with the nearest coming date when sorting by deadline', async () => {
    const { user } = openApp();
    await user.click(within(document.querySelector('thead')!).getByRole('button', { name: 'Deadline' }));
    expect(rows()[0].textContent).toContain('Expected 31 Dec 2026');
  });
});

describe('pagination', () => {
  const pager = () => within(screen.getByRole('navigation', { name: 'Pagination' }));

  it('moves between pages and stops at both ends', async () => {
    const { user } = openApp('/?closed=show');
    expect(pager().getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Prev', '1', '2', '12', 'Next',
    ]);
    expect(pager().getByRole('button', { name: 'Prev' })).toHaveProperty('disabled', true);
    await user.click(pager().getByRole('button', { name: 'Next' }));
    expect(summary()).toBe('Showing 26–50 of 283 programs');
    await user.click(pager().getByRole('button', { name: '12' }));
    expect(summary()).toBe('Showing 276–283 of 283 programs');
    expect(rows()).toHaveLength(8);
    expect(pager().getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it('changes and remembers the page size, going back to page 1', async () => {
    const { user } = openApp('/?closed=show');
    await user.click(pager().getByRole('button', { name: 'Next' }));
    await user.selectOptions(screen.getByLabelText('Programs per page'), '50');
    expect(summary()).toBe('Showing 1–50 of 283 programs');
    expect(stored('pageSize')).toBe(50);
    await user.selectOptions(screen.getByLabelText('Programs per page'), '0');
    expect(rows()).toHaveLength(283);
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull();
  });

  it('goes back to page 1 when a filter changes', async () => {
    const { user } = openApp();
    await user.click(pager().getByRole('button', { name: 'Next' }));
    await user.click(within(filterBox('Application route')).getByLabelText('Uni-assist'));
    expect(summary()).toBe('Showing 1–25 of 71 programs');
  });
});

describe('details', () => {
  it('opens from the title and closes by button, Escape and backdrop', async () => {
    const { user } = openApp('/?q=aalen');
    const open = async () => {
      await user.click(within(rowOf(AALEN_MARKETING.name)).getByRole('button', { name: AALEN_MARKETING.name }));
      return screen.getByRole('dialog', { name: AALEN_MARKETING.name });
    };
    const drawer = await open();
    expect(drawer.textContent).toContain('Aalen University · Aalen');
    expect(drawer.textContent).toContain('M.A. · Winter & Summer · 3 semesters · 90 ECTS');
    expect(drawer.textContent).toContain('Deadline15 Mar 2027');
    expect(drawer.textContent).toContain('Tuition per semester€1,500for winter 2027/28 start');
    expect(drawer.textContent).toContain('Deadlines for non-EU applicants');
    expect(within(drawer).getByRole('link', { name: 'zulassungsamt@hs-aalen.de' }))
      .toHaveProperty('href', 'mailto:zulassungsamt@hs-aalen.de');

    await user.click(button('Close program details'));
    expect(screen.queryByRole('dialog')).toBeNull();
    await open();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(await open());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('saves notes as they are typed', async () => {
    const { user } = openApp('/?q=aalen');
    await user.click(button(AALEN_MARKETING.name));
    await user.type(screen.getByLabelText(/^Personal notes/), 'Ask');
    expect(stored('notes')).toEqual({ [AALEN_MARKETING.id]: 'Ask' });
  });

  it('opens the requirements, and the details from there', async () => {
    const { user } = openApp('/?q=aalen');
    await user.click(within(rowOf(AALEN_MARKETING.name)).getByRole('button', { name: /View reqs/ }));
    const modal = screen.getByRole('dialog', { name: AALEN_MARKETING.name });
    expect(modal.textContent).toContain('Minimum GPA (German scale)≤ 2.5');
    expect(modal.textContent).toContain('Deadline: 15 Mar 2027');
    await user.click(button(/Open full program drawer/));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(button('Close program details')).toBeTruthy();
  });

  it('opens a correction form filled with the program', async () => {
    const { user } = openApp('/?q=aalen');
    await user.click(button(AALEN_MARKETING.name));
    await user.click(button('Suggest correction'));
    const form = screen.getByRole('dialog', { name: 'Suggest a correction' });
    expect(within(form).getByDisplayValue(AALEN_MARKETING.name)).toBeTruthy();
    await user.click(within(form).getByRole('button', { name: 'Close modal' }));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});

describe('header actions', () => {
  it('opens the suggestion and report forms, from the bar and from the small-screen menu', async () => {
    const { user } = openApp();
    await user.click(button('Suggest program'));
    expect(screen.getByRole('dialog', { name: 'Suggest a Master’s program' })).toBeTruthy();
    await user.click(button('Close modal'));
    await user.click(button('Report issue'));
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await user.click(button(/^Close/));
    await user.click(button(/^Open actions menu/));
    await user.click(button('Suggest a program'));
    expect(screen.queryByRole('button', { name: 'Suggest a program' })).toBeNull();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});
