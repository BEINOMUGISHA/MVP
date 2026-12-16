#!/usr/bin/env node
/**
 * Put the backend into production.
 *
 * The script does four things, in this order, and stops at the first one that
 * fails:
 *
 *   1. **Check.** The environment file is read and the variables that the
 *      platform needs are checked for. A deployment with a missing secret is
 *      worse than no deployment, because it fails at the moment somebody
 *      tries to take a payment rather than at the moment it is released.
 *
 *   2. **Environment.** The variables are pushed to the production
 *      deployment.
 *
 *   3. **Deploy.** The functions, the indexes and the schema are pushed.
 *
 *   4. **Seed.** The demonstration data is written, through the one mutation
 *      that is allowed to write it — **only when `--seed` is given**.
 *
 * The seed is opt-in. A deployment that quietly writes a thousand invented
 * properties into a production database is a worse accident than a database
 * with nothing in it, and the person running the deploy should have to say
 * out loud that they mean it. `--no-seed` is still accepted, so a runbook
 * written before this change keeps working; it simply does nothing.
 *
 * Usage:
 *
 *   node tools/deploy/production.mjs --check
 *   node tools/deploy/production.mjs --env-only
 *   node tools/deploy/production.mjs
 *   node tools/deploy/production.mjs --seed
 */

import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');

/** The file that holds the production environment. */
const ENV_FILE = resolve(here, 'convex.production.env');

/** The template that shows what the file should hold. */
const ENV_TEMPLATE = resolve(here, 'convex.production.env.example');

/**
 * The variables the production deployment cannot run without.
 */
const REQUIRED = [
  ['SEED_TOKEN', 'the seed is refused without it'],
  ['SWEEP_SECRET', 'the scheduled sweep is refused without it'],
  ['PAYMENT_GATEWAY_MODE', 'the platform does not know which gateways to trust'],
  ['EMAIL_API_KEY', 'one-time codes and password reset messages cannot be delivered'],
  ['EMAIL_FROM', 'outgoing email has no verified sender'],
  ['NEXT_PUBLIC_APP_URL', 'password reset links have no trusted base URL'],
];

const LIVE_PROVIDERS = [
  {
    name: 'MTN Mobile Money',
    required: [
      'MTN_MOMO_API_KEY',
      'MTN_MOMO_API_SECRET',
      'MTN_MOMO_SUBSCRIPTION_ID',
      'MTN_MOMO_CALLBACK_SECRET',
      'MTN_MOMO_BASE_URL',
      'MTN_MOMO_TARGET_ENVIRONMENT',
    ],
    productionOnly: ['MTN_MOMO_BASE_URL', 'MTN_MOMO_TARGET_ENVIRONMENT'],
  },
  {
    name: 'Airtel Money',
    required: ['AIRTEL_MONEY_CLIENT_ID', 'AIRTEL_MONEY_CLIENT_SECRET'],
    productionOnly: ['AIRTEL_MONEY_BASE_URL', 'AIRTEL_MONEY_ENVIRONMENT'],
  },
  {
    name: 'Bank transfer',
    required: [
      'BANK_PAYMENT_CALLBACK_SECRET',
      'BANK_PAYMENT_BANK_NAME',
      'BANK_PAYMENT_ACCOUNT_NAME',
      'BANK_PAYMENT_ACCOUNT_NUMBER',
    ],
    productionOnly: [
      'BANK_PAYMENT_BANK_NAME',
      'BANK_PAYMENT_ACCOUNT_NAME',
      'BANK_PAYMENT_ACCOUNT_NUMBER',
    ],
  },
  {
    name: 'Card',
    required: [
      'CARD_GATEWAY_SECRET_KEY',
      'CARD_GATEWAY_CALLBACK_SECRET',
      'CARD_GATEWAY_BASE_URL',
    ],
    productionOnly: ['CARD_GATEWAY_BASE_URL'],
  },
  {
    name: 'Flutterwave',
    required: ['FLUTTERWAVE_SECRET_KEY', 'FLUTTERWAVE_WEBHOOK_SECRET'],
    productionOnly: ['FLUTTERWAVE_BASE_URL'],
  },
];

/**
 * The variables that are expected, and that a first release may leave empty.
 *
 * They are reported so that the person deploying knows what the platform
 * cannot do yet.
 */
const EXPECTED = [
  [
    'AUTH_PEPPER',
    'the password hashes depend on the database alone, so a stolen database is enough to attack offline',
  ],
  ['GOOGLE_MAPS_SERVER_KEY', 'the map and the distance matrix do not work'],
  ['STORAGE_BUCKET', 'photographs are served from the deployment, not from a bucket'],
  ['STORAGE_ACCESS_KEY_ID', 'as above'],
  ['STORAGE_SECRET_ACCESS_KEY', 'as above'],
  ['AI_API_KEY', 'the assistants cannot answer'],
];

