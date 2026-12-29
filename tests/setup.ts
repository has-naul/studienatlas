import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

export const NOW = '2026-12-29T12:00:00Z';

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  // Only the date is fixed; timers stay real so user-event and toasts work normally.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(NOW) });
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  Element.prototype.scrollIntoView = vi.fn();
  window.print = vi.fn();
  localStorage.clear();
  document.documentElement.classList.remove('dark');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
