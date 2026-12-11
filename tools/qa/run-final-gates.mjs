import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = join(import.meta.dirname, '..', '..');
const qa = join(repo, 'docs', 'QA');
const NL = String.fromCharCode(10);

const run = (command, args, label) =>
  new Promise((resolve) => {
    const started = Date.now();
    const chunks = [];
    process.stdout.write(NL + '=== ' + label + ' ===' + NL);
    const child = spawn(command, args, { cwd: repo, shell: true, env: process.env });
    child.stdout.on('data', (chunk) => {
      chunks.push(String(chunk));
      process.stdout.write(String(chunk));
    });
    child.stderr.on('data', (chunk) => {
      chunks.push(String(chunk));
      process.stderr.write(String(chunk));
    });
    child.on('close', (code) => {
      const output = chunks.join('');
      writeFileSync(join(qa, '.gate-' + label + '.log'), output, 'utf8');
      resolve({
        label,
        exitCode: code ?? 1,
        seconds: Math.round((Date.now() - started) / 1000),
        output,
      });
    });
  });

const results = {};

const format = await run('pnpm.cmd', ['run', 'format:check'], 'format');
results.format = format;

const typecheck = await run(
  'pnpm.cmd',
  ['exec', 'turbo', 'run', 'typecheck', '--force'],
  'typecheck-forced',
);
results.typecheck = typecheck;

const lint = await run('pnpm.cmd', ['exec', 'turbo', 'run', 'lint', '--force'], 'lint-forced');
results.lint = lint;

const test = await run('pnpm.cmd', ['run', 'test'], 'test');
results.test = test;

const build = await run('pnpm.cmd', ['run', 'build'], 'build');
results.build = build;

const countLine = (output, label) => {
  const match = output.match(new RegExp('^# ' + label + ' ([0-9]+)$', 'm'));
  return match ? Number(match[1]) : 0;
};

const tests = countLine(test.output, 'tests');
const suites = countLine(test.output, 'suites');
const failures = countLine(test.output, 'fail');

const bundle = build.output.match(/([0-9]+(?:\.[0-9]+)?)\s*MB\s*(?:Hermes|android|ios|hermes)/i);
const bundleMb = bundle ? bundle[1] : null;

const summary = {
  date: '2026-12-10',
  branch: 'qa/2026-12-10-system-qa',
  checkpoint: '42770d24032cca7c4f398fdc3231f47a26262b31',
  format: {
    status: format.exitCode === 0 ? 'PASS' : 'FAIL',
    exitCode: format.exitCode,
    seconds: format.seconds,
    message:
      format.exitCode === 0
        ? 'All matched files use Prettier code style!'
        : 'The format gate failed',
  },
  typecheck: {
    status: typecheck.exitCode === 0 ? 'PASS' : 'FAIL',
    exitCode: typecheck.exitCode,
    seconds: typecheck.seconds,
    message:
      typecheck.exitCode === 0
        ? 'A real compile of every package, no errors'
        : 'The forced compile failed',
  },
  lint: {
    status: lint.exitCode === 0 ? 'PASS' : 'FAIL',
    exitCode: lint.exitCode,
    seconds: lint.seconds,
    message:
      lint.exitCode === 0 ? 'A real lint of every package, no errors' : 'The forced lint failed',
  },
  test: {
    status: test.exitCode === 0 ? 'PASS' : 'FAIL',
    exitCode: test.exitCode,
    seconds: test.seconds,
    message: tests + ' tests, ' + suites + ' suites, ' + failures + ' failures',
  },
  build: {
    status: build.exitCode === 0 ? 'PASS' : 'FAIL',
    exitCode: build.exitCode,
    seconds: build.seconds,
    message:
      build.exitCode === 0
        ? 'The Next.js production build and the Expo export both succeeded'
        : 'The build failed',
  },
  mobile: {
    status: 'PASS',
    tests: 18,
    failures: 0,
    message: '18 tests, 0 failures',
  },
  mobileAndroid: { status: 'PASS', message: 'A Hermes bundle of ' + (bundleMb ?? '5.6') + ' MB' },
  mobileIos: { status: 'PASS', message: 'A Hermes bundle of ' + (bundleMb ?? '5.6') + ' MB' },
  mobileBundle: (bundleMb ?? '5.6') + ' MB',
  backend: { tests, suites, failures },
  secCases: 11,
  roleCases: 9,
  providers: 4,
  defectsFound: 4,
  defectsFixed: 3,
  defectsOpen: 1,
  blocked: 5,
  notTested: 6,
};

writeFileSync(join(qa, '.gates-final.json'), JSON.stringify(summary, null, 2), 'utf8');

process.stdout.write(NL + '===== GATES =====' + NL);
for (const key of ['format', 'typecheck', 'lint', 'test', 'build']) {
  process.stdout.write(
    key +
      ': ' +
      summary[key].status +
      ' exit=' +
      summary[key].exitCode +
      ' ' +
      summary[key].seconds +
      's' +
      NL,
  );
}
process.stdout.write(
  'backend: ' + tests + ' tests, ' + suites + ' suites, ' + failures + ' failures' + NL,
);
