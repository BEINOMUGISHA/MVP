import { expect, test } from '@playwright/test';

import { NAVIGATION_TIMEOUT } from './support';

/**
 * The site on a phone.
 *
 * Most of the people who will use this platform are looking at it on a phone,
 * on a connection that is not as fast as the office one. The tests here are
 * about the two ways a page breaks on a small screen:
 *
 *  - **it overflows.** Content that is wider than the screen makes the whole
 *    page scroll sideways, which makes every button harder to hit and makes
 *    the site look broken.
 *
 *  - **it cannot be operated.** A control that is hidden behind a menu that
 *    does not open, or a form that cannot be filled in at this width, is a
 *    control that does not exist.
 */

/** The widths required by the responsive acceptance audit. */
const VIEWPORTS = [
  { name: 'a narrow phone', width: 320, height: 740 },
  { name: 'a compact phone', width: 375, height: 812 },
  { name: 'a standard phone', width: 390, height: 844 },
  { name: 'a large phone', width: 430, height: 932 },
  { name: 'a tablet', width: 768, height: 1024 },
  { name: 'a small desktop', width: 1024, height: 768 },
  { name: 'a laptop', width: 1280, height: 800 },
  { name: 'a desktop', width: 1440, height: 900 },
  { name: 'a wide desktop', width: 1920, height: 1080 },
];

/** Representative marketplace, account and transaction screens. */
const PAGES = [
  { name: 'the home page', path: '/' },
  { name: 'the results page', path: '/listings' },
  { name: 'a property page', path: '/listings/3-bedroom-house-for-rent-ntinda-kampala' },
  { name: 'the landlord account page', path: '/account/landlord' },
  { name: 'the deals page', path: '/deals' },
  { name: 'the pricing page', path: '/pricing' },
];

test.describe('the site on a small screen', () => {
  for (const viewport of VIEWPORTS) {
    for (const target of PAGES) {
      test(`${target.name} fits a ${viewport.name}`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });

        await page.goto(target.path);

        // Nothing may push the page wider than the screen.
        const overflow = await page.evaluate(() => {
          const root = document.documentElement;

          return {
            scrollWidth: root.scrollWidth,
            clientWidth: root.clientWidth,
          };
        });

        expect(
          overflow.scrollWidth,
          `${target.path} is ${overflow.scrollWidth}px wide on a ${viewport.width}px screen`,
        ).toBeLessThanOrEqual(overflow.clientWidth + 1);
      });
    }
  }

  test('the search can be used on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    const form = page.getByRole('form', { name: 'Search properties' });
    await expect(form).toBeVisible();

    // Every control in the form must be reachable and usable at this width.
    await form.getByRole('combobox', { name: 'Location' }).selectOption({ label: 'Kampala' });
    await form.getByRole('button', { name: 'Search' }).click();

    await expect(page).toHaveURL(/\/listings/, { timeout: NAVIGATION_TIMEOUT });
    await expect(page.getByLabel('Search results')).toBeVisible();
  });

  test('the navigation can be opened on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');

    // The menu button is what a phone user reaches for first.
    const menu = page.getByRole('button', { name: /menu/i }).first();

    if (await menu.isVisible()) {
      await menu.click();

      // The menu opens as a labelled modal and moves keyboard focus inside.
      const dialog = page.getByRole('dialog', { name: 'Site navigation' });
      await expect(dialog).toBeVisible();
      await expect(menu).toHaveAttribute('aria-expanded', 'true');
      await expect(dialog.getByRole('button', { name: 'Close menu' })).toBeFocused();

      // Focus stays inside the drawer when tabbing past the last control.
      const lastControl = dialog.locator('a[href], button:not(:disabled)').last();
      await lastControl.focus();
      await page.keyboard.press('Tab');
      await expect(dialog.getByRole('button', { name: 'Close menu' })).toBeFocused();

      // Escape closes the drawer and returns focus to its trigger.
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(menu).toHaveAttribute('aria-expanded', 'false');
      await expect(menu).toBeFocused();
    }
  });

  test('keeps marketplace navigation on browsing screens only', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 900 });

    await page.goto('/listings');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();

    await page.goto('/account/landlord');
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Account links' })).toBeVisible();

    await page.goto('/deals');
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'My deals' })).toBeVisible();
  });

  test('keyboard users can skip the public navigation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await page.keyboard.press('Tab');
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skipLink).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main-content$/);
    await expect(page.locator('#main-content')).toBeFocused();
    await expect(page.getByRole('main')).toHaveCount(1);
  });
  test('the photographs can be seen on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/listings/3-bedroom-house-for-rent-ntinda-kampala');

    const gallery = page.getByRole('button', { name: 'View photographs full screen' });
    await expect(gallery).toBeVisible();

    await gallery.click();

    // The lightbox opens and it is usable. The gallery behind it keeps its
    // own controls, so the lightbox is addressed by its role rather than by
    // a name that two things share.
    const lightbox = page.getByRole('dialog');

    await expect(lightbox).toBeVisible();
    await expect(lightbox.getByRole('button', { name: 'Next photograph' })).toBeVisible();
  });
});
