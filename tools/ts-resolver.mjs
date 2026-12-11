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
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
const here = dirname(fileURLToPath(import.meta.url));

/** The repository root. */
const root = resolvePath(here, '..');

/** Where the web application's own `@/` alias points. */
const WEB_SRC = resolvePath(root, 'apps', 'web', 'src');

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

/**
 * The application's own `@/` alias.
 *
 * The web application imports its own modules as `@/lib/...`. The bundler
 * knows that alias; Node does not, so the resolver teaches it. Without this
 * the web application's modules cannot be imported by the test suite at all,
 * and the only thing that can be tested is the shared packages.
 *
 * The alias is rooted at the web application's `src` directory, which is
 * where the application's own `tsconfig.json` puts it.
 */
function toAliasSource(specifier) {
  if (!specifier.startsWith('@/')) return null;

  const rest = specifier.slice(2);
  const candidates = [];

  if (/\.[a-z]+$/i.test(rest)) {
    candidates.push(rest.replace(/\.js$/, '.ts'));
  } else {
    candidates.push(`${rest}.ts`, `${rest}/index.ts`);
  }

  for (const candidate of candidates) {
    const file = resolvePath(WEB_SRC, candidate);
    if (existsSync(file)) return pathToFileURL(file).href;
  }

  return null;
}

/**
 * `next/headers`, without its extension.
 *
 * Next.js publishes the module as `next/headers.js` and declares no
 * `exports` map, so Node's own resolver looks for a file called `headers`
 * and does not find one. The bundler finds it; this teaches Node the same.
 */
function toNextHeaders(specifier) {
  return specifier === 'next/headers' ? 'next/headers.js' : null;
}

export async function resolve(specifier, context, nextResolve) {
  const candidate = toTypeScriptSource(specifier, context.parentURL);
  if (candidate) {
    return { url: candidate.href, shortCircuit: true };
  }

  const alias = toAliasSource(specifier);
  if (alias) {
    return { url: alias, shortCircuit: true };
  }

  const nextHeaders = toNextHeaders(specifier);
  if (nextHeaders) {
    return nextResolve(nextHeaders, context);
  }

  return nextResolve(specifier, context);
}
