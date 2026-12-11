/**
 * Measure the application, rather than guess at it.
 *
 * The brief asks for load time, Largest Contentful Paint, layout shift, the
 * size of the JavaScript and the answer time of the API. Every number this
 * script writes was measured on this machine, on the production build, with
 * the browser's own performance entries as the source.
 *
 * Three network conditions are measured: the machine's own connection, a
 * slow connection, and a slow connection with a high latency. The last is
 * what a customer on a poor phone sees.
 */
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = join(import.meta.dirname, '..', '..');
const web = join(repo, 'apps', 'web');
const require = createRequire(join(web, 'package.json'));
// The project ships `@playwright/test`; the plain `playwright` package is not
// a dependency of it, so the browser is taken from the test package.
const { chromium } = require('@playwright/test');

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

const PAGES = [
  { name: 'home', route: '/' },
  { name: 'listings', route: '/listings' },
  { name: 'listing detail', route: '/listings/1' },
  { name: 'agencies', route: '/agencies' },
  { name: 'pricing', route: '/pricing' },
  { name: 'viewings', route: '/viewings' },
  { name: 'dashboard', route: '/dashboard' },
  { name: 'dashboard properties', route: '/dashboard/properties' },
  { name: 'login', route: '/login' },
  { name: 'contact', route: '/contact' },
];

/** The three network conditions the brief asks for. */
const CONDITIONS = [
  { name: 'normal', offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 },
  {
    name: 'slow',
    offline: false,
    latency: 400,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (200 * 1024) / 8,
  },
  {
    name: 'slow-high-latency',
    offline: false,
    latency: 1200,
    downloadThroughput: (400 * 1024) / 8,
    uploadThroughput: (200 * 1024) / 8,
  },
];

/** Ask the browser to record what the page did, from the first byte. */
const INSTRUMENT = `
window.__lcp = 0;
window.__cls = 0;
window.__longTasks = 0;
try {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__lcp = entry.startTime;
  }).observe({ type: 'largest-contentful-paint', buffered: true });
} catch {}
try {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) window.__cls += entry.value;
    }
  }).observe({ type: 'layout-shift', buffered: true });
} catch {}
try {
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) window.__longTasks += entry.duration;
  }).observe({ type: 'longtask', buffered: true });
} catch {}
`;

const round = (value, places = 0) =>
  value === null || value === undefined ? null : Number(value.toFixed(places));

const browser = await chromium.launch();
const results = [];

for (const condition of CONDITIONS) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });

  for (const target of PAGES) {
    const page = await context.newPage();
    await page.addInitScript(INSTRUMENT);

    const client = await context.newCDPSession(page);
    await client.send('Network.enable');
    // The cache is switched off: a visitor arrives with an empty cache, and a
    // warm cache would report almost no JavaScript as transferred.
    await client.send('Network.setCacheDisabled', { cacheDisabled: true });
    await client.send('Network.emulateNetworkConditions', {
      offline: condition.offline,
      latency: condition.latency,
      downloadThroughput: condition.downloadThroughput,
      uploadThroughput: condition.uploadThroughput,
    });

    let entry = null;
    let metrics = null;
    let failure = null;

    try {
      const response = await page.goto(BASE + target.route, {
        waitUntil: 'load',
        timeout: 90_000,
      });
      await page.waitForTimeout(1200);

      metrics = await page.evaluate(() => {
        const navigation = performance.getEntriesByType('navigation')[0];
        const resources = performance.getEntriesByType('resource');
        const js = resources.filter(
          (r) => r.initiatorType === 'script' || /\.js(\?|$)/.test(r.name),
        );
        const sum = (list, key) => list.reduce((total, item) => total + (item[key] ?? 0), 0);

        return {
          ttfb: navigation ? navigation.responseStart : null,
          domContentLoaded: navigation ? navigation.domContentLoadedEventEnd : null,
          load: navigation ? navigation.loadEventEnd : null,
          transferSize: navigation ? navigation.transferSize : null,
          lcp: window.__lcp ?? null,
          cls: window.__cls ?? null,
          longTaskMs: window.__longTasks ?? null,
          jsCount: js.length,
          jsBytes: sum(js, 'transferSize'),
          jsDecodedBytes: sum(js, 'decodedBodySize'),
          requests: resources.length,
          transferBytes: sum(resources, 'transferSize'),
        };
      });

      entry = { status: response ? response.status() : 0, ...metrics };
    } catch (error) {
      failure = String(error?.message ?? error).slice(0, 300);
    }

    results.push({
      condition: condition.name,
      page: target.name,
      route: target.route,
      entry,
      failure,
    });
    await page.close();
  }

  await context.close();
}

/**
 * The answer time of every API handler, measured against the running server.
 */
/* The page measurements are written before the API is timed, so that a
 * failure in the second half never loses the first. */
writeFileSync(
  join(repo, 'docs', 'QA', '.performance.json'),
  JSON.stringify({ measuredAt: new Date().toISOString(), base: BASE, pages: results }, null, 2),
  'utf8',
);

const apiTimes = [];
const apiRoutes = JSON.parse(readFileSync(join(web, 'e2e', 'qa', 'api-manifest.json'), 'utf8'));

for (const route of apiRoutes.map((entry) => entry.route ?? entry).filter(Boolean)) {
  const samples = [];
  let status = 0;

  for (let run = 0; run < 3; run += 1) {
    const started = process.hrtime.bigint();
    const response = await fetch(BASE + route, { method: 'GET' }).catch(() => null);
    const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
    samples.push(elapsed);
    if (response) {
      status = response.status;
      await response.arrayBuffer();
    }
  }

  samples.sort((a, b) => a - b);
  apiTimes.push({
    route,
    status,
    medianMs: round(samples[1], 1),
    slowestMs: round(samples[2], 1),
  });
}

/** The size of the JavaScript the build actually ships. */
const chunkDir = join(web, '.next', 'static', 'chunks');
let jsOnDisk = [];
try {
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const info = statSync(full);
      if (info.isDirectory()) walk(full);
      else if (entry.endsWith('.js'))
        jsOnDisk.push({ file: full.replace(repo + '\\', ''), bytes: info.size });
    }
  };
  walk(chunkDir);
} catch {}

jsOnDisk.sort((a, b) => b.bytes - a.bytes);

const summary = {
  measuredAt: new Date().toISOString(),
  base: BASE,
  pages: results,
  api: apiTimes,
  jsOnDisk: {
    fileCount: jsOnDisk.length,
    totalBytes: jsOnDisk.reduce((total, file) => total + file.bytes, 0),
    largest: jsOnDisk.slice(0, 12),
  },
};

writeFileSync(
  join(repo, 'docs', 'QA', '.performance.json'),
  JSON.stringify(summary, null, 2),
  'utf8',
);

const print = (label, value) => console.log(label + ': ' + value);
print('pages measured', results.length);
print('api routes measured', apiTimes.length);
print('js files on disk', jsOnDisk.length);
print('js total bytes', summary.jsOnDisk.totalBytes);
print(
  'slowest api',
  JSON.stringify(
    apiTimes
      .slice()
      .sort((a, b) => b.medianMs - a.medianMs)
      .slice(0, 5),
  ),
);

await browser.close();
