// Temporary: check that every refusing query has an authentication guard.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const repoRoot = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const convexRoot = join(repoRoot, 'convex');

const GUARDS = [
  'requireUser',
  'requirePlatformReader',
  'requirePlatformPermission',
  'requireAgencyAccess',
  'requireMembership',
  'requirePermission',
  'requireSignedIn',
  'requireStaff',
  'requireMember',
  'requireOwner',
  'requireRole',
];

function collectSources(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'test' || entry.name === 'node_modules') continue;
      found.push(...collectSources(path));
      continue;
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.d.ts')) continue;
    found.push(path);
  }
  return found;
}

/** The body of one exported function, from its declaration to the next one. */
function handlerOf(source, name) {
  const pattern = new RegExp(
    `export const ${name} = (query|mutation|action)\\(\\{[\\s\\S]*?\\n\\s*handler: async \\([^)]*\\) => \\{`,
  );
  const match = pattern.exec(source);
  if (!match) return null;

  const start = match.index + match[0].length;
  let depth = 1;
  for (let i = start; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i);
    }
  }
  return null;
}

const targets = readFileSync(`${repoRoot}.convex-refusals.txt`, 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean);

const sources = collectSources(convexRoot).map((file) => ({
  module: relative(convexRoot, file).split(sep).join('/').replace(/\.ts$/, ''),
  source: readFileSync(file, 'utf8'),
}));

const guarded = [];
const unguarded = [];

for (const target of targets) {
  const [module, name] = target.split(':');
  const file = sources.find((s) => s.module === module);

  if (!file) {
    unguarded.push(`${target} :: the module was not found`);
    continue;
  }

  const body = handlerOf(file.source, name);

  if (!body) {
    unguarded.push(`${target} :: the handler was not found`);
    continue;
  }

  const guard = GUARDS.find((g) => new RegExp(`\\b${g}\\s*\\(`).test(body));

  if (guard) guarded.push(`${target} :: ${guard}`);
  else unguarded.push(`${target} :: NO AUTH GUARD IN THE HANDLER`);
}

console.log(`checked=${targets.length} guarded=${guarded.length} unguarded=${unguarded.length}`);
console.log('--- GUARDS USED ---');
const counts = {};
for (const g of guarded) {
  const guard = g.split(':: ')[1];
  counts[guard] = (counts[guard] ?? 0) + 1;
}
console.log(counts);
console.log('--- WITHOUT A GUARD ---');
for (const u of unguarded) console.log(u);
