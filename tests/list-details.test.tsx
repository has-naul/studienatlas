// The program list and details: open programs first, the clock, subjects, sources and links (T7).
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { StudentGroup } from '../src/rules/deadlines';
import type { Program } from '../src/types';
import { isSurelyClosed, programsFor, sortPrograms } from '../src/utils/programs';
import {
  AALEN_MARKETING, CLOSED, RETIRED, basePrograms, button, count, filterBox, nav, openApp, rowOf, rows, store, summary,
} from './helpers';
import { NOW } from './setup';

// Counts how often a program name is drawn.
const drawn = vi.hoisted(() => ({ names: 0 }));
vi.mock('../src/components/ProgramName', () => ({
  ProgramName: ({ program }: { program: Program }) => {
    drawn.names++;
    return program.name;
  },
}));

const noProfile = {
  germanGpa: '', ielts: '', hasGre: 'any', maxTuition: '', intake: 'all',
  preferNoNc: false, preferNoVpd: false, eligibleOnly: false,
} as const;
const search = () => new URLSearchParams(window.location.search);
const dialog = () => screen.queryByRole('dialog');

describe('open programs first', () => {
  it('orders by status, then by the nearest closing date', () => {
    const list = sortPrograms(basePrograms, 'open', 1, noProfile).filter((p) => !isSurelyClosed(p));
    const labels = list.map((p) => p.next.label).filter((label) => label !== 'closed');
    expect([...new Set(labels)]).toEqual(['open_now', 'closing_only', 'opens_later', 'no_date']);
    expect(labels).toEqual([...labels].sort((a, b) =>
      ['open_now', 'closing_only', 'opens_later', 'no_date'].indexOf(a) -
      ['open_now', 'closing_only', 'opens_later', 'no_date'].indexOf(b)));
    const open = list.filter((p) => p.next.label === 'open_now').map((p) => p.deadline!);
    expect(open).toEqual([...open].sort());
  });

  it.each<[StudentGroup, 'all' | 'winter' | 'summer']>([
    ['non_eu', 'all'], ['non_eu', 'winter'], ['non_eu', 'summer'], ['eu', 'all'], ['eu', 'summer'],
  ])('never hides a program that may still be open (%s, %s)', (group, intake) => {
    const programs = programsFor({ group, intake }, new Date(NOW));
    const hidden = programs.filter(isSurelyClosed);
    expect(hidden.length).toBeGreaterThan(0);
    const maybe = (p: Program) => p.deadlines.some((d) =>
      d.maybeOpenUntil && (intake === 'all' || d.record.intake === intake));
    for (const p of hidden) {
      expect(p.next.label).toBe('closed');
      expect(maybe(p)).toBe(false);
      expect(p.next.undatedIntakes).toEqual([]);
    }
  });

  it('looks at every closed deadline for a disputed date, not only at the first', () => {
    const closed = basePrograms.find((p) => isSurelyClosed(p) && p.next.deadline)!;
    const disputed = { ...closed.next.deadline!, maybeOpenUntil: '2027-01-15' };
    expect(isSurelyClosed({ ...closed, deadlines: [closed.next.deadline!, disputed] })).toBe(false);
  });

  it('hides closed programs, says how many, and shows them on request', async () => {
    const { user } = openApp();
    expect(document.querySelector('main')!.textContent).toContain('13 closed programs are hidden');
    await user.click(button('Show closed (13)'));
    expect(count()).toBe(283);
    expect(window.location.search).toBe('?closed=show');
    await user.click(button('Hide closed (13)'));
    expect(count()).toBe(270);
    expect(window.location.search).toBe('');
  });

  it('says so when a search finds only closed programs', async () => {
    const { user } = openApp('/?q=Automotive Software Engineering, MEng');
    expect(summary()).toBe('Showing 0 of 0 programs');
    expect(screen.getByText('The only program that matches is closed')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Show closed (1)' })[1]);
    expect(rowOf(CLOSED.name).textContent).toContain('Closed for summer 2027');
  });

  it('keeps a person’s own sorting and offers the way back', async () => {
    const { user } = openApp('/?closed=show');
    await user.click(within(document.querySelector('thead')!).getByRole('button', { name: 'University' }));
    expect(rows()[0].textContent).toContain('Aalen University');
    await user.click(button('Sort by open programs first'));
    expect(rows()[0].textContent).toContain('Open now');
  });

  it('never leaves saved programs out of the shortlist', () => {
    store('shortlist', [RETIRED.id, CLOSED.id]);
    openApp('/#shortlist');
    expect(count()).toBe(2);
    expect(screen.queryByRole('button', { name: /closed \(/ })).toBeNull();
  });
});

it('says that the VPD rule is unknown for EU students instead of 0', async () => {
  const { user } = openApp();
  await user.click(button('EU'));
  expect(document.querySelector('main')!.textContent).toContain('No VPD: Unknown');
});

it('moves the clock without drawing the list again', () => {
  vi.useRealTimers();
  vi.useFakeTimers({ now: new Date('2026-12-29T12:00:30Z') });
  openApp();
  const clock = () => document.querySelector('header time')!.textContent;
  expect(clock()).toBe('29 Dec, 13:00');
  drawn.names = 0;
  act(() => vi.advanceTimersByTime(120_000));
  expect(clock()).toBe('29 Dec, 13:02');
  expect(drawn.names).toBe(0);
});

describe('subject filter', () => {
  it('filters by subject, main or extra, and keeps it in the address', async () => {
    const { user } = openApp('/?closed=show');
    await user.click(within(filterBox('Subject')).getByLabelText('Cybersecurity'));
    const expected = basePrograms.filter(({ record }) =>
      record.category === 'Cybersecurity' || record.extra_categories.includes('Cybersecurity'));
    expect(count()).toBe(expected.length);
    expect(search().getAll('category')).toEqual(['Cybersecurity']);
  });

  it('finds programs without a subject, also from a link', () => {
    openApp('/?closed=show&category=none');
    expect(count()).toBe(29);
    expect(within(filterBox('Subject')).getByLabelText('Other or related subject')).toHaveProperty('checked', true);
  });
});

it('starts with closed filters on a phone and shows how many are set', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { user } = openApp('/?city=Berlin&gre=Conditional');
  const toggle = button('Filters 2 set');
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByText('All subjects')).toBeNull();
  await user.click(toggle);
  expect(screen.getByText('All subjects')).toBeTruthy();
  vi.unstubAllGlobals();
});

