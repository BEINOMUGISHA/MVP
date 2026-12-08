import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * The Convex function registry has to match the backend.
 *
 * The registry is generated from the backend source, and both applications
 * read it: the website uses its type to catch a function that does not
 * exist, and the phone uses it to decide which calls carry a session token.
 *
 * A backend change that is not regenerated leaves the registry describing
 * functions that are no longer there, and functions that are there but not
 * described. The first is a compile error; the second is a call that fails
 * at runtime, on a phone, in front of a customer. This test is what turns
 * that second one into a build failure instead.
 */

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const convexRoot = join(repoRoot, 'convex');
const registryFile = join(repoRoot, 'packages', 'shared', 'src', 'convex', 'registry.ts');

/** Every source file under the backend, except the tests. */
function collectSources(directory: string): string[] {
  const found: string[] = [];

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

/** The names the registry holds. */
function registeredNames(): string[] {
  const source = readFileSync(registryFile, 'utf8');
  const body = source.slice(source.indexOf('CONVEX_FUNCTIONS:'));

  return [...body.matchAll(/^ {2}'([^']+)':/gm)]
    .map((match) => match[1])
    .filter((name): name is string => name !== undefined)
    .sort();
}

/** The names the backend defines. */
function definedNames(): string[] {
  const names: string[] = [];

  for (const file of collectSources(convexRoot)) {
    const source = readFileSync(file, 'utf8');
    const module = relative(convexRoot, file).split(sep).join('/').replace(/\.ts$/, '');

    const declaration = /^export const (\w+) = (?:query|mutation|action)\(/gm;
    let match: RegExpExecArray | null;

    while ((match = declaration.exec(source)) !== null) {
      const name = match[1];

      if (name) names.push(`${module}:${name}`);
    }
  }

  return names.sort();
}

describe('the Convex function registry', () => {
  it('holds every public function the backend defines', () => {
    const defined = definedNames();
    const registered = registeredNames();

    const missing = defined.filter((name) => !registered.includes(name));

    assert.deepEqual(
      missing,
      [],
      'These functions are defined but not in the registry. Run: node tools/generate-convex-registry.mjs',
    );
  });

  it('holds no function the backend has removed', () => {
    const defined = definedNames();
    const registered = registeredNames();

    const stale = registered.filter((name) => !defined.includes(name));

    assert.deepEqual(
      stale,
      [],
      'These functions are in the registry but no longer defined. Run: node tools/generate-convex-registry.mjs',
    );
  });

  it('addresses the AI functions by their real names', () => {
    // The AI functions live in `convex/ai/`, so Convex addresses them as
    // `ai/assistant:...` and `ai/approvals:...`. Calling them as `ai:...`
    // fails at runtime, which is how the live site's AI routes were broken.
    const registered = registeredNames();

    assert.ok(
      registered.includes('ai/assistant:prepareCustomerSearch'),
      'The customer search should be addressed as ai/assistant:prepareCustomerSearch.',
    );
    assert.ok(
      registered.includes('ai/approvals:listApprovals'),
      'The approval queue should be addressed as ai/approvals:listApprovals.',
    );

    assert.equal(
      registered.some((name) => name.startsWith('ai:')),
      false,
      'No function should be addressed as ai:... — the assistants live in convex/ai/.',
    );
  });
});
