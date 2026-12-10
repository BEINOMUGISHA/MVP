// Temporary: compare the env names the backend reads with the deploy template.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const files = [];
const walk = (directory) => {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'test' || entry.name === 'node_modules') continue;
      walk(path);
      continue;
    }
    if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) files.push(path);
  }
};
walk('convex');

const names = new Set();
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/readEnv\(\s*'([A-Z0-9_]+)'\s*\)/g)) names.add(match[1]);
  for (const match of source.matchAll(/'([A-Z][A-Z0-9_]{2,})'/g)) {
    if (/^[A-Z]+(_[A-Z0-9]+)+$/.test(match[1])) names.add(match[1]);
  }
}

const template = readFileSync('tools/deploy/convex.production.env.example', 'utf8');
const templateNames = new Set(
  [...template.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1]),
);

const codeNames = [...names].sort();
const missing = codeNames.filter((name) => !templateNames.has(name));
const extra = [...templateNames].filter((name) => !codeNames.includes(name)).sort();

console.log(`CODE_NAMES=${codeNames.length} TEMPLATE_NAMES=${templateNames.size}`);
console.log('--- READ BY THE CODE BUT NOT IN THE TEMPLATE ---');
console.log(missing.join('\n'));
console.log('--- IN THE TEMPLATE BUT NEVER READ BY THE CODE ---');
console.log(extra.join('\n'));
