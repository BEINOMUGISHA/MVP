import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { QA_ROUTES, horizontalOverflow, waitForRendered, watchForProblems } from './support';

/**
 * The interaction inventory.
 *
 * Every control the application offers, on every page a stranger can reach,
 * recorded in one pass: what it is, what it says, and whether it is alive.
 *
 * The pass looks for the specific failures that a page which merely *renders*
 * would hide:
 *
 *  - a link that points at a route that does not exist;
 *  - a link that is a placeholder rather than a destination;
 *  - an image that did not load;
 *  - a control with no name, which is a control a screen reader cannot
 *    announce and a person cannot find;
 *  - a control that is on screen but cannot be operated.
 *
 * The result is written to disk, because a finding with a name, a route and
 * a screenshot is a finding somebody can act on.
 */

const PUBLIC_ROUTES = QA_ROUTES.filter(
  (route) => !route.startsWith('/dashboard') && !route.startsWith('/admin'),
);

interface Control {
  kind: string;
  name: string;
  href?: string;
  type?: string;
  disabled?: boolean;
  role?: string;
  visible?: boolean;
}

interface PageRecord {
  route: string;
  status: number;
  overflow: number;
  links: Control[];
  buttons: Control[];
  inputs: Control[];
  images: Array<{ src: string; alt: string; loaded: boolean }>;
  tabs: number;
  dialogs: number;
  unnamed: Control[];
  problems: {
    consoleErrors: string[];
    pageErrors: string[];
    failedRequests: string[];
    badResponses: string[];
  };
}

const records: PageRecord[] = [];

test.describe('the interaction inventory', () => {
  test('every public page, every control', async ({ page }) => {
    // One pass over every public page, with the whole page scrolled and
    // every picture waited for. That is minutes of work, not seconds.
    test.setTimeout(15 * 60_000);

    for (const route of PUBLIC_ROUTES) {
      const problems = watchForProblems(page);

      const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
      await waitForRendered(page);
      const status = response?.status() ?? 0;

      // The pictures below the fold are not fetched until the browser is
      // told to look at them. A picture that has not been fetched is not a
      // broken picture, so the page is scrolled through first and the
      // judgement is made on pictures the browser has finished with.
      await page.evaluate(async () => {
        const step = window.innerHeight;
        for (let y = 0; y < document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 60));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForLoadState('networkidle').catch(() => undefined);

      const data = await page.evaluate(() => {
        const visible = (element: Element): boolean => {
          const rect = element.getBoundingClientRect();
          const style = window.getComputedStyle(element);
          return (
            rect.width > 0 &&
            rect.height > 0 &&
            style.visibility !== 'hidden' &&
            style.display !== 'none' &&
            Number(style.opacity) > 0.01
          );
        };

        const nameOf = (element: Element): string => {
          const label = element.getAttribute('aria-label');
          if (label) return label.trim();
          const labelledBy = element.getAttribute('aria-labelledby');
          if (labelledBy) {
            const target = document.getElementById(labelledBy);
            if (target?.textContent) return target.textContent.trim();
          }
          const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
          if (text) return text.slice(0, 80);
          const title = element.getAttribute('title');
          if (title) return title.trim();
          const alt = element.getAttribute('alt');
          if (alt) return alt.trim();
          // A control named by a <label for=...> is named. This is the most
          // common way a form labels itself, and a detector that misses it
          // reports a false finding on every well-built form.
          const id = element.getAttribute('id');
          if (id) {
            const label = document.querySelector('label[for="' + id + '"]');
            const labelText = (label?.textContent ?? '').replace(/\s+/g, ' ').trim();
            if (labelText) return labelText.slice(0, 80);
          }
          const wrapping = element.closest('label');
          if (wrapping) {
            const text = (wrapping.textContent ?? '').replace(/\s+/g, ' ').trim();
            if (text) return text.slice(0, 80);
          }
          return '';
        };

        const links = [...document.querySelectorAll('a')].map((element) => ({
          kind: 'link',
          name: nameOf(element),
          href: element.getAttribute('href') ?? '',
          visible: visible(element),
        }));

        const buttons = [...document.querySelectorAll('button, [role=button]')].map((element) => ({
          kind: 'button',
          name: nameOf(element),
          type: element.getAttribute('type') ?? '',
          disabled: (element as HTMLButtonElement).disabled === true,
          visible: visible(element),
        }));

        const inputs = [...document.querySelectorAll('input, select, textarea')].map((element) => ({
          kind: element.tagName.toLowerCase(),
          name: nameOf(element) || element.getAttribute('name') || '',
          type: element.getAttribute('type') ?? '',
          visible: visible(element),
          disabled: (element as HTMLInputElement).disabled === true,
        }));

        const images = [...document.querySelectorAll('img')].map((element) => {
          const image = element as HTMLImageElement;
          // `complete` is true when the browser has stopped trying. A picture
          // it is still fetching has complete === false and says nothing.
          const settled = image.complete;
          return {
            src: element.getAttribute('src') ?? '',
            alt: element.getAttribute('alt') ?? '',
            loaded: !settled || image.naturalWidth > 0,
            settled,
          };
        });

        return {
          links,
          buttons,
          inputs,
          images,
          tabs: document.querySelectorAll('[role=tab]').length,
          dialogs: document.querySelectorAll('[role=dialog], dialog').length,
        };
      });

      const unnamed = [...data.links, ...data.buttons, ...data.inputs].filter(
        (control) => control.visible && !control.name,
      );

      records.push({
        route,
        status,
        overflow: await horizontalOverflow(page),
        links: data.links,
        buttons: data.buttons,
        inputs: data.inputs,
        images: data.images,
        tabs: data.tabs,
        dialogs: data.dialogs,
        unnamed,
        problems,
      });
    }

    const out = join(process.cwd(), '..', '..', 'docs', 'QA', '.crawl.json');
    writeFileSync(out, JSON.stringify(records, null, 2), 'utf8');

    expect(records.length).toBe(PUBLIC_ROUTES.length);
  });
});
