/**
 * A Node ESM resolver hook that lets TypeScript sources import each other
 * with `.js` specifiers.
 *
 * The backend and the shared packages are written in TypeScript but use
 * `moduleResolution: Bundler`, so they import siblings as `./lib/types.js`.
 * Node's own resolver looks for a literal `types.js` file and fails.
 *
 * This hook rewrites a relative `.js` specifier to its `.ts` source when that
 * file exists, and leaves everything else to Node. Combined with
 * `--experimental-strip-types` it lets the test suite import the real source
 * files directly, with no build step in between.
 *
 * Register it with:
 *   node --experimental-strip-types --import ./tools/register-ts-resolver.mjs --test ...
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Resolve a relative specifier to its TypeScript source.
 *
 * Two forms are handled:
 *
 *  - `./lib/auth.js` — the Node-style specifier, which has to point at the
 *    compiled `auth.js` but the source is `auth.ts`.
 *  - `./lib/auth` — the extensionless form the backend uses, which TypeScript
 *    resolves but Node does not.
 *
 * Only relative specifiers are rewritten — a bare package specifier such as
 * `@webinfo-net/shared` must keep resolving through `node_modules`.
 */
function toTypeScriptSource(specifier, parentURL) {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return null;
  if (!parentURL) return null;

  const candidates = [];

  if (specifier.endsWith('.js')) {
    candidates.push(specifier.replace(/\.js$/, '.ts'));
  } else if (!/\.[a-z]+$/i.test(specifier)) {
    candidates.push(`${specifier}.ts`, `${specifier}/index.ts`);
  }

  for (const candidate of candidates) {
    const url = new URL(candidate, parentURL);
    if (existsSync(fileURLToPath(url))) return url;
  }

  return null;
}

export async function resolve(specifier, context, nextResolve) {
  const candidate = toTypeScriptSource(specifier, context.parentURL);
  if (candidate) {
    return { url: candidate.href, shortCircuit: true };
  }

  return nextResolve(specifier, context);
}
