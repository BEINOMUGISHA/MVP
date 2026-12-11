import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const qa = join(import.meta.dirname, '..', '..', 'docs', 'QA');

/**
 * The Playwright result file holds every screenshot as a base64 string, which
 * makes it eighteen megabytes of evidence that cannot be read. The
 * screenshots are kept in the report's own attachments; the file that is
 * committed keeps the part that matters - which test ran, what it asserted
 * and what it answered.
 */
const strip = (suite) => {
  for (const spec of suite.specs ?? []) {
    for (const test of spec.tests ?? []) {
      for (const result of test.results ?? []) {
        delete result.attachments;
        delete result.stdout;
        delete result.stderr;
        delete result.snapshot;
      }
      delete test.stdout;
      delete test.stderr;
    }
  }
  for (const child of suite.suites ?? []) strip(child);
};

let total = 0;

for (const name of [
  '.qa-routes-desktop.json',
  '.qa-routes-tablet.json',
  '.qa-routes-mobile.json',
  '.qa-api-desktop.json',
  '.qa-links-desktop.json',
  '.qa-responsive-desktop.json',
  '.qa-crawl-desktop.json',
]) {
  const path = join(qa, name);
  let report;
  try {
    report = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    continue;
  }
  for (const suite of report.suites ?? []) strip(suite);
  delete report.config;
  const text = JSON.stringify(report, null, 2);
  writeFileSync(path, text, 'utf8');
  total += text.length;
  console.log(name + ' -> ' + Math.round(text.length / 1024) + ' KB');
}

console.log('total ' + Math.round(total / 1024) + ' KB');
