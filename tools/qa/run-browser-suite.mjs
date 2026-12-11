/**
 * Run the QA browser suite in pieces.
 *
 * The whole suite in one command takes longer than this machine's background
 * limit allows, so it is run in pieces. The pieces are the same suite: the
 * same specs, the same projects, the same assertions. Each piece leaves its
 * own result file, and the pieces are gathered into one summary at the end.
 */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = join(import.meta.dirname, '..', '..');
const web = join(repo, 'apps', 'web');
const outDir = join(repo, 'docs', 'QA');

const PIECES = [
  { name: 'routes-desktop', project: 'qa-desktop', spec: 'e2e/qa/routes.spec.ts' },
  { name: 'routes-tablet', project: 'qa-tablet', spec: 'e2e/qa/routes.spec.ts' },
  { name: 'routes-mobile', project: 'qa-mobile', spec: 'e2e/qa/routes.spec.ts' },
  { name: 'api-desktop', project: 'qa-desktop', spec: 'e2e/qa/api.spec.ts' },
  { name: 'links-desktop', project: 'qa-desktop', spec: 'e2e/qa/links.spec.ts' },
  { name: 'responsive-desktop', project: 'qa-desktop', spec: 'e2e/qa/responsive.spec.ts' },
  { name: 'crawl-desktop', project: 'qa-desktop', spec: 'e2e/qa/crawl.spec.ts' },
];

mkdirSync(outDir, { recursive: true });

const results = [];

for (const piece of PIECES) {
  const log = [];
  const started = Date.now();

  process.stdout.write('\n=== ' + piece.name + ' ===\n');

  const code = await new Promise((resolve) => {
    const child = spawn(
      'pnpm.cmd',
      [
        'exec',
        'playwright',
        'test',
        '--config=playwright.qa.config.ts',
        '--project=' + piece.project,
        '--workers=3',
        piece.spec,
      ],
      {
        cwd: web,
        env: { ...process.env, E2E_BASE_URL: process.env.E2E_BASE_URL ?? 'http://localhost:3000' },
        shell: true,
      },
    );

    child.stdout.on('data', (chunk) => {
      const text = String(chunk);
      log.push(text);
      process.stdout.write(text);
    });
    child.stderr.on('data', (chunk) => {
      const text = String(chunk);
      log.push(text);
      process.stderr.write(text);
    });

    child.on('close', (exit) => resolve(exit ?? 1));
  });

  writeFileSync(join(outDir, '.qa-' + piece.name + '.log'), log.join(''), 'utf8');

  const resultFile = join(outDir, '.qa-results.json');
  const kept = join(outDir, '.qa-' + piece.name + '.json');
  if (existsSync(resultFile)) copyFileSync(resultFile, kept);

  results.push({
    piece: piece.name,
    project: piece.project,
    spec: piece.spec,
    exitCode: code,
    seconds: Math.round((Date.now() - started) / 1000),
  });

  process.stdout.write('--- ' + piece.name + ' exit=' + code + '\n');
}

/** Gather every piece into one summary the report can read. */
let total = 0;
let expected = 0;
let ok = 0;
let failed = 0;
const failures = [];

for (const piece of results) {
  const file = join(outDir, '.qa-' + piece.piece + '.json');
  if (!existsSync(file)) continue;

  let report;
  try {
    report = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    continue;
  }

  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const resultsOf = test.results ?? [];
        total += 1;
        expected += resultsOf.length;
        const last = resultsOf[resultsOf.length - 1];
        const status = test.status ?? last?.status ?? 'unknown';
        if (status === 'expected' || status === 'passed') ok += 1;
        else {
          failed += 1;
          failures.push({
            piece: piece.piece,
            title: spec.title + ' \u203a ' + test.title,
            status,
            message: (last?.error?.message ?? '').slice(0, 400),
          });
        }
      }
    }
    for (const child of suite.suites ?? []) walk(child);
  };

  for (const suite of report.suites ?? []) walk(suite);
}

writeFileSync(
  join(outDir, '.qa-summary.json'),
  JSON.stringify({ results, total, passed: ok, failed, failures }, null, 2),
  'utf8',
);

process.stdout.write('\n===== BROWSER SUITE SUMMARY =====\n');
for (const piece of results) {
  process.stdout.write(piece.piece + ' exit=' + piece.exitCode + ' ' + piece.seconds + 's\n');
}
process.stdout.write('total=' + total + ' passed=' + ok + ' failed=' + failed + '\n');
for (const failure of failures) {
  process.stdout.write('FAIL: ' + failure.piece + ' \u203a ' + failure.title + '\n');
}
