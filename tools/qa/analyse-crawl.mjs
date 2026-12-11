#!/usr/bin/env node
/**
 * Read the crawl and the inventory, and report what is wrong with them.
 *
 * The crawl records every control on every public page. This turns that
 * record into findings: a link that points nowhere, a picture that did not
 * load, a control nobody can name, a page that raised an error.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = join(root, '..', '..');

const crawl = JSON.parse(readFileSync(join(repo, 'docs', 'QA', '.crawl.json'), 'utf8'));
const inventory = JSON.parse(readFileSync(join(repo, 'docs', 'QA', '.inventory.json'), 'utf8'));

/** The route templates, with the parameter's slash put back. */
const templates = inventory.webPages.map((page) => page.route.replace(/([^/]):/g, '$1/:'));

/** Does a path match one of the routes the application actually serves? */
function matches(href) {
  return templates.some((template) => {
    const pattern = template
      .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      .replace(/:[A-Za-z0-9_]+/g, '[^/]+');
    return new RegExp('^' + pattern + '$').test(href);
  });
}

const findings = [];
const totals = { links: 0, buttons: 0, inputs: 0, images: 0, tabs: 0, dialogs: 0 };

for (const page of crawl) {
  totals.links += page.links.length;
  totals.buttons += page.buttons.length;
  totals.inputs += page.inputs.length;
  totals.images += page.images.length;
  totals.tabs += page.tabs;
  totals.dialogs += page.dialogs;

  for (const link of page.links) {
    const href = (link.href || '').trim();
    if (!href) {
      findings.push({ kind: 'empty-link', route: page.route, name: link.name });
      continue;
    }
    if (href === '#' || href.startsWith('#')) {
      findings.push({ kind: 'placeholder-link', route: page.route, name: link.name, href });
      continue;
    }
    if (href.toLowerCase().startsWith('javascript:')) {
      findings.push({ kind: 'javascript-link', route: page.route, name: link.name, href });
      continue;
    }
    if (href.startsWith('/') && !matches(href.split('?')[0].split('#')[0])) {
      findings.push({ kind: 'dead-link', route: page.route, name: link.name, href });
    }
  }

  for (const image of page.images) {
    if (image.settled && !image.loaded)
      findings.push({ kind: 'broken-image', route: page.route, src: image.src, alt: image.alt });
  }

  for (const control of page.unnamed) {
    findings.push({ kind: 'unnamed-control', route: page.route, control: control.kind });
  }

  for (const button of page.buttons) {
    if (button.visible && button.disabled)
      findings.push({ kind: 'visible-disabled-button', route: page.route, name: button.name });
  }

  if (page.overflow > 1)
    findings.push({ kind: 'horizontal-overflow', route: page.route, px: page.overflow });
  for (const e of page.problems.pageErrors)
    findings.push({ kind: 'page-error', route: page.route, detail: e });
  for (const e of page.problems.consoleErrors)
    findings.push({ kind: 'console-error', route: page.route, detail: e });
  for (const e of page.problems.failedRequests)
    findings.push({ kind: 'failed-request', route: page.route, detail: e });
  for (const e of page.problems.badResponses)
    findings.push({ kind: 'bad-response', route: page.route, detail: e });
}

const byKind = {};
for (const f of findings) byKind[f.kind] = (byKind[f.kind] || 0) + 1;

const lines = [];
lines.push('TOTALS ' + JSON.stringify(totals));
lines.push('PAGES CRAWLED ' + crawl.length);
lines.push('FINDINGS BY KINDpassthrough');
lines.push(JSON.stringify(byKind, null, 1));
lines.push('--- DETAIL ---');
findings.forEach((f) => lines.push(JSON.stringify(f)));
lines.push('TOTAL FINDINGS ' + findings.length);

writeFileSync(join(repo, 'docs', 'QA', '.analysis.txt'), lines.join('\n'), 'utf8');
console.log('findings:', findings.length, JSON.stringify(byKind));
