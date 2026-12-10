// Temporary: call every public query on the live deployment that needs no arguments.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const repoRoot = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const convexRoot = join(repoRoot, 'convex');
const deployment = 'https://necessary-panther-721.convex.cloud';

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

/** The argument names a function declares, and which of them it insists on. */
function readArguments(source, from) {
  const body = source.slice(from);
  const argsStart = body.search(/\n\s{2}args:\s*\{/);
  if (argsStart === -1) return { names: [], required: [] };

  const open = body.indexOf('{', argsStart);
  let depth = 0;
  let close = -1;
  for (let i = open; i < body.length; i += 1) {
    if (body[i] === '{') depth += 1;
    if (body[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  if (close === -1) return { names: [], required: [] };

  const literal = body
    .slice(open + 1, close)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

  const names = [];
  const required = [];
  let depthHere = 0;
  let current = '';
  const parts = [];
  for (const character of literal) {
    if ('{(['.includes(character)) depthHere += 1;
    if ('})]'.includes(character)) depthHere -= 1;
    if (character === ',' && depthHere === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += character;
  }
  parts.push(current);

  for (const part of parts) {
    const entry = part.trim();
    if (!entry) continue;
    const match = entry.match(/^([A-Za-z_$][\w$]*)\s*:\s*([\s\S]*)$/);
    if (match) {
      names.push(match[1]);
      if (!match[2].trimStart().startsWith('v.optional(')) required.push(match[1]);
      continue;
    }
    const shorthand = entry.match(/^([A-Za-z_$][\w$]*)$/);
    if (shorthand) {
      names.push(shorthand[1]);
      required.push(shorthand[1]);
    }
  }
  return { names, required };
}

const queries = [];
const mutations = [];
for (const file of collectSources(convexRoot)) {
  const module = relative(convexRoot, file).split(sep).join('/').replace(/\.ts$/, '');
  const source = readFileSync(file, 'utf8');
  const declaration =
    /export const (\w+) = (internalQuery|internalMutation|internalAction|query|mutation|action)\(\{/g;
  let match;
  while ((match = declaration.exec(source)) !== null) {
    const [, name, kind] = match;
    const { required } = readArguments(source, match.index);
    const full = `${module}:${name}`;
    if (kind === 'query') queries.push({ name: full, required });
    else if (kind === 'mutation' || kind === 'action') mutations.push({ name: full, required });
  }
}

const noArgs = queries.filter((q) => q.required.length === 0);
console.log(
  `queries=${queries.length} mutations/actions=${mutations.length} zero-arg queries=${noArgs.length}`,
);

const ok = [];
const refused = [];
const broken = [];

for (const query of noArgs) {
  try {
    const response = await fetch(`${deployment}/api/query`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: query.name, args: {} }),
    });
    const body = await response.json();
    if (body.status === 'success') {
      ok.push(query.name);
    } else {
      refused.push({ name: query.name, message: String(body.errorMessage) });
    }
  } catch (error) {
    broken.push({ name: query.name, message: error.message });
  }
}

console.log(
  `ANSWERED=${ok.length} REFUSED_OR_ERRORED=${refused.length} NETWORK_BROKEN=${broken.length}`,
);
console.log('--- ANSWERED ---');
console.log(ok.join(' '));
console.log('--- REFUSED_OR_ERRORED ---');
for (const r of refused) console.log(`${r.name} :: ${r.message.slice(0, 200)}`);

const { writeFileSync } = await import('node:fs');
writeFileSync(`${repoRoot}.convex-refusals.txt`, refused.map((r) => r.name).join('\n'), 'utf8');
console.log('--- MUTATIONS/ACTIONS WITH NO REQUIRED ARGS (not called) ---');
console.log(
  mutations
    .filter((m) => m.required.length === 0)
    .map((m) => m.name)
    .join(' '),
);
