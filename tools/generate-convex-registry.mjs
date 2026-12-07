#!/usr/bin/env node
/**
 * Generate the Convex function registry.
 *
 * The registry lists every public Convex function, the arguments it accepts,
 * and whether it takes a session token. Both applications read it, and that is
 * the point: a client that attaches a token to a function which does not accept
 * one is rejected by the backend, and a client that forgets to attach a token
 * silently shows the anonymous view of the screen. Both mistakes are easy to
 * make by hand across two hundred functions, so the list is generated from the
 * backend source instead of written out by people.
 *
 * Run it with `node tools/generate-convex-registry.mjs`. The result is checked
 * by a test, so a change to the backend without a regeneration fails the build
 * rather than failing on a phone.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format } from 'prettier';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const convexRoot = join(repoRoot, 'convex');
const outputFile = join(repoRoot, 'packages', 'shared', 'src', 'convex', 'registry.ts');

/** Every Convex source file, excluding the tests. */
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

/**
 * The module path Convex addresses a function by.
 *
 * `convex/platform/users.ts` is `platform/users`, and the function `listUsers`
 * inside it is `platform/users:listUsers`.
 */
function modulePath(file) {
  const relativePath = relative(convexRoot, file).split(sep).join('/');
  return relativePath.replace(/\.ts$/, '');
}

/**
 * Find the argument names of a Convex function.
 *
 * The arguments are always an object literal, so the keys are read off the
 * literal. Nested calls — `v.optional(v.string())` — are skipped because only
 * the top-level names matter, but the value is still read, because whether an
 * argument is optional decides whether a client may leave it out.
 */
