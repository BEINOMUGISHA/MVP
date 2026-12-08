import { expect, test } from '@playwright/test';

import budgets from './performance-budgets.json';

/**
 * How fast the public pages are.
 *
 * The numbers are in `performance-budgets.json`, so the budget is a thing a
 * team can argue about rather than a number buried in a test.
 *
 * What is measured:
 *
 *  - **the time to the first byte** — how long the server takes to begin
 *    answering. This is the part the platform controls.
 *  - **the time to the content** — how long it takes for the page to be
 *    readable.
 *  - **the weight of the page** — how many bytes were transferred. A page
 *    that quietly grows by a megabyte is a page that gets slower for
 *    everybody on a slow connection, and nobody notices the day it happens.
 */

interface Budget {
  timeToFirstByteMs: number;
  domContentLoadedMs: number;
  loadMs: number;
  transferBytes: number;
}

const routes = budgets.routes as Record<string, Budget | undefined>;

test.describe('the public pages are fast enough', () => {
  for (const [route, budget] of Object.entries(routes)) {
    test(`${route} stays inside its budget`, async ({ page, browser }) => {
      // The budget file is the source of truth; a route without one is a
      // mistake in the file rather than a test to skip.
      expect(budget, `${route} has no budget`).toBeDefined();

      const limits = budget as Budget;

      // Warm the route first.
      //
      // The first request a fresh server answers for a dynamic route pays
      // for loading the modules and rendering the page for the first time.
      // That cost is paid once, on a cold server, and it is not what a
      // visitor experiences — a visitor arrives at a server that has been
      // running. The budget is about the steady state, so the route is
      // warmed before it is measured.
      await page.request.get(route);
      await page.goto(route, { waitUntil: 'load' });

      // The photographs are warmed as well, and for the same reason.
      //
      // Next.js decodes, resizes and re-encodes a photograph the first time
      // it is asked for it, and that work happens on the server. It is paid
      // once per photograph — on a deployment, the image cache is warm for
      // hours — and it is not what a visitor experiences. Measuring the cold
      // resize rather than the page turns the budget into a measurement of
      // how fast the machine can decode an image, which is not a thing the
      // platform controls and not a thing a visitor waits for.
      await page.goto(route, { waitUntil: 'load' });

      // The measurement is taken in a fresh context.
      //
      // The warming above has filled the browser's cache, and a page served
      // from that cache transfers nothing. Counting the bytes of a cached
      // page would make the weight budget meaningless, so the measurement
      // starts from an empty cache and downloads everything again — the
      // bytes counted are the bytes a visitor actually downloads.
      const context = await browser.newContext({
        viewport: page.viewportSize() ?? { width: 1440, height: 900 },
        userAgent: await page.evaluate(() => navigator.userAgent),
        deviceScaleFactor: await page.evaluate(() => window.devicePixelRatio),
        isMobile: await page.evaluate(() => navigator.maxTouchPoints > 0),
      });

      const fresh = await context.newPage();
      await fresh.goto(route, { waitUntil: 'load' });

      const measurements = await fresh.evaluate(() => {
        const navigation = performance.getEntriesByType('navigation')[0] as
          PerformanceNavigationTiming | undefined;

        const resources = performance.getEntriesByType('resource');

        const transferBytes = resources.reduce((total, resource) => {
          return total + (resource as PerformanceResourceTiming).transferSize;
        }, 0);

        return {
          timeToFirstByteMs: navigation ? navigation.responseStart - navigation.startTime : 0,
          domContentLoadedMs: navigation
            ? navigation.domContentLoadedEventEnd - navigation.startTime
            : 0,
          loadMs: navigation ? navigation.loadEventEnd - navigation.startTime : 0,
          transferBytes,
          resourceCount: resources.length,
        };
      });

      await context.close();

      expect(measurements.timeToFirstByteMs).toBeLessThanOrEqual(limits.timeToFirstByteMs);
      expect(measurements.domContentLoadedMs).toBeLessThanOrEqual(limits.domContentLoadedMs);
      expect(measurements.loadMs).toBeLessThanOrEqual(limits.loadMs);
      expect(measurements.transferBytes).toBeLessThanOrEqual(limits.transferBytes);
    });
  }

  test('the home page does not pull in a script nobody asked for', async ({ page }) => {
    const scripts: string[] = [];

    page.on('request', (request) => {
      if (request.resourceType() === 'script') scripts.push(request.url());
    });

    await page.goto('/', { waitUntil: 'load' });

    // The monitoring and the analytics scripts are expected. A heap of
    // third-party scripts is not: every one of them is a third party holding
    // a record of who visited.
    const thirdParty = scripts.filter((url) => {
      if (!/^https?:\/\//.test(url)) return false;

      // The hostname, not the host: the host carries the port, and a site
      // served on a port is still the same site.
      const hostname = new URL(url).hostname;

      const isThisMachine =
        hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

      return !isThisMachine && !hostname.endsWith('.vercel.app');
    });

    expect(thirdParty).toEqual([]);
  });
});
