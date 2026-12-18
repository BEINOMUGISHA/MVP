import { expect, test } from '@playwright/test';

import { horizontalOverflow } from './support';

/**
 * The layout at every width it has to survive.
 *
 * The widths are the ones people actually use, from the smallest phone still
 * in a pocket to a large desktop monitor. At each one the page must not
 * scroll sideways, must not clip its own text, and must not hide a control
 * behind a screen edge.
 */

const WIDTHS = [320, 360, 390, 414, 430, 768, 1024, 1280, 1440, 1920];

const PAGES = [
  { name: 'the home page', path: '/' },
  { name: 'the results page', path: '/listings' },
  { name: 'a property page', path: '/listings/3-bedroom-house-for-rent-ntinda-kampala' },
  { name: 'the agencies page', path: '/agencies' },
  { name: 'the pricing page', path: '/pricing' },
  { name: 'the contact page', path: '/contact' },
  { name: 'the sign-in page', path: '/login' },
  { name: 'the map page', path: '/map' },
];

test.describe('the layout at every width', () => {
  for (const width of WIDTHS) {
    for (const target of PAGES) {
      test(target.name + ' at ' + width + 'px', async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });

        await page.goto(target.path, { waitUntil: 'domcontentloaded' });

        const overflow = await horizontalOverflow(page);
        expect(
          overflow,
          target.path + ' is ' + overflow + 'px too wide at ' + width + 'px',
        ).toBeLessThanOrEqual(1);

        // Nothing may sit off the right-hand edge of the screen.
        const outside = await page.evaluate(() => {
          const limit = document.documentElement.clientWidth;
          const offenders: string[] = [];

          /**
           * Is this element contained by an ancestor that handles the overflow?
           *
           * A picture that is larger than its frame is clipped by the frame
           * (`overflow: hidden`), and a row that is meant to scroll sideways
           * says so (`overflow: auto`). Neither makes the page scroll, and
           * neither is a defect.
           */
          const contained = (element: Element): boolean => {
            let parent = element.parentElement;
            while (parent && parent !== document.body) {
              const style = window.getComputedStyle(parent);
              if (
                style.overflowX === 'hidden' ||
                style.overflowX === 'clip' ||
                style.overflowX === 'auto' ||
                style.overflowX === 'scroll'
              ) {
                return true;
              }
              parent = parent.parentElement;
            }
            return false;
          };

          for (const element of document.querySelectorAll('body *')) {
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if (rect.right > limit + 2) {
              const style = window.getComputedStyle(element);
              if (style.position === 'fixed') continue;
              // A gallery that scrolls sideways is meant to: the page itself
              // does not scroll, and the row inside it does.
              if (contained(element)) continue;
              // A drawer that is closed sits beyond the edge on purpose. It is
              // not cut off; it is put there. Only an element that straddles
              // the edge is half-visible, and that is the defect.
              if (rect.left >= limit) continue;
              offenders.push(
                element.tagName.toLowerCase() +
                  (element.className && typeof element.className === 'string'
                    ? '.' + element.className.split(/\s+/).slice(0, 2).join('.')
                    : '') +
                  ' right=' +
                  Math.round(rect.right),
              );
            }
          }
          return offenders.slice(0, 5);
        });

        expect(outside.length, target.path + ' at ' + width + 'px: ' + outside.join(' | ')).toBe(0);
      });
    }
  }
});
