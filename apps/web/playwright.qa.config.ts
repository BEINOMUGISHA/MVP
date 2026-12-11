import { defineConfig, devices } from '@playwright/test';

/**
 * The QA browser configuration.
 *
 * It runs the QA department's own suite rather than the product's, across
 * the three shapes a page has to survive. The site under test is built
 * without a backend, which is the most deterministic form of the site: the
 * same records every run, no account, no money, no network.
 */
const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const PORT = 3000;

export default defineConfig({
  testDir: './e2e/qa',
  testMatch: '**/*.spec.ts',

  timeout: 90_000,
  expect: { timeout: 15_000 },

  fullyParallel: true,
  retries: 0,
  workers: 4,

  reporter: [['list'], ['json', { outputFile: '../../docs/QA/.qa-results.json' }]],

  use: {
    baseURL,
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  projects: [
    {
      name: 'qa-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'qa-tablet',
      // The responsive spec sets its own viewport, and the crawl records one
      // pass; neither needs to run three times.
      testIgnore: ['**/responsive.spec.ts', '**/crawl.spec.ts'],
      use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } },
    },
    {
      name: 'qa-mobile',
      testIgnore: ['**/responsive.spec.ts', '**/crawl.spec.ts'],
      use: { ...devices['Pixel 7'] },
    },
  ],

  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'node ../../tools/e2e/prepare.mjs --serve',
        url: 'http://localhost:' + PORT,
        reuseExistingServer: true,
        timeout: 900_000,
        stdout: 'pipe',
        stderr: 'pipe',
      },
});
