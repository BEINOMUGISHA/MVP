import { expect, test } from '@playwright/test';

import { NAVIGATION_TIMEOUT } from './support';

/**
 * The public site, seen by somebody who has never signed in.
 *
 * These are the first two of the fifteen acceptance tests, and they are the
 * two the business rests on:
 *
 *   1. A visitor can search without registration.
 *   2. A visitor can browse property photos for free.
 *
 * They are written at the browser level rather than at the function level
 * because that is where the promise is made. A function that returns results
 * without checking a session is not the same thing as a page a stranger can
 * actually search from, and only the second one is what the customer was
 * promised.
 */

test.describe('a visitor who has never signed in', () => {
  test('the search form works before the page has finished waking up', async ({ request }) => {
    // The search is the one control the whole business runs on, so it has to
    // work on a connection slow enough that the visitor presses "Search"
    // before the script has taken over.
    //
    // The server-rendered HTML is what the browser submits in that case, so
    // it is what this test reads. A form that carries a real action and
    // named controls is submitted by the browser itself, and lands the
    // visitor on the results with their search intact.
    const home = await (await request.get('/')).text();

    expect(home).toContain('action="/listings"');
    expect(home).toContain('method="get"');
    expect(home).toContain('name="district"');
    expect(home).toContain('name="propertyType"');
    expect(home).toContain('name="transactionType"');
    expect(home).toContain('name="budget"');

    // And the place it lands understands the search it carries.
    const results = await (await request.get('/listings?district=Kampala')).text();

    expect(results).toContain('Search results');
    expect(results).toContain('Kampala');
  });

  test('can search without registering', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // The page says, in as many words, that no account is needed.
    await expect(page.getByText(/Free to search\. No account needed/i)).toBeVisible();

    const form = page.getByRole('form', { name: 'Search properties' });
    await expect(form).toBeVisible();

    // Search for something in a district.
    await form.getByRole('combobox', { name: 'Location' }).selectOption({ label: 'Kampala' });
    await form.getByRole('button', { name: 'Search' }).click();

    // The visitor lands on the results, not on a sign-in page.
    await expect(page).toHaveURL(/\/listings/, { timeout: NAVIGATION_TIMEOUT });
    expect(page.url()).not.toContain('/login');
    expect(page.url()).not.toContain('/register');

    // And the results are there.
    const results = page.getByLabel('Search results');
    await expect(results).toBeVisible();
    await expect(results.getByRole('heading').first()).toBeVisible();

    // The search really was applied — the page says how many properties it
    // found, and it is not zero.
    const countText = await results.innerText();
    const countMatch = countText.match(/\b(\d+) properties found\b/i);

    expect(countMatch, 'the results region should announce a property count').not.toBeNull();
    expect(Number(countMatch?.[1])).toBeGreaterThan(0);
  });

  test('is never asked to sign in while searching', async ({ page }) => {
    const requests: string[] = [];

    page.on('request', (request) => {
      requests.push(request.url());
    });

    await page.goto('/listings?district=Kampala', { waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('Search results')).toBeVisible();

    // Nothing on the page redirects to a sign-in, and no sign-in endpoint was
    // called to work out whether the visitor has an account.
    expect(page.url()).not.toContain('/login');

    const signInCalls = requests.filter((url) => /\/api\/(auth|session)/i.test(url));
    expect(signInCalls).toEqual([]);
  });

  test('can browse the photographs of a property for free', async ({ page }) => {
    await page.goto('/listings', { waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('Search results')).toBeVisible();

    // Open the first property.
    const firstListing = page.locator('a[href^="/listings/"]').first();
    await expect(firstListing).toBeVisible();
    await firstListing.click();

    await expect(page).toHaveURL(/\/listings\//, { timeout: NAVIGATION_TIMEOUT });
    expect(page.url()).not.toContain('/login');

    // The gallery is there, and it says how many photographs there are.
    const gallery = page.getByRole('button', { name: 'View photographs full screen' });
    await expect(gallery).toBeVisible();

    const label = await gallery.innerText();
    const photographs = Number(label.replace(/[^\d]/g, ''));

    expect(photographs).toBeGreaterThan(0);

    // The photographs can be walked through, and the lightbox opens.
    await page.getByRole('button', { name: 'Next photograph' }).first().click();
    await gallery.click();

    // Nothing asked for an account on the way.
    expect(page.url()).not.toContain('/login');
    expect(page.url()).not.toContain('/register');
  });

  test('can open the site on a phone without it breaking', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });

    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const form = page.getByRole('form', { name: 'Search properties' });
    await expect(form).toBeVisible();

    await form.getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL(/\/listings/);
    await expect(page.getByLabel('Search results')).toBeVisible();
  });
});
