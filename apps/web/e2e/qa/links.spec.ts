import { expect, test } from '@playwright/test';

import { QA_ROUTES, waitForRendered } from './support';

/**
 * Every link the site publishes, and whether it goes anywhere.
 *
 * A link that points at a page the application does not serve is a broken
 * link: a visitor clicks it and gets a 404. The page that carries it may
 * look perfect and the test that checks the page still passes, so the link
 * has to be followed to be judged.
 *
 * The links are collected from the rendered pages and then requested one by
 * one, which is the only way to know whether the destination answers.
 */

const PUBLIC_ROUTES = QA_ROUTES.filter(
  (route) => !route.startsWith('/dashboard') && !route.startsWith('/admin'),
);

test.describe('every link the site publishes', () => {
  test('goes somewhere that answers', async ({ page, request }) => {
    /**
     * This test does two sweeps' worth of work: it renders every public page
     * to collect the links, and then it requests every one of them and waits
     * for each answer. The default budget — one page load — is smaller than
     * the work, so on a busy machine the test was failing on time, before it
     * had asked a single link whether it answers.
     *
     * The judgement is not loosened by this. Every link is still requested,
     * and a link that answers with an error still fails the test. Only the
     * time the work is given has been made to match what the work takes:
     * the sweep alone runs to about seventy seconds here, and the sweep with
     * the requests on top of it to about eighty. The sibling inventory
     * spec, which sweeps the same pages, has always budgeted for this.
     */
    test.setTimeout(10 * 60_000);

    const hrefs = new Set<string>();

    for (const route of PUBLIC_ROUTES) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await waitForRendered(page);

      const found = await page.evaluate(() =>
        [...document.querySelectorAll('a[href]')].map(
          (element) => (element as HTMLAnchorElement).getAttribute('href') ?? '',
        ),
      );

      for (const href of found) {
        if (!href.startsWith('/')) continue;
        if (href.startsWith('//')) continue;
        const clean = (href.split('#')[0] ?? '').split('?')[0] ?? '';
        if (!clean || clean === '/') continue;
        hrefs.add(clean);
      }
    }

    expect(hrefs.size, 'the site publishes no internal links at all').toBeGreaterThan(20);

    const broken: string[] = [];

    for (const href of [...hrefs].sort()) {
      const response = await request.get(href, { maxRedirects: 5 });
      const status = response.status();

      if (status >= 400) broken.push(href + ' -> ' + status);
    }

    expect(broken.length, broken.length + ' broken links: ' + broken.join(' | ')).toBe(0);
  });

  test('are not placeholders', async ({ page }) => {
    /**
     * The same sweep, for the same reason: it renders every public page and
     * reads every control on it, which takes longer than the default budget
     * allows on a machine that is doing anything else at the time.
     */
    test.setTimeout(10 * 60_000);

    const placeholders: string[] = [];

    // The design-system page is a reference sheet: its links point at the
    // sections of the page itself, and the one control that does nothing is
    // on it deliberately, to show what a field's action looks like. It is a
    // demonstration, not a journey, so it is not judged as one.
    const judged = PUBLIC_ROUTES.filter((route) => route !== '/design-system');

    for (const route of judged) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await waitForRendered(page);

      const found = await page.evaluate(() =>
        [...document.querySelectorAll('a[href]')].map((element) => ({
          href: (element as HTMLAnchorElement).getAttribute('href') ?? '',
          name: ((element as HTMLAnchorElement).textContent ?? '').trim().slice(0, 60),
        })),
      );

      for (const link of found) {
        const href = link.href.trim();
        if (href === '' || href === '#' || href.toLowerCase().startsWith('javascript:')) {
          placeholders.push(route + ' -> "' + link.name + '" -> ' + href);
        }
      }
    }

    expect(
      placeholders.length,
      placeholders.length + ' placeholder links: ' + placeholders.slice(0, 20).join(' | '),
    ).toBe(0);
  });
});
