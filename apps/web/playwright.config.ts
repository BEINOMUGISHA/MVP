import { defineConfig, devices } from '@playwright/test';

/**
 * The browser-level test configuration.
 *
 * The tests run against a production build of the site, because a development
 * build measures nothing useful: it compiles every module on the first
 * request, serves unminified JavaScript and never caches what it serves.
 *
 * The site is built without a backend on purpose. When no Convex deployment
 * is configured the site runs on its own fixtures and says so, plainly, on
 * every page that shows data. That makes the suite deterministic, offline and
 * fast — and it tests the one journey that must work for a stranger who has
 * never signed in.
 *
 * To run the same tests against a deployed site, set `E2E_BASE_URL`:
 *
 *   E2E_BASE_URL=https://webinfo-net.ug pnpm --filter @webinfo-net/web test:e2e
 */

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

/** The ports and the budget are in one place so the two runners agree. */
const PORT = 3000;

/**
 * The browser to drive.
 *
 * Playwright launches the build it downloaded itself, which is the right
 * answer on a machine and in a pipeline where `npx playwright install
 * chromium` has been run.
 *
 * Some machines cannot reach the browser download — a blocked CDN, a
 * restricted network — and some already have a Chromium that would do.
 * `PLAYWRIGHT_CHROMIUM_PATH` names that browser, and it is used in place of
 * the downloaded one.
 *
 *   PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome pnpm run test:e2e
 */
const chromiumPath = process.env.PLAYWRIGHT_CHROMIUM_PATH;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.ts',

  /** A page that never loads is a failure, not a slow test. */
  timeout: 45_000,
  expect: { timeout: 15_000 },

  /** The tests do not share state, so they may run together. */
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,

  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report' }]]
    : [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],

  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'off',
    launchOptions: chromiumPath ? { executablePath: chromiumPath } : {},
  },

  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
    },
  ],

  /**
   * The site under test.
   *
   * The build happens before the tests, in the `test:e2e` script, so that a
   * cold compile — which takes minutes — is not counted against the time
   * the server is given to start.
   *
   * When `E2E_BASE_URL` points somewhere else, the site is already running
   * and this is skipped — the tests run against that deployment instead.
   */
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `node ../../tools/e2e/prepare.mjs --serve`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: !process.env.CI,
        timeout: 600_000,
        stdout: 'pipe',
        stderr: 'pipe',
      },
});
