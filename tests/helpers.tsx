import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { vi } from 'vitest';
import App from '../src/App';
import { programsFor } from '../src/utils/programs';
import { NOW } from './setup';

export const PREFIX = 'studienatlas-react:';

export function store(key: string, value: unknown) {
  localStorage.setItem(PREFIX + key, JSON.stringify(value));
}

export function stored(key: string) {
  const raw = localStorage.getItem(PREFIX + key);
  return raw === null ? null : JSON.parse(raw);
}

/** Opens the app at an address, the way main.tsx mounts it. */
export function openApp(address = '/') {
  window.history.replaceState(null, '', address);
  const user = userEvent.setup();
  const view = render(
    <StrictMode>
      <App />
    </StrictMode>
  );
  return { user, ...view };
}

/** Rows of the results table, across both result groups. */
export function rows(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('main tbody tr')];
}

export function rowOf(name: string): HTMLElement {
  const row = rows().find((r) => within(r).queryByRole('button', { name }));
  if (!row) throw new Error(`No row for ${name}`);
  return row;
}

/** The line "Showing 1–25 of 283 programs" above the results. */
export function summary(): string {
  const el = [...document.querySelectorAll('main span')].find((s) =>
    s.textContent?.startsWith('Showing ')
  );
  return el?.textContent ?? '';
}

export function count(): number {
  return Number(summary().match(/of (\d+) program/)?.[1] ?? NaN);
}

export function filterBox(label: string): HTMLElement {
  const summaryEl = [...document.querySelectorAll('summary')].find((s) =>
    s.getAttribute('aria-label')?.startsWith(`${label}: `)
  );
  if (!summaryEl) throw new Error(`No filter ${label}`);
  return summaryEl.closest('details')!;
}

export function nav(name: 'Explorer' | 'Shortlist' | 'Deadline calendar'): HTMLElement {
  const bar = document.querySelector<HTMLElement>('nav[aria-label="Primary navigation"]')!;
  return within(bar).getByText(name, { exact: false, selector: 'button' });
}

export function button(name: string | RegExp): HTMLElement {
  return screen.getByRole('button', { name });
}

/** Catches files the app offers for download. */
export function captureDownloads() {
  const files: { name: string; blob: Blob }[] = [];
  let last: Blob;
  URL.createObjectURL = vi.fn((blob: Blob) => {
    last = blob;
    return 'blob:test';
  }) as typeof URL.createObjectURL;
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement
  ) {
    files.push({ name: this.download, blob: last });
  });
  return files;
}

export function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(new TextDecoder('utf-8', { ignoreBOM: true }).decode(reader.result as ArrayBuffer));
    reader.onerror = reject;
    reader.readAsArrayBuffer(blob);
  });
}

/** The cells of one line of the CSV export. */
export const cells = (line: string) =>
  [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map((m) => m[1].replaceAll('""', '"'));

/** All programs as a non-EU student sees them at the fixed test time, for any intake. */
export const basePrograms = programsFor({ group: 'non_eu', intake: 'all' }, new Date(NOW));

// Programs used by the tests, from tests/fixtures/programs.json.
export const AALEN_MARKETING = {
  id: '9129',
  name: 'Master of Arts in Marketing and Artificial Intelligence',
};
export const AALEN_ELECTRICAL = {
  id: '10532',
  name: 'Master of Engineering in Electrical Engineering',
};
export const RETIRED = { id: '4556', name: 'Management & Data Science' };
export const CLOSED = { id: '9841', name: 'Automotive Software Engineering, MEng' };
