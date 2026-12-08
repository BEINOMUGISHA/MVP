import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

import { PRIVACY_POLICY, TERMS_OF_SERVICE, type LegalDocument } from '../src/content/legal.js';

/**
 * The legal documents, the store listing and the published pages must agree.
 *
 * Both stores refuse a listing whose privacy policy address answers with
 * anything other than the policy, and the listing names the address of the
 * terms as well. A published page that moves, or a store copy that drifts away
 * from the page, is a rejection waiting to happen — and it is the kind of
 * mistake that is only noticed on the day of submission.
 *
 * These tests check three things: that every address the store listing names
 * is a route the website really serves, that the store copy carries the same
 * sections as the published page, and that the two carry the same date.
 */

const appDirectory = fileURLToPath(new URL('../src/app/', import.meta.url));
const storeDirectory = fileURLToPath(new URL('../../mobile/store/', import.meta.url));

/** Read a file from the store directory. */
function readStore(file: string): string {
  return readFileSync(storeDirectory + file, 'utf8');
}

/**
 * Fold the differences that do not matter: the typographic quotes and dashes
 * that arrive from one editor and not another, and the white space that a
 * wrapped Markdown file scatters.
 */
function normalize(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The section titles of a document, without their numbers. */
function sectionTitles(document: LegalDocument): string[] {
  return document.sections.map((section) => normalize(section.heading.replace(/^\d+\.\s*/, '')));
}

/**
 * The sub-headings of a document — the short bold labels that introduce a
 * group of paragraphs.
 */
function subHeadings(document: LegalDocument): string[] {
  const labels: string[] = [];

  for (const section of document.sections) {
    for (const block of section.blocks) {
      if (block.kind !== 'paragraph') continue;

      const match = /^\*\*([^*]+)\*\*$/.exec(block.text);
      if (match) labels.push(normalize(match[1]!));
    }
  }

  return labels;
}

/**
 * The headings of a Markdown file at one level.
 *
 * The section numbers are stripped, because the number belongs to the
 * document's order rather than to its title, and the two sides are compared
 * by title.
 */
function markdownHeadings(markdown: string, level: string): string[] {
  const pattern = new RegExp(`^${level}\\s+(.+)$`, 'gm');

  return [...markdown.matchAll(pattern)].map((match) =>
    normalize(match[1]!.replace(/^\d+\.\s*/, '')),
  );
}

/**
 * Whether the website serves a route at this path.
 *
 * A route is a directory under the app directory that holds a `page.tsx`.
 */
function routeExists(path: string): boolean {
  const route = path.replace(/^\//, '').replace(/\/$/, '');
  if (route === '') return true;

  try {
    readFileSync(appDirectory + route + '/page.tsx', 'utf8');
    return true;
  } catch {
    return false;
  }
}

describe('the store listing', () => {
  const metadata = JSON.parse(readStore('metadata.json')) as {
    product: Record<string, string>;
    stores: {
      googlePlay: Record<string, unknown> & { privacyPolicyUrl: string };
      appStore: Record<string, unknown> & {
        privacyPolicyUrl: string;
        supportUrl: string;
      };
    };
  };

  const addresses: Array<{ where: string; address: string }> = [
    { where: 'the product', address: metadata.product.privacyPolicyUrl! },
    { where: 'the product', address: metadata.product.termsOfServiceUrl! },
    { where: 'the product', address: metadata.product.websiteUrl! },
    { where: 'Google Play', address: metadata.stores.googlePlay.privacyPolicyUrl },
    { where: 'the App Store', address: metadata.stores.appStore.privacyPolicyUrl },
    { where: 'the App Store', address: metadata.stores.appStore.supportUrl },
  ];

  for (const { where, address } of addresses) {
    it(`${where} points at an address the website serves: ${address}`, () => {
      const path = new URL(address).pathname;

      assert.ok(
        routeExists(path),
        `${address} is named by the store listing but the website has no page at ${path}.`,
      );
    });
  }

  it('the addresses it names are on the platform’s own domain', () => {
    for (const { address } of addresses) {
      assert.equal(new URL(address).host, 'webinfo-net.ug');
    }
  });
});

describe('the privacy policy', () => {
  const markdown = readStore('privacy-policy.md');

  it('the published page and the store copy carry the same sections', () => {
    assert.deepEqual(markdownHeadings(markdown, '##'), sectionTitles(PRIVACY_POLICY));
  });

  it('the published page and the store copy carry the same sub-headings', () => {
    assert.deepEqual(markdownHeadings(markdown, '###'), subHeadings(PRIVACY_POLICY));
  });

  it('the store copy says when it was last updated', () => {
    assert.ok(markdown.includes(PRIVACY_POLICY.lastUpdated));
  });

  it('every section of the published page appears in the store copy', () => {
    const normalized = normalize(markdown);

    for (const section of PRIVACY_POLICY.sections) {
      const title = normalize(section.heading.replace(/^\d+\.\s*/, ''));

      assert.ok(normalized.includes(title), `The store copy is missing "${title}".`);
    }
  });
});

describe('the terms of service', () => {
  const markdown = readStore('terms-of-service.md');

  it('the published page and the store copy carry the same sections', () => {
    assert.deepEqual(markdownHeadings(markdown, '##'), sectionTitles(TERMS_OF_SERVICE));
  });

  it('the store copy says when it was last updated', () => {
    assert.ok(markdown.includes(TERMS_OF_SERVICE.lastUpdated));
  });
});
