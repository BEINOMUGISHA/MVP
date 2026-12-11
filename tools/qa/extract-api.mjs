#!/usr/bin/env node
/**
 * Read every API route handler and record which HTTP methods it answers.
 *
 * The QA suite reads this manifest rather than a list written by hand, so a
 * route added to the application is tested the day it is added.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = join(root, '..', '..');
const apiDir = join(repo, 'apps', 'web', 'src', 'app', 'api');

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name === 'route.ts') out.push(full);
  }
  return out;
}

const manifest = [];

for (const file of walk(apiDir)) {
  const rel = relative(apiDir, file).split(sep).join('/');
  let route = rel.replace(/\/route\.ts$/, '');
  route = route.replace(/\/\[(\w+)\]/g, ':$1');
  const source = readFileSync(file, 'utf8');
  const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].filter((method) =>
    new RegExp('export (async )?function ' + method + '\\b').test(source),
  );
  const readsBody = /readJsonBody|request\.json\(\)/.test(source);
  const usesSession = /getSessionToken|SESSION_COOKIE/.test(source);
  manifest.push({ route: '/api/' + route, methods, readsBody, usesSession, file: rel });
}

manifest.sort((a, b) => a.route.localeCompare(b.route));
writeFileSync(
  join(repo, 'apps', 'web', 'e2e', 'qa', 'api-manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8',
);

console.log('api handlers:', manifest.length);
console.log('with GET   :', manifest.filter((m) => m.methods.includes('GET')).length);
console.log('with POST  :', manifest.filter((m) => m.methods.includes('POST')).length);
console.log('reading a body:', manifest.filter((m) => m.readsBody).length);
console.log('reading a session:', manifest.filter((m) => m.usesSession).length);
