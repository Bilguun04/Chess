import { defineConfig, devices } from '@playwright/test';

/** Separate from Vite's dev (5173) and preview (4173) defaults, so a running dev server is untouched. */
const PORT = 4317;
const isCI = Boolean(process.env['CI']);

/**
 * End-to-end tests run against the production build served by `vite preview`, which
 * runs the real Worker and static-asset headers locally. /api/import is mocked per test;
 * Stockfish is the real WebAssembly engine.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  // A whole game is analyzed by the real engine in some tests.
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  // Each test runs a CPU-bound engine; too many at once slows every search.
  workers: isCI ? 2 : 3,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
    // Safari's engine. Needs system libraries: `npx playwright install --with-deps webkit`.
    { name: 'mobile-webkit', use: { ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}`,
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
});
