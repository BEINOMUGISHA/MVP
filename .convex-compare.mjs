// Temporary: compare the repo's Convex functions with what is deployed.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const repoRoot = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const convexRoot = join(repoRoot, 'convex');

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

const repoPublic = new Set();
const repoInternal = new Set();
for (const file of collectSources(convexRoot)) {
  const module = relative(convexRoot, file).split(sep).join('/').replace(/\.ts$/, '');
  const source = readFileSync(file, 'utf8');
  const declaration =
    /export const (\w+) = (internalQuery|internalMutation|internalAction|query|mutation|action)\(\{/g;
  let match;
  while ((match = declaration.exec(source)) !== null) {
    const [, name, kind] = match;
    const full = `${module}:${name}`;
    if (kind.startsWith('internal')) repoInternal.add(full);
    else repoPublic.add(full);
  }
}

const raw = readFileSync(join(repoRoot, process.argv[2] ?? '.convex-before.txt'), 'utf8');
const spec = JSON.parse(raw.slice(raw.indexOf('{')));
const deployedPublic = new Set();
const deployedInternal = new Set();
for (const fn of spec.functions) {
  const name = fn.identifier.replace(/\.js:/, ':');
  if (fn.visibility.kind === 'public') deployedPublic.add(name);
  else deployedInternal.add(name);
}

const missingPublic = [...repoPublic].filter((n) => !deployedPublic.has(n)).sort();
const extraPublic = [...deployedPublic].filter((n) => !repoPublic.has(n)).sort();
const missingInternal = [...repoInternal].filter((n) => !deployedInternal.has(n)).sort();
const extraInternal = [...deployedInternal].filter((n) => !repoInternal.has(n)).sort();

console.log(`repo public=${repoPublic.size} deployed public=${deployedPublic.size}`);
console.log(`repo internal=${repoInternal.size} deployed internal=${deployedInternal.size}`);
console.log(`MISSING_PUBLIC=${missingPublic.length}`);
console.log(missingPublic.join(' '));
console.log(`EXTRA_PUBLIC=${extraPublic.length}`);
console.log(extraPublic.join(' '));
console.log(`MISSING_INTERNAL=${missingInternal.length}`);
console.log(missingInternal.join(' '));
console.log(`EXTRA_INTERNAL=${extraInternal.length}`);
console.log(extraInternal.join(' '));
