// Fresenius Computer Science was listed twice, once for each city. Work saved under the old number must stay.
import { readFileSync } from 'node:fs';
import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { currentId } from '../src/utils/currentId';
import { parseBackup } from '../src/utils/backup';
import { cleanNotes, cleanShortlist } from '../src/utils/savedData';
import { openApp } from './helpers';

const saved = (key: string) => JSON.parse(localStorage.getItem(`studienatlas-react:${key}`)!);

it('lists the program once, with both cities', () => {
  const { programs } = JSON.parse(readFileSync('data/programs.json', 'utf8')) as { programs: { id: number; cities: string[] }[] };
  expect(programs.find((p) => p.id === 9953)?.cities).toEqual(['Berlin', 'Köln']);
  expect(programs.some((p) => p.id === 9954)).toBe(false);
});

it('counts two saved entries as one and keeps both notes', () => {
  expect(cleanShortlist(['9954', 9953, '1'])).toEqual({ value: ['9953', '1'], skipped: 0 });
  expect(cleanNotes({ 9953: 'Berlin', 9954: 'Cologne' })).toEqual({ value: { 9953: 'Berlin\n\nCologne' }, skipped: 0 });
  expect(cleanNotes({ 9953: ' ', 9954: 'Cologne' }).value).toEqual({ 9953: 'Cologne' });
  expect(cleanNotes({ 9953: 'Same', 9954: 'Same' }).value).toEqual({ 9953: 'Same' });
  expect(currentId('constructor')).toBe('constructor');
});

it('moves saved work to the new number when the page opens', () => {
  localStorage.setItem('studienatlas-react:shortlist', '["9954"]');
  localStorage.setItem('studienatlas-react:notes', '{"9954":"Ask about housing"}');
  openApp('/#shortlist');
  expect(screen.queryByLabelText('Saved programs that are no longer listed')).toBeNull();
  expect(saved('shortlist')).toEqual(['9953']);
  expect(saved('notes')).toEqual({ 9953: 'Ask about housing' });
});

it('opens the program from an old link and reads an old backup', () => {
  openApp('/?program=9954');
  expect(within(screen.getByRole('dialog')).getAllByText(/Fresenius/).length).toBeGreaterThan(0);
  const file = parseBackup(JSON.stringify({ app: 'Studienatlas', shortlist: ['9954'], notes: { 9954: 'x' } }));
  expect(file).toMatchObject({ backup: { shortlist: ['9953'], notes: { 9953: 'x' } } });
});