function readArgumentNames(source, declarationIndex) {
  const body = source.slice(declarationIndex);

  const argsStart = body.search(/\n\s{2}args:\s*\{/);
  if (argsStart === -1) {
    // Some functions declare their arguments in another shape; those are
    // reported rather than guessed at, so the generator notices them.
    return /\n\s{2}args:/.test(body)
      ? { names: null, required: [], spread: false }
      : { names: [], required: [], spread: false };
  }

  const open = body.indexOf('{', argsStart);
  let depth = 0;
  let close = -1;

  for (let index = open; index < body.length; index += 1) {
    const character = body[index];
    if (character === '{') depth += 1;
    if (character === '}') {
      depth -= 1;
      if (depth === 0) {
        close = index;
        break;
      }
    }
  }

  if (close === -1) return { names: null, required: [], spread: false };

  const literal = body.slice(open + 1, close);
  const names = [];
  const required = [];
  let spread = false;
  let depthHere = 0;

  // The argument lists carry doc comments, and a comment may itself contain a
  // comma — so the comments come out before the literal is split.
  const withoutComments = literal.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

  // Split the literal on the commas that sit at its top level.
  let current = '';
  const parts = [];
  for (const character of withoutComments) {
    if (character === '{' || character === '(' || character === '[') depthHere += 1;
    if (character === '}' || character === ')' || character === ']') depthHere -= 1;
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
    if (entry.startsWith('...')) {
      spread = true;
      continue;
    }
    const match = entry.match(/^([A-Za-z_$][\w$]*)\s*:\s*([\s\S]*)$/);
    if (match) {
      const [, name, value] = match;
      names.push(name);
      if (!value.trimStart().startsWith('v.optional(')) required.push(name);
      continue;
    }
    // A shorthand property (`{ token }`) — the name is the property itself.
    const shorthand = entry.match(/^([A-Za-z_$][\w$]*)$/);
    if (shorthand) {
      names.push(shorthand[1]);
      required.push(shorthand[1]);
      continue;
    }
    return { names: null, required: [], spread };
  }

  return { names, required, spread };
}

const sources = collectSources(convexRoot);
const functions = {};
const unreadable = [];

for (const file of sources) {
  const source = readFileSync(file, 'utf8');
  const module = modulePath(file);

  const declaration = /export const (\w+) = (query|mutation|action)\(\{/g;
  let match;

  while ((match = declaration.exec(source)) !== null) {
    const [, name, kind] = match;
    const { names, required, spread } = readArgumentNames(source, match.index);

    if (names === null) {
      unreadable.push(`${module}:${name}`);
      continue;
    }

    functions[`${module}:${name}`] = {
      kind,
      args: names,
      required,
      ...(spread ? { spread: true } : {}),
    };
  }
}

const sorted = Object.keys(functions).sort();
const entries = sorted
  .map((name) => {
    const record = functions[name];
    const args = record.args.map((argument) => `'${argument}'`).join(', ');
    const required = record.required.map((argument) => `'${argument}'`).join(', ');
    const spread = record.spread ? ', spread: true' : '';
    return `  '${name}': { kind: '${record.kind}', args: [${args}], required: [${required}]${spread} },`;
  })
  .join('\n');

const union = sorted.map((name) => `  | '${name}'`).join('\n');

const contents = `/**
 * The Convex function registry.
 *
 * This file is generated — do not edit it by hand. Run
 * \`node tools/generate-convex-registry.mjs\` after changing the backend, and
 * commit the result with the change that caused it.
 *
 * The registry records what each public function accepts. A client uses it to
 * attach the session token only to the functions that take one, because the
 * backend rejects a call that carries an argument it did not ask for.
 */

/**
 * The name of a public Convex function.
 *
 * The list is generated, so a function that does not exist cannot be called
 * by mistake — the mistake is a type error rather than a runtime failure.
 */
export type ConvexFunctionName =
${union};

/** What one Convex function looks like to a client. */
export interface ConvexFunctionSpec {
  /** Whether the function reads, writes or acts outside the database. */
  readonly kind: 'query' | 'mutation' | 'action';
  /** The arguments the function accepts. */
  readonly args: readonly string[];
  /** The arguments the function insists on. */
  readonly required: readonly string[];
  /** Whether the arguments are spread in from somewhere else. */
  readonly spread?: boolean;
}

/** Every public Convex function, keyed by its name. */
export const CONVEX_FUNCTIONS: Readonly<Record<ConvexFunctionName, ConvexFunctionSpec>> = {
${entries}
};

/**
 * Does the function take a session token?
 *
 * A function that does not take one is called without a token, even when
 * somebody is signed in — the backend rejects a call that carries an argument
 * it did not ask for.
 */
export function acceptsSessionToken(name: string): boolean {
  return CONVEX_FUNCTIONS[name as ConvexFunctionName]?.args.includes('token') ?? false;
}

/**
 * Does the function insist on a session token?
 *
 * A function that does cannot be called by an anonymous visitor at all.
 */
export function requiresSessionToken(name: string): boolean {
  const spec = CONVEX_FUNCTIONS[name as ConvexFunctionName];
  if (!spec) return false;

  return spec.required.includes('token');
}

/**
 * The names of every public Convex function.
 */
export const CONVEX_FUNCTION_NAMES: readonly ConvexFunctionName[] = Object.keys(
  CONVEX_FUNCTIONS,
).sort() as ConvexFunctionName[];
`;

mkdirSync(join(repoRoot, 'packages', 'shared', 'src', 'convex'), { recursive: true });

// The generated file goes through Prettier, so regenerating it never leaves
// the format check failing.
const prettierConfig = JSON.parse(readFileSync(join(repoRoot, '.prettierrc.json'), 'utf8'));

const formatted = await format(contents, {
  ...prettierConfig,
  parser: 'typescript',
  filepath: outputFile,
});

writeFileSync(outputFile, formatted, 'utf8');

process.stdout.write(`Wrote ${sorted.length} functions to ${relative(repoRoot, outputFile)}\n`);

if (unreadable.length > 0) {
  process.stdout.write(`Unread argument lists: ${unreadable.join(', ')}\n`);
  process.exitCode = 1;
}
