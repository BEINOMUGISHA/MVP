#!/usr/bin/env node
/**
 * Call every API handler and record what it answers.
 *
 * A handler that answers 500 has thrown something it did not expect. On a
 * deployment with no backend behind it, a handler that is written properly
 * answers 503 and says what is unavailable, so a 500 is a defect rather than
 * a state of the world.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = join(root, '..', '..');
const BASE = process.env.QA_BASE ?? 'http://localhost:3000';

const manifest = JSON.parse(
  readFileSync(join(repo, 'apps', 'web', 'e2e', 'qa', 'api-manifest.json'), 'utf8'),
);

/** A path with an identifier in it needs a real one, which this deployment cannot give. */
function isDynamic(route) {
  return route.includes(':');
}

/** A placeholder identifier, so the route is reached even if the record is not. */
function fill(route) {
  return route.replace(/:([A-Za-z0-9_]+)/g, 'test-identifier');
}

const rows = [];

for (const handler of manifest) {
  for (const method of handler.methods) {
    const url = BASE + fill(handler.route);
    let status = 0;
    let note = '';

    try {
      const response = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json' },
        ...(method === 'GET' ? {} : { body: 'not json at all' }),
      });

      status = response.status;
      const text = await response.text();
      note = text.slice(0, 90).replace(/\s+/g, ' ');
    } catch (error) {
      status = -1;
      note = String(error.message).slice(0, 90);
    }

    rows.push({ route: handler.route, method, dynamic: isDynamic(handler.route), status, note });
  }
}

const broken = rows.filter((row) => row.status >= 500 || row.status === -1);
const lines = [];
lines.push('handlers probed: ' + rows.length);
lines.push('answered 500 or worse: ' + broken.length);
lines.push('');
for (const row of broken) {
  lines.push('  ' + row.method + ' ' + row.route + ' -> ' + row.status + '  ' + row.note);
}
lines.push('');
lines.push('--- every answer ---');
for (const row of rows) {
  lines.push('  ' + row.status + '  ' + row.method + ' ' + row.route);
}
console.log(lines.join('\n'));

// The record of this run is kept, so that the before-and-after of a defect can
// be read side by side.
writeFileSync(join(repo, 'docs', 'QA', '.api-probe.txt'), lines.join('\n') + '\n', 'utf8');
