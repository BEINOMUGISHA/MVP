#!/usr/bin/env node
/**
 * Build the site for the browser-level tests, and optionally serve it.
 *
 * The build has one job: make sure the site has **no** backend behind it, so
 * the tests exercise the public site in its most deterministic form.
 *
 * `NEXT_PUBLIC_CONVEX_URL` is set to an empty string rather than left unset,
 * and that distinction matters twice over.
 *
 * **At build time.** Next.js reads its `.env.local` file only for variables
 * that are not already in the environment, so an empty string survives — and
 * an empty string is exactly what tells the site that there is no backend and
 * that it should serve its fixtures.
 *
 * **At serve time.** This is the part that is easy to miss. `next start`
 * loads `.env.local` *again*, at runtime, on the server. A build made
 * without a backend still talks to the real backend when it is started,
 * because the server reads the environment afresh. So the environment has to
 * be set for the server as well as for the build — which is what `--serve`
 * does, by starting the server with the variable already in its
 * environment.
 *
 * The build is a production build: minified, bundled and served by
 * `next start`, which is how the site behaves in production.
 */

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const port = process.env.E2E_PORT ?? '3000';

/** The environment the build and the server run with. */
const ENVIRONMENT = {
  /**
   * An empty string, not an absent variable: Next.js only fills in a
   * variable that is missing, and an empty one is missing as far as the
   * site is concerned.
   */
  NEXT_PUBLIC_CONVEX_URL: '',
  NEXT_PUBLIC_APP_URL: `http://localhost:${port}`,
};

/**
 * Run a command and wait for it.
 *
 * @param {string} command The command to run.
 * @param {string[]} args The arguments for the command.
 * @param {NodeJS.ProcessEnv} env The environment for the command.
 * @param {boolean} [inherit] Whether the child should keep running after
 *   this function returns.
 */
function run(command, args, env, inherit = false) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      cwd: root,
      env: { ...process.env, ...env },
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });

    child.on('error', rejectPromise);

    if (inherit) {
      // The server runs until the test run stops it, so its exit is not an
      // error and is not waited for.
      resolvePromise();
      return;
    }

    child.on('exit', (code) => {
      if (code === 0) {
        resolvePromise();
        return;
      }

      rejectPromise(new Error(`${command} ${args.join(' ')} exited with ${code}`));
    });
  });
}

async function main() {
  const serve = process.argv.includes('--serve');

  console.log('Building the site for the browser tests (no backend attached)…');

  // The `...` after the package name selects the site's workspace
  // dependencies as well as the site itself, and pnpm builds them in
  // dependency order. They have to be built: the packages ship a compiled
  // `dist`, so without this the site build cannot resolve them and the
  // server never starts.
  await run('pnpm', ['--filter', '@webinfo-net/web...', 'build'], ENVIRONMENT);

  console.log('The site is built.');

  if (!serve) return;

  console.log('Starting the site…');

  // The server has to be started with the same environment as the build, or
  // it reads `.env.local` afresh and finds a backend that the build was
  // deliberately made without.
  await run(
    'pnpm',
    ['--filter', '@webinfo-net/web', 'exec', 'next', 'start', '--port', port],
    ENVIRONMENT,
    true,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