/**
 * Read a `KEY=value` file.
 *
 * The repository has no dotenv dependency and does not need one: the file is
 * the same shape as the one the Convex CLI writes.
 *
 * @param {string} path The file to read.
 * @returns {Record<string, string>} The variables in it.
 */
function readEnvFile(path) {
  if (!existsSync(path)) return {};

  const values = {};

  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim();

    if (key) values[key] = value;
  }

  return values;
}

/**
 * Run a command and wait for it.
 *
 * @param {string} command The command to run.
 * @param {string[]} args The arguments for the command.
 * @param {NodeJS.ProcessEnv} env The environment for the command.
 */
function run(command, args, env = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      cwd: root,
      env: { ...process.env, ...env },
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });

    child.on('error', rejectPromise);

    child.on('exit', (code) => {
      if (code === 0) {
        resolvePromise();
        return;
      }

      rejectPromise(new Error(`${command} ${args.join(' ')} exited with ${code}`));
    });
  });
}

/**
 * Report what is missing and what is merely empty.
 *
 * @param {Record<string, string>} values The environment that was read.
 * @returns {boolean} Whether everything required is there.
 */
function check(values) {
  let sound = true;

  console.log('\nRequired:');

  for (const [name, why] of REQUIRED) {
    const value = values[name];

    if (value === undefined) {
      console.log(`  MISSING  ${name} — ${why}`);
      sound = false;
      continue;
    }

    if (!value) {
      console.log(`  EMPTY    ${name} — ${why}`);
      sound = false;
      continue;
    }

    console.log(`  ok       ${name}`);
  }

  const mode = values.PAYMENT_GATEWAY_MODE?.trim().toLowerCase();
  if (mode !== 'live') {
    console.log('  INVALID  PAYMENT_GATEWAY_MODE — production requires live mode');
    sound = false;
  }

  if (values.AUTH_EXPOSE_OTP?.trim().toLowerCase() !== 'false') {
    console.log('  INVALID  AUTH_EXPOSE_OTP — production must explicitly set this to false');
    sound = false;
  }

  const configuredProviders = LIVE_PROVIDERS.filter(
    (provider) =>
      provider.required.every((name) => Boolean(values[name]?.trim())) &&
      provider.productionOnly.every((name) => !/(sandbox|test)/i.test(values[name]?.trim() ?? '')),
  );
  if (configuredProviders.length === 0) {
    console.log('  MISSING  live payment provider — configure credentials for at least one provider');
    sound = false;
  } else {
    console.log(`  ok       live payment provider — ${configuredProviders.map((p) => p.name).join(', ')}`);
  }

  console.log('\nExpected (the release works without them, but less well):');

  for (const [name, consequence] of EXPECTED) {
    const value = values[name];

    if (!value) {
      console.log(`  absent   ${name} — ${consequence}`);
      continue;
    }

    console.log(`  ok       ${name}`);
  }

  return sound;
}

async function main() {
  const args = process.argv.slice(2);

  const checkOnly = args.includes('--check');
  const envOnly = args.includes('--env-only');
  // The seed is opt-in: writing the demonstration marketplace into a
  // production database has to be asked for, not inherited.
  const seed = args.includes('--seed');

  if (!existsSync(ENV_FILE)) {
    console.error(`\nThere is no environment file at ${ENV_FILE}.`);
    console.error(`Copy the template and fill it in:\n`);
    console.error(
      '  cp tools/deploy/convex.production.env.example tools/deploy/convex.production.env\n',
    );
    process.exitCode = 1;
    return;
  }

  const values = readEnvFile(ENV_FILE);

  console.log('\nThe production environment:');
  const sound = check(values);

  if (!sound) {
    console.error('\nSomething required is missing. Fix it before deploying.\n');
    process.exitCode = 1;
    return;
  }

  if (checkOnly) {
    console.log('\nThe environment is sound.\n');
    return;
  }

  console.log('\nPushing the environment to the production deployment…');
  await run('npx', ['convex', 'env', 'set', '--from-file', ENV_FILE, '--prod']);

  console.log('\nThe environment on the deployment, by name:');
  await run('npx', ['convex', 'env', 'list', '--prod', '--names-only']);

  if (envOnly) return;

  console.log('\nDeploying the functions, the indexes and the schema…');
  await run('npx', ['convex', 'deploy']);

  if (seed) {
    console.log('\nWriting the demonstration data…');
    await run('pnpm', ['seed:convex'], { SEED_TOKEN: values.SEED_TOKEN });
  } else {
    console.log('\nThe seed was skipped. Pass --seed to write the demonstration data.');
  }

  console.log('\nChecking the deployment answers…');
  await run('npx', ['convex', 'run', 'properties:getPublicStats', '{}']);

  console.log('\nThe backend is in production.');
  console.log('Copy the URL it printed into NEXT_PUBLIC_CONVEX_URL on the Vercel project.\n');
}

main().catch((error) => {
  console.error(`\n${error.message}\n`);
  process.exitCode = 1;
});
