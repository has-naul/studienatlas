import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      // A copy of the data from 29 December 2026, so that new data does not break the tests.
      // `npm run check-data` checks the real file. Renew the copy only when the data format changes.
      { find: /^.*\/data\/programs\.json$/, replacement: fileURLToPath(new URL('./tests/fixtures/programs.json', import.meta.url)) },
    ],
  },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    env: { TZ: 'UTC' },
    testTimeout: 30_000,
    restoreMocks: true,
  },
});
