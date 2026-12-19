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

const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? '3000'}`;

/** The ports and the budget are in one place so the two runners agree. */
const PORT = Number(process.env.E2E_PORT ?? '3000');

/**
 * The performance spec, which is measured on its own.
 *
 * It is kept out of the functional projects and given projects of its own, so
 * that `pnpm run test:e2e` can run everything at once while
 * `pnpm run test:performance` measures one thing at a time.
 */
const PERFORMANCE = '**/performance.spec.ts';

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
      testIgnore: PERFORMANCE,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile',
      testIgnore: PERFORMANCE,
      use: { ...devices['Pixel 7'] },
    },
    /**
     * The performance budget, on its own.
     *
     * A budget is a measurement, and a measurement taken while other tests are
     * competing for the same cores is a measurement of the machine. The
     * performance projects are therefore kept apart from the functional ones
     * and are run one at a time, so the number that is recorded is the
     * number the site produced.
     */
    {
      name: 'performance',
      testMatch: PERFORMANCE,
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'performance-mobile',
      testMatch: PERFORMANCE,
      fullyParallel: false,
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
