// Small interactions in the page that an independent check found untested.
import { act, fireEvent, renderHook, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useToast } from '../src/hooks/useToast';
import { basePrograms } from '../src/utils/programs';
import { button, count, filterBox, openApp, summary } from './helpers';

it('links a card to the portal and to the web page of the program', async () => {
  const { user } = openApp('/?q=munchen');
  await user.click(button('Cards'));
  const [card] = document.querySelectorAll<HTMLElement>('main article');
  const program = basePrograms.find((p) => card.textContent!.includes(p.name))!;
  expect(program.portal_url).not.toBe(program.url);
  expect(within(card).getByRole('link', { name: 'Portal' }).getAttribute('href')).toBe(program.portal_url);
  expect(within(card).getByRole('link', { name: 'Webpage' }).getAttribute('href')).toBe(program.url);
});

it('reads the exam filter from a link', () => {
  openApp('/?exam=Test+%2B+Interview');
  expect(count()).toBe(18);
  expect(within(filterBox('Exam / interview')).getByLabelText('Test + Interview')).toHaveProperty('checked', true);
  expect(window.location.search).toBe('?exam=Test+%2B+Interview');
});

it('closes an open filter menu when another control is clicked', async () => {
  const { user } = openApp('/?q=aalen');
  await user.click(filterBox('City').querySelector('summary')!);
  await user.click(within(filterBox('City')).getByLabelText('Berlin'));
  expect(filterBox('City')).toHaveProperty('open', true);
  await user.click(screen.getByPlaceholderText(/^Search university, course/));
  expect(filterBox('City')).toHaveProperty('open', false);
});

it('closes the column menu when the page outside it is clicked', async () => {
  const { user } = openApp('/?q=aalen');
  await user.click(button('Hide / show columns'));
  await user.click(screen.getByText('Visible columns'));
  expect(screen.queryByText('Visible columns')).toBeTruthy();
  await user.click(document.querySelector('footer')!);
  expect(screen.queryByText('Visible columns')).toBeNull();
});

it('goes back to page 1 when the sorting or its direction changes', () => {
  openApp();
  const sort = () => within(document.querySelector('thead')!).getByRole('button', { name: 'QS' });
  for (let i = 0; i < 2; i++) {
    fireEvent.click(button('Next'));
    expect(summary()).toBe('Showing 26–50 of 283 programs');
    fireEvent.click(sort());
    expect(summary()).toBe('Showing 1–25 of 283 programs');
  }
});

it('hides a message after 3.5 seconds, counted from the latest message', () => {
  vi.useRealTimers(); // drops the date-only clock from setup.ts
  vi.useFakeTimers();
  const { result } = renderHook(() => useToast());
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  act(() => result.current.showToast('First'));
  wait(3000);
  act(() => result.current.showToast('Second'));
  wait(3499);
  expect(result.current.toast).toBe('Second');
  wait(1);
  expect(result.current.toast).toBeNull();
});
