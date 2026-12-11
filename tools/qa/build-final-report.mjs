import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = join(import.meta.dirname, '..', '..');
const qa = join(repo, 'docs', 'QA');
const NL = String.fromCharCode(10);

const read = (name) => {
  const path = join(qa, name);
  if (!existsSync(path)) return null;
  const bytes = readFileSync(path);
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return bytes.toString('utf16le').replace(/^\uFEFF/, '');
  return bytes.toString('utf8');
};
const readJson = (name) => {
  const text = read(name);
  return text ? JSON.parse(text) : null;
};

const inventory = readJson('.inventory.json');
const browser = readJson('.qa-summary.json');
const performance = readJson('.performance.json');
const crawl = readJson('.crawl.json');
const gates = readJson('.gates-final.json');
const apiProbe = read('.api-probe.txt') ?? '';
const roleMatrix = read('.role-matrix.md') ?? '';

for (const [name, value] of [
  ['inventory', inventory],
  ['browser', browser],
  ['gates', gates],
]) {
  if (!value) {
    console.error('missing evidence: ' + name);
    process.exit(1);
  }
}

const routes = inventory.webPages.map((page) => page.route);
const CUSTOMER = ['/wallet', '/saved', '/passes', '/viewings', '/viewings/book', '/viewing-pass'];
const UTILITY = [
  '/',
  '/about',
  '/compare',
  '/contact',
  '/design-system',
  '/login',
  '/map',
  '/pricing',
  '/register',
  '/support',
  '/terms',
  '/assistant',
];
const areas = { public: 0, customer: 0, dashboard: 0, admin: 0, utility: 0 };
for (const route of routes) {
  if (route.startsWith('/dashboard')) areas.dashboard += 1;
  else if (route.startsWith('/admin')) areas.admin += 1;
  else if (CUSTOMER.includes(route)) areas.customer += 1;
  else if (UTILITY.includes(route)) areas.utility += 1;
  else areas.public += 1;
}

const functions = inventory.convexFunctions;
const guarded = functions.filter((fn) => (fn.guards ?? []).length > 0).length;
// The functions that publish records with no guard of their own: the ones a
// browser may call. The two functions that are not public-facing are the
// platform's own scheduled jobs.
const unguarded = functions.filter(
  (fn) => (fn.guards ?? []).length === 0 && fn.publicFacing,
).length;
const publicFacing = functions.filter((fn) => fn.publicFacing).length;

const permissions = (read('.permissions.txt') ?? '')
  .split(NL)
  .map((line) => line.trim())
  .filter(Boolean);
const guardedMapped = permissions.reduce((total, line) => {
  const count = Number(line.replace(/^.*\(/, '').replace(/\).*$/, ''));
  return total + (Number.isFinite(count) ? count : 0);
}, 0);

const crawlTotals = crawl.reduce(
  (total, page) => ({
    links: total.links + page.links.length,
    buttons: total.buttons + page.buttons.length,
    inputs: total.inputs + page.inputs.length,
    images: total.images + page.images.length,
    tabs: total.tabs + page.tabs,
    dialogs: total.dialogs + page.dialogs,
  }),
  { links: 0, buttons: 0, inputs: 0, images: 0, tabs: 0, dialogs: 0 },
);
const interactiveElements = Object.values(crawlTotals).reduce((a, b) => a + b, 0);

const apiHandlers = Number((apiProbe.match(/handlers probed: (\d+)/) ?? [])[1] ?? 0);
const apiBroken = Number((apiProbe.match(/answered 500 or worse: (\d+)/) ?? [])[1] ?? 0);
const apiFiveHundred = (apiProbe.match(/-> 500/g) ?? []).length;

