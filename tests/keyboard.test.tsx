// Findings of the full test (T12.1): keyboard use of pop-ups and menus.
import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { basePrograms, button, openApp } from './helpers';

it('keeps the keyboard inside the requirements window and returns it afterwards', async () => {
  const { user } = openApp('/?q=aalen');
  const opener = screen.getAllByRole('button', { name: /View reqs/ })[0];
  opener.focus();
  await user.keyboard('{Enter}');
  const dialog = screen.getByRole('dialog');
  expect(dialog.contains(document.activeElement)).toBe(true);
  for (let i = 0; i < 12; i += 1) {
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(opener);
});

it('closes the column menu with Escape and returns to its button', async () => {
  const { user } = openApp('/?q=aalen');
  await user.click(button('Hide / show columns'));
  await user.tab();
  await user.keyboard('{Escape}');
  expect(screen.queryByText('Visible columns')).toBeNull();
  expect(document.activeElement).toBe(button('Hide / show columns'));
});

it('returns to the menu button after a form that was opened from the menu', async () => {
  const { user } = openApp();
  const menu = screen.getByRole('button', { name: /Open actions menu/ });
  await user.click(menu);
  await user.click(screen.getByRole('button', { name: 'Report issue / feedback' }));
  expect(within(screen.getByRole('dialog')).getAllByRole('button').length).toBeGreaterThan(0);
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(menu);
});

it('keeps the focus in the page when the row of the requirements window is gone', async () => {
  localStorage.setItem('studienatlas-react:shortlist', JSON.stringify([basePrograms[0].id]));
  const { user } = openApp('/#shortlist');
  await user.click(screen.getAllByRole('button', { name: /View reqs/ })[0]);
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Saved/ }));
  await user.keyboard('{Escape}');
  expect(document.activeElement).toBe(document.querySelector('main'));
});
