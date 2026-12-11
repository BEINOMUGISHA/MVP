#!/usr/bin/env node
/**
 * Map every guarded backend function to the permission it demands.
 *
 * The guard is read out of the handler, so the matrix is what the code
 * actually enforces rather than what a document says it enforces.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = join(root, '..', '..');
const convexDir = join(repo, 'convex');

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (['node_modules', '.git', '_generated', 'test'].includes(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) out.push(full);
  }
  return out;
}

const rows = [];

for (const file of walk(convexDir)) {
  const module = relative(convexDir, file).split(sep).join('/').replace(/\.ts$/, '');
  const source = readFileSync(file, 'utf8');

  const decl =
    /export const (\w+) = (internalQuery|internalMutation|internalAction|query|mutation|action)\s*\(/g;
  const marks = [];
  let m;
  while ((m = decl.exec(source)) !== null) marks.push({ name: m[1], kind: m[2], at: m.index });

  for (let i = 0; i < marks.length; i += 1) {
    const mark = marks[i];
    const next = marks[i + 1] ? marks[i + 1].at : source.length;
    const body = source.slice(mark.at, next);

    const permission = /requireAgencyAccess\([^)]*?['"]([a-z-]+:[a-z-]+)['"]/.exec(body);
    const platform = /requirePlatform(Reader|permission|Decider)/.test(body);
    const signedIn = /requireUser\(|requireSignedIn\(/.test(body);

    if (!permission && !platform && !signedIn) continue;

    rows.push({
      full: module + ':' + mark.name,
      kind: mark.kind,
      permission: permission ? permission[1] : null,
      platform,
      signedIn,
    });
  }
}

rows.sort((a, b) => a.full.localeCompare(b.full));
writeFileSync(join(repo, 'docs', 'QA', '.permissions.json'), JSON.stringify(rows, null, 2), 'utf8');

const byPermission = {};
for (const row of rows) {
  const key = row.permission ?? (row.platform ? 'platform-only' : 'signed-in');
  (byPermission[key] ||= []).push(row.full);
}

const lines = [];
for (const [key, list] of Object.entries(byPermission).sort()) {
  lines.push(key + ' (' + list.length + ')');
}
writeFileSync(join(repo, 'docs', 'QA', '.permissions.txt'), lines.join('\n'), 'utf8');
console.log(lines.join('\n'));
console.log('TOTAL', rows.length);