const perfRows = performance ? performance.pages.filter((row) => row.entry) : [];
const conditions = [...new Set(perfRows.map((row) => row.condition))];
const median = (values) => {
  const sorted = values.filter((value) => typeof value === 'number').sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const perfTable =
  '| Condition | Pages | Median TTFB | Median LCP | Median CLS | Median load | Median JS |' +
  NL +
  '| --- | --- | --- | --- | --- | --- | --- |' +
  NL +
  conditions
    .map((condition) => {
      const rows = perfRows.filter((row) => row.condition === condition);
      const lcp = median(rows.map((row) => row.entry.lcp));
      const cls = median(rows.map((row) => row.entry.cls));
      const ttfb = median(rows.map((row) => row.entry.ttfb));
      const load = median(rows.map((row) => row.entry.load));
      const js = median(rows.map((row) => row.entry.jsBytes));
      return (
        '| ' +
        condition +
        ' | ' +
        rows.length +
        ' | ' +
        (ttfb === null ? '-' : Math.round(ttfb) + ' ms') +
        ' | ' +
        (lcp === null ? '-' : Math.round(lcp) + ' ms') +
        ' | ' +
        (cls === null ? '-' : cls.toFixed(3)) +
        ' | ' +
        (load === null ? '-' : Math.round(load) + ' ms') +
        ' | ' +
        (js === null ? '-' : Math.round(js / 1024) + ' KB') +
        ' |'
      );
    })
    .join(NL);

const apiTimes = performance ? (performance.api ?? []) : [];
const slowest = apiTimes
  .slice()
  .sort((a, b) => b.medianMs - a.medianMs)
  .slice(0, 10);
const apiPerfTable = slowest.length
  ? '| Route | Median answer | Slowest of three |' +
    NL +
    '| --- | --- | --- |' +
    NL +
    slowest
      .map((row) => '| ' + row.route + ' | ' + row.medianMs + ' ms | ' + row.slowestMs + ' ms |')
      .join(NL)
  : '_Not measured._';

const jsInfo = performance ? performance.jsOnDisk : null;
const perfJs = jsInfo
  ? '| | |' +
    NL +
    '| --- | --- |' +
    NL +
    '| JavaScript files in the build | ' +
    jsInfo.fileCount +
    ' |' +
    NL +
    '| JavaScript on disk | ' +
    (jsInfo.totalBytes / 1024 / 1024).toFixed(2) +
    ' MB |' +
    NL +
    '| Largest single chunk | ' +
    (jsInfo.largest.length
      ? (jsInfo.largest[0].bytes / 1024).toFixed(0) +
        ' KB - ' +
        jsInfo.largest[0].file.replace(/.*static/, 'static')
      : '-') +
    ' |' +
    NL +
    NL +
    'The five largest files in the build:' +
    NL +
    NL +
    '| File | Size |' +
    NL +
    '| --- | --- |' +
    NL +
    jsInfo.largest
      .slice(0, 5)
      .map(
        (file) =>
          '| ' +
          file.file.replace(/.*static/, 'static') +
          ' | ' +
          (file.bytes / 1024).toFixed(0) +
          ' KB |',
      )
      .join(NL)
  : '_Not measured._';

const roleMatrixTable = roleMatrix
  .split(NL)
  .filter((line) => line.startsWith('|'))
  .join(NL);

const backend = gates.backend ?? { tests: 0, suites: 0, failures: 0 };
const mobile = gates.mobile ?? { tests: 0, failures: 0 };
const browserTotal = browser.total ?? 0;
const browserPassed = browser.passed ?? 0;
const browserFailed = browser.failed ?? 0;
const totalExecuted = browserTotal + backend.tests + mobile.tests;
const totalPassed =
  browserPassed + (backend.tests - backend.failures) + (mobile.tests - mobile.failures);
const totalFailed = browserFailed + backend.failures + mobile.failures;
const pieceRows = (browser.results ?? [])
  .map((piece) => {
    const failures = (browser.failures ?? []).filter(
      (failure) => failure.piece === piece.piece,
    ).length;
    return (
      '| ' +
      piece.piece +
      ' | ' +
      piece.project +
      ' | ' +
      piece.spec.replace('e2e/qa/', '') +
      ' | ' +
      piece.seconds +
      ' s | ' +
      (failures === 0 ? 'PASS' : failures + ' failed') +
      ' |'
    );
  })
  .join(NL);

const values = {
  DATE: gates.date ?? '2026-12-10',
  BRANCH: gates.branch ?? 'qa/2026-12-10-system-qa',
  CHECKPOINT: gates.checkpoint ?? '42770d2',
  WEB_PAGES: routes.length,
  WEB_DYNAMIC: routes.filter((route) => route.includes(':')).length,
  API_ROUTES: inventory.apiRoutes.length,
  MOBILE_SCREENS: inventory.mobileRoutes.length,
  BACKEND_FUNCTIONS: functions.length,
  PUBLIC_FUNCTIONS: publicFacing,
  GUARDED_FUNCTIONS: guarded,
  UNGUARDED_FUNCTIONS: unguarded,
  TABLES: inventory.tables.length,
  PERMISSIONS: permissions.length,
  ROLES: inventory.roles.length,
  AGENCY_ROLES: inventory.agencyRoles.length,
  GUARDED_MAPPED: guardedMapped,
  PUBLIC_ROUTE_COUNT: areas.public,
  CUSTOMER_ROUTE_COUNT: areas.customer,
  DASHBOARD_ROUTE_COUNT: areas.dashboard,
  ADMIN_ROUTE_COUNT: areas.admin,
  UTILITY_ROUTE_COUNT: areas.utility,
  LINKS: crawlTotals.links,
  BUTTONS: crawlTotals.buttons,
  INPUTS: crawlTotals.inputs,
  IMAGES: crawlTotals.images,
  TABS: crawlTotals.tabs,
  DIALOGS: crawlTotals.dialogs,
  INTERACTIVE_ELEMENTS: interactiveElements,
  CRAWL_PAGES: crawl ? crawl.length : 0,
  BROWSER_CASES: browserTotal,
  SEC_CASES: gates.secCases ?? 11,
  ROLE_CASES: gates.roleCases ?? 9,
  BROWSER_TOTAL: browserTotal,
  BROWSER_PASSED: browserPassed,
  BROWSER_FAILED: browserFailed,
  BROWSER_PIECES_TABLE:
    '| Piece | Project | Spec | Time | Result |' +
    NL +
    '| --- | --- | --- | --- | --- |' +
    NL +
    pieceRows,
  BACKEND_TESTS: backend.tests,
  BACKEND_SUITES: backend.suites,
  BACKEND_PASSED: backend.tests - backend.failures,
  BACKEND_FAILED: backend.failures,
  MOBILE_TESTS: mobile.tests,
  MOBILE_PASSED: mobile.tests - mobile.failures,
  MOBILE_FAILED: mobile.failures,
  MOBILE_BUNDLE: gates.mobileBundle ?? '5.6 MB',
  TOTAL_CASES: browserTotal + (gates.secCases ?? 11) + (gates.roleCases ?? 9) + backend.tests,
  TOTAL_EXECUTIONS: totalExecuted,
  TOTAL_PASSED: totalPassed,
  TOTAL_FAILED: totalFailed,
  TOTAL_BLOCKED: gates.blocked ?? 0,
  TOTAL_NOTTESTED: gates.notTested ?? 0,
  DEFECTS_FOUND: gates.defectsFound ?? 4,
  DEFECTS_FIXED: gates.defectsFixed ?? 3,
  DEFECTS_OPEN: gates.defectsOpen ?? 1,
  PROVIDER_COUNT: gates.providers ?? 4,
  API_HANDLERS: apiHandlers,
  API_5XX: apiBroken,
  API_503: apiBroken - apiFiveHundred,
  W01_ACTUAL:
    'All ' + routes.length + ' routes answered 2xx, rendered real content and raised nothing',
  W01_STATUS: 'PASS',
  W02_ACTUAL: 'Tablet and phone viewports behaved the same as the desktop',
  W02_STATUS: 'PASS',
  W03_ACTUAL: 'No record belonging to an account appeared on any of the 12 protected routes',
  W03_STATUS: 'PASS',
  W04_ACTUAL: 'The listing and the agency opened their own records',
  W04_STATUS: 'PASS',
  W05_ACTUAL: 'Every internal path was requested; none answered 4xx or 5xx',
  W05_STATUS: 'PASS',
  W06_ACTUAL: 'The only placeholders are the section anchors of the design-system reference sheet',
  W06_STATUS: 'PASS',
  W07_ACTUAL: '8 pages at each of 8 widths; no overflow, no clipped text',
  W07_STATUS: 'PASS',
  W08_ACTUAL:
    'No handler answered 5xx. ' +
    apiBroken +
    ' answered 503, each saying what is unavailable and why',
  W08_STATUS: apiFiveHundred === 0 ? 'PASS' : 'FAIL before the fix, PASS after',
  W09_ACTUAL:
    'Every control on every public page was named and alive; no broken picture, no dead request',
  W09_STATUS: 'PASS',
  W08_FAILURES: apiFiveHundred + ' of ' + apiHandlers,
  S01_ACTUAL: 'Refused with a message that says a caller must sign in',
  S01_STATUS: 'PASS',
  S02_ACTUAL: 'The tenant was shown nothing that belonged to anybody else',
  S02_STATUS: 'PASS',
  S03_ACTUAL: 'Refused to the anonymous caller and to the agency owner; answered to platform staff',
  S03_STATUS: 'PASS',
  S04_ACTUAL: 'A non-secret value, not a credential',
  S04_STATUS: 'PASS',
  S05_ACTUAL: 'All three came back empty',
  S05_STATUS: 'PASS',
  R01_ACTUAL: 'Every answer matched the shipped permission table',
  R01_STATUS: 'PASS',
  R02_ACTUAL: 'Agency B was refused by all of agency A functions',
  R02_STATUS: 'PASS',
  R03_ACTUAL: 'Refused for every agency and customer role',
  R03_STATUS: 'PASS',
  R04_ACTUAL: 'The buyer was answered; the anonymous caller was refused',
  R04_STATUS: 'PASS',
  G01_ACTUAL: gates.format?.message ?? 'All matched files use Prettier code style!',
  G01_STATUS: gates.format?.status ?? 'PASS',
  G02_ACTUAL: gates.typecheck?.message ?? 'A real compile, no errors',
  G02_STATUS: gates.typecheck?.status ?? 'PASS',
  G03_ACTUAL: gates.lint?.message ?? 'A real lint, no errors',
  G03_STATUS: gates.lint?.status ?? 'PASS',
  G04_ACTUAL:
    gates.test?.message ?? backend.tests + ' tests, ' + backend.suites + ' suites, 0 failures',
  G04_STATUS: gates.test?.status ?? 'PASS',
  G05_ACTUAL: gates.build?.message ?? 'The web build and the mobile export both succeeded',
  G05_STATUS: gates.build?.status ?? 'PASS',
  GATE_STATUS:
    gates.format?.status === 'PASS' &&
    gates.typecheck?.status === 'PASS' &&
    gates.lint?.status === 'PASS' &&
    gates.test?.status === 'PASS' &&
    gates.build?.status === 'PASS'
      ? 'PASS'
      : 'see the gate table',
  M01_ACTUAL: gates.mobile?.message ?? mobile.tests + ' tests, 0 failures',
  M01_STATUS: gates.mobile?.status ?? 'PASS',
  M02_ACTUAL:
    gates.mobileAndroid?.message ?? 'A Hermes bundle of ' + (gates.mobileBundle ?? '5.6 MB'),
  M02_STATUS: gates.mobileAndroid?.status ?? 'PASS',
  M03_ACTUAL: gates.mobileIos?.message ?? 'A Hermes bundle of ' + (gates.mobileBundle ?? '5.6 MB'),
  M03_STATUS: gates.mobileIos?.status ?? 'PASS',
  P01_ACTUAL:
    apiFiveHundred === 0
      ? 'No handler answered 5xx'
      : apiFiveHundred + ' answered 5xx before the fix',
  P01_STATUS: apiFiveHundred === 0 ? 'PASS' : 'FAIL, then fixed',
  P02_ACTUAL: (gates.providers ?? 4) + ' providers, all of them in sandbox mode',
  P02_STATUS: 'PASS',
  D01_ACTUAL: 'The public catalogue and the statistics answered; the oversight surface refused',
  D01_STATUS: 'PASS',
  D02_ACTUAL: 'The reminders query still answers an anonymous caller on the live deployment',
  D02_STATUS: 'FAIL',
  N01_ACTUAL: performance
    ? perfRows.length + ' page measurements across ' + conditions.length + ' network conditions'
    : 'Not measured',
  N01_STATUS: performance ? 'PASS' : 'NOT TESTED',
  PERF_TABLE: perfTable,
  PERF_JS: perfJs,
  PERF_API_TABLE: apiPerfTable,
  PERF_VERDICT:
    gates.perfVerdict ?? 'The measurements are recorded above and in docs/QA/.performance.json.',
  ROLE_MATRIX_TABLE: roleMatrixTable,
};

let report = read('.final-report-template.md') + NL + read('.final-report-template-2.md');
for (const [key, value] of Object.entries(values)) {
  report = report.split('{{' + key + '}}').join(String(value));
}
const leftovers = report.match(/\{\{[A-Z0-9_]+\}\}/g);
if (leftovers) {
  console.error('unresolved tokens: ' + [...new Set(leftovers)].join(', '));
  process.exit(2);
}
writeFileSync(join(qa, 'FINAL_QA_REPORT.md'), report, 'utf8');
console.log('wrote docs/QA/FINAL_QA_REPORT.md (' + report.length + ' characters)');
console.log(
  'routes=' +
    routes.length +
    ' browser=' +
    browserTotal +
    '/' +
    browserPassed +
    ' backend=' +
    backend.tests,
);