describe('details', () => {
  it('shows the German level with its note, the sources and the check date', () => {
    openApp('/?program=9894');
    const text = dialog()!.textContent!;
    expect(text).toContain('German level neededNo German needed · Checked twice · Not needed to apply. A2 must be proven');
    expect(text).toContain('Sources, checked on 29 Dec 2026');
    const { sources } = basePrograms.find((p) => p.id === '9894')!.record;
    const links = within(dialog()!).getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(links).toEqual(expect.arrayContaining(sources));
  });

  it('says unknown when no page gives the German level', () => {
    const { id } = basePrograms.find((p) => p.record.german_level.value === null)!;
    openApp(`/?program=${id}`);
    expect(dialog()!.textContent).toContain('German level neededNot stated. Ask the university.');
  });
});

describe('program links', () => {
  const titled = (name: string) => screen.queryByRole('dialog', { name });

  it('opens a program from its link, whatever the filters hide, and keeps the filters', async () => {
    const { user } = openApp(`/?city=Berlin&program=${RETIRED.id}#shortlist`);
    expect(dialog()!.textContent).toContain(RETIRED.name);
    await user.click(button('Close program details'));
    expect(window.location.search + window.location.hash).toBe('?city=Berlin#shortlist');
  });

  it('works with Back and Forward and never loses filters', async () => {
    const { user } = openApp('/?q=aalen');
    await user.click(button(AALEN_MARKETING.name));
    expect(window.location.search).toBe(`?q=aalen&program=${AALEN_MARKETING.id}`);
    act(() => window.history.back());
    await waitFor(() => expect(dialog()).toBeNull());
    expect(window.location.search).toBe('?q=aalen');
    await user.click(within(filterBox('City')).getByLabelText('Aalen'));
    act(() => window.history.forward());
    await waitFor(() => expect(titled(AALEN_MARKETING.name)).toBeTruthy());
    expect(window.location.search).toBe(`?q=aalen&city=Aalen&program=${AALEN_MARKETING.id}`);
    await user.click(button('Close program details'));
    await waitFor(() => expect(window.location.search).toBe('?q=aalen&city=Aalen'));
    expect(count()).toBe(4);
  });

  it('opens another program right after closing one', async () => {
    openApp('/?q=aalen');
    const [first, second] = rows().map((r) => within(r).getAllByRole('button')[0]);
    act(() => first.click());
    act(() => button('Close program details').click());
    act(() => second.click());
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(titled(second.textContent!)).toBeTruthy();
    expect(search().get('program')).toBeTruthy();
  });

  it('copies a link to the program alone', async () => {
    window.history.replaceState(null, '', '/studienatlas/');
    const { user } = openApp('/studienatlas/?q=aalen#shortlist');
    await user.click(nav('Explorer'));
    await user.click(button(AALEN_MARKETING.name));
    await user.click(button('Copy link'));
    expect(await navigator.clipboard.readText())
      .toBe(`${window.location.origin}/studienatlas/?program=${AALEN_MARKETING.id}`);
    expect(screen.getByRole('status').textContent).toBe('Link copied');
  });

  it('says what to do when the browser does not allow copying', async () => {
    const { user } = openApp(`/?program=${AALEN_MARKETING.id}`);
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('blocked'));
    await user.click(button('Copy link'));
    expect(screen.getByRole('status').textContent).toContain('Copy the address of this page instead');
  });

  it('explains an unknown id', async () => {
    const { user } = openApp('/?city=Berlin&program=999999');
    expect(titled('We could not find this program')).toBeTruthy();
    await user.click(button('Go to the list'));
    expect(dialog()).toBeNull();
    expect(window.location.search).toBe('?city=Berlin');
  });
});
