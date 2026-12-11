#!/usr/bin/env node
/**
 * Call the API surface the way the QA suite does, and record what came back.
 *
 * This separates the failures that are the product's from the ones that are
 * the test's: a handler that answers 500 is a defect, and a path that does
 * not exist is a path the test made up.
 */
const BASE = process.env.QA_BASE ?? 'http://localhost:3000';

const PROBES = [
  { route: '/api/viewings/book', method: 'POST', body: 'this is not json at all' },
  { route: '/api/properties', method: 'POST', body: 'this is not json at all' },
  { route: '/api/contact', method: 'POST', body: 'this is not json at all' },
  { route: '/api/payments/callback/mtn-momo', method: 'POST', body: 'this is not json at all' },
  { route: '/api/payments/callback/mtn-momo', method: 'POST', body: '{}' },
  { route: '/api/ai/approvals', method: 'GET' },
  { route: '/api/cron/sweeps', method: 'GET' },
  { route: '/api/cron/reminders', method: 'GET' },
  { route: '/api/health', method: 'GET' },
  { route: '/api/listings', method: 'GET' },
  { route: '/api/comparisons', method: 'POST', body: 'not json' },
  { route: '/api/ai/search', method: 'POST', body: 'not json' },
  { route: '/api/viewings/slots', method: 'POST', body: 'not json' },
  { route: '/api/subscription/register', method: 'POST', body: 'not json' },
];

const lines = [];

for (const probe of PROBES) {
  try {
    const response = await fetch(BASE + probe.route, {
      method: probe.method,
      headers: { 'content-type': 'application/json' },
      ...(probe.body === undefined ? {} : { body: probe.body }),
    });

    const text = await response.text();
    const kind = (response.headers.get('content-type') || '').split(';')[0];
    lines.push(
      probe.method +
        ' ' +
        probe.route +
        ' -> ' +
        response.status +
        ' (' +
        kind +
        ') ' +
        text.slice(0, 120).replace(/\s+/g, ' '),
    );
  } catch (error) {
    lines.push(probe.method + ' ' + probe.route + ' -> FAILED ' + error.message);
  }
}

console.log(lines.join('\n'));
