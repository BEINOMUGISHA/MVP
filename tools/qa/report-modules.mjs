#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const repo = join(root, '..', '..');
const i = JSON.parse(readFileSync(join(repo, 'docs', 'QA', '.inventory.json'), 'utf8'));
const lines = [];
for (const [module, fns] of Object.entries(groupBy(i.convexFunctions))) {
  lines.push('## ' + module);
  fns.forEach((f) =>
    lines.push(
      '  ' +
        f.kind.padEnd(6) +
        ' ' +
        f.name.padEnd(36) +
        ' args[' +
        f.args.join(',') +
        '] guard=' +
        (f.guards.join('/') || 'NONE'),
    ),
  );
}
function groupBy(list) {
  const out = {};
  for (const item of list) {
    (out[item.module] ||= []).push(item);
  }
  return out;
}
writeFileSync(join(repo, 'docs', 'QA', '.modules.txt'), lines.join('\n'), 'utf8');
console.log('modules written:', Object.keys(groupBy(i.convexFunctions)).length);
