import { expect, test } from '@playwright/test';

import {
  CRASH_MARKERS,
  DEMO_ROUTES,
  QA_ROUTE_DESTINATIONS,
  QA_ROUTES,
  horizontalOverflow,
  visibleText,
  waitForRendered,
  watchForProblems,
} from './support';

/**
 * Every route, opened the way a stranger opens it.
 *
 * The site is built without a backend for these tests, which is the most
 * deterministic form the site has: the same records every time, no network,
 * no account, no money. What is under test is the surface itself - whether
 * the route answers, whether it renders something, whether the browser
 * reports a failure, and whether the layout holds.
 */
test.describe('every route answers', () => {
  for (const route of QA_ROUTES) {
    test(route, async ({ page }, testInfo) => {
      const problems = watchForProblems(page);

      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      await waitForRendered(page);

      // The route answers. A 404 or a 500 is a failure of the route.
      expect(response, route + ' returned no response').not.toBeNull();
      const status = response!.status();
      expect(status, route + ' answered ' + status).toBeLessThan(400);

      // It renders something a person could read.
      const text = await visibleText(page);
      expect(text.length, route + ' rendered nothing').toBeGreaterThan(40);

      // It did not crash on the way there. The pages that show the error
      // state as a specimen are exempt from this reading only.
      if (!DEMO_ROUTES.includes(route as (typeof DEMO_ROUTES)[number])) {
        for (const marker of CRASH_MARKERS) {
          expect(text, route + ' shows "' + marker + '"').not.toContain(marker);
        }
      }

      // The browser did not raise an error.
      expect(problems.pageErrors, route + ' threw ' + problems.pageErrors.join(' | ')).toEqual([]);
      expect(
        problems.consoleErrors,
        route + ' logged ' + problems.consoleErrors.join(' | '),
      ).toEqual([]);
      expect(
        problems.failedRequests,
        route + ' could not load ' + problems.failedRequests.join(' | '),
      ).toEqual([]);
      expect(
        problems.badResponses,
        route + ' received ' + problems.badResponses.join(' | '),
      ).toEqual([]);

      // It stayed where it was asked to stay, or followed a documented
      // signed-out redirect that is part of the public route behavior.
      const expectedDestination = QA_ROUTE_DESTINATIONS[route] ?? route;
      await page.waitForURL((url) => url.pathname === expectedDestination);
      const landed = new URL(page.url()).pathname;
      expect(landed, route + ' landed at ' + landed).toBe(expectedDestination);

      // It fits the screen.
      const overflow = await horizontalOverflow(page);
      expect(overflow, route + ' overflows by ' + overflow + 'px').toBeLessThanOrEqual(1);

      // The evidence: a picture of what a visitor sees.
      await testInfo.attach('route-' + route.replace(/[^a-z0-9]+/gi, '_'), {
        body: await page.screenshot({ fullPage: true }),
        contentType: 'image/png',
      });
    });
  }
});

test.describe('routes with a record in them', () => {
  test('a listing, an agency and an agent all open by their own identifier', async ({ page }) => {
    const problems = watchForProblems(page);

    // The identifiers are discovered the way a visitor finds them: by
    // following the links the public site publishes.
    await page.goto('/listings');
    const listingHref = await page.locator('a[href^="/listings/"]').first().getAttribute('href');
    expect(listingHref, 'the results page publishes no listing links').toBeTruthy();

    await page.goto('/agencies');
    const agencyHref = await page.locator('a[href^="/agencies/"]').first().getAttribute('href');
    expect(agencyHref, 'the agencies page publishes no agency links').toBeTruthy();

    const agentHref = await page.locator('a[href^="/agents/"]').first().getAttribute('href');
    expect(agentHref, 'the agencies page publishes no agent links').toBeTruthy();

    const targets = [listingHref!, agencyHref!, agentHref!];

    for (const target of targets) {
      const response = await page.goto(target, { waitUntil: 'domcontentloaded' });
      await waitForRendered(page);
      expect(response!.status(), target + ' answered ' + response!.status()).toBeLessThan(400);

      const text = await visibleText(page);
      expect(text.length, target + ' rendered nothing').toBeGreaterThan(40);

      for (const marker of CRASH_MARKERS) {
        expect(text, target + ' shows "' + marker + '"').not.toContain(marker);
      }

      expect(problems.pageErrors, target + ' threw').toEqual([]);
    }
  });
});

test.describe('the protected areas, seen from outside', () => {
  const protectedRoutes = [
    '/dashboard',
    '/admin',
    '/admin/users',
    '/admin/payments',
    '/admin/security',
    '/dashboard/properties',
    '/dashboard/team',
    '/dashboard/financials',
    '/wallet',
    '/saved',
    '/passes',
    '/viewings',
  ];

  for (const route of protectedRoutes) {
    test(route + ' does not leak records to a stranger', async ({ page }) => {
      const problems = watchForProblems(page);

      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      await waitForRendered(page);
      expect(response!.status(), route + ' answered ' + response!.status()).toBeLessThan(500);

      const text = await visibleText(page);

      // The page may render its chrome, and it may say that nobody is
      // signed in. It may not carry records that belong to an account.
      expect(text.length, route + ' rendered nothing').toBeGreaterThan(0);

      // The sample data carries these markers. None of them may appear on a
      // screen that belongs to an account, because none of them is public.
      const leaks = ['Agency Owner', 'agency-owner', 'Mukono', 'verified agency'];
      for (const leak of leaks) {
        if (route === '/dashboard' && leak === 'Agency Owner') continue;
        expect(
          text.toLowerCase(),
          route + ' shows "' + leak + '" to somebody who has not signed in',
        ).not.toContain(leak.toLowerCase());
      }

      expect(problems.pageErrors, route + ' threw').toEqual([]);
    });
  }
});
