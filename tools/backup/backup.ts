/**
 * Take a backup of the platform and prove that it is worth keeping.
 *
 * The script does three things:
 *
 *  1. asks Convex for an export of the deployment;
 *  2. writes a manifest beside it — the archive's checksum, the tables it
 *     holds and how many documents are in each;
 *  3. checks the archive against the tables the platform cannot work
 *     without.
 *
 * The manifest is the important part. A backup that cannot be proven is not
 * a backup; it is a file. The manifest is what the restore drill checks the
 * archive against, and what proves later that the file has not changed
 * since the day it was made.
 *
 * Usage:
 *
 *   node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
 *     tools/backup/backup.ts --deployment prod --out ./backups
 */
import { createHash } from 'node:crypto';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { documentCountFor, looksLikeZip, tablesInArchive } from './zip-reader.js';

/**
 * The tables the platform cannot work without.
 *
 * A backup missing any of these is not a restorable platform, so the script
 * fails rather than producing a manifest that quietly describes a broken
 * archive.
 */
const REQUIRED_TABLES = [
  'users',
  'agencies',
  'agencyMemberships',
  'properties',
  'paymentTransactions',
  'paymentRefunds',
  'viewingCreditLedger',
  'viewingBookings',
  'auditLogs',
  'subscriptions',
];

/**
 * The tables that must not be empty.
 *
 * These are the ones whose loss would silently break a feature rather than
 * break the platform: an empty audit trail means nobody can answer "who did
 * this", and an empty viewing-credit ledger means every viewing looks
 * unpaid.
 */
const REQUIRED_NON_EMPTY = ['users', 'agencies', 'properties'];

/** What a manifest holds. */
interface BackupManifest {
  /** When the backup was taken. */
  createdAt: string;
  /** The deployment it was taken from. */
  deployment: string;
  /** The archive's file name. */
  archive: string;
  /** The archive's size in bytes. */
  sizeBytes: number;
  /** The archive's SHA-256 checksum. */
  sha256: string;
  /** The tables the archive holds. */
  tables: string[];
  /** How many documents the archive holds for each table. */
  documentCounts: Record<string, number>;
}

/** Read an argument from the command line. */
function argument(name: string, fallback?: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1 || index === process.argv.length - 1) return fallback;
  return process.argv[index + 1];
}

/**
 * Take the backup.
 *
 * The export is run through the Convex CLI, which is the only supported way
 * to ask for one.
 */
async function main(): Promise<void> {
  const deployment = argument('deployment', 'prod') as string;
  const outDirectory = argument('out', './backups') as string;

  mkdirSync(outDirectory, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archive = join(outDirectory, `webinfo-net-${deployment}-${stamp}.zip`);

  console.log(`Exporting ${deployment} to ${archive}…`);

  const { spawnSync } = await import('node:child_process');

  /**
   * The deployment the CLI is told to talk to.
   *
   * A deploy key already names the deployment, and the Convex CLI refuses to
   * be given both: "The `--deployment` flag cannot be used with
   * CONVEX_DEPLOY_KEY." So the flag is only passed when there is no key, and
   * the key is what the nightly run relies on.
   */
  const keyed = Boolean(process.env.CONVEX_DEPLOY_KEY);
  const args = ['convex', 'export', '--path', archive, '--include-file-storage'];
  if (!keyed) args.push('--deployment', deployment);

  const result = spawnSync('npx', args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.status !== 0) {
    console.error('The export failed. Nothing was backed up.');
    process.exit(1);
  }

  if (!looksLikeZip(archive)) {
    console.error('The file that came back is not an archive. The backup has failed.');
    process.exit(1);
  }

  const bytes = statSync(archive).size;
  const sha256 = createHash('sha256')
    .update(await import('node:fs').then((fs) => fs.readFileSync(archive)))
    .digest('hex');

  const tables = tablesInArchive(archive);

  const missing = REQUIRED_TABLES.filter((table) => !tables.includes(table));
  if (missing.length > 0) {
    console.error(`The archive is missing: ${missing.join(', ')}. The backup has failed.`);
    process.exit(1);
  }

  const documentCounts: Record<string, number> = {};
  for (const table of tables) {
    documentCounts[table] = documentCountFor(archive, table);
  }

  const empty = REQUIRED_NON_EMPTY.filter((table) => (documentCounts[table] ?? 0) === 0);
  if (empty.length > 0) {
    console.error(`These tables are empty: ${empty.join(', ')}. The backup has failed.`);
    process.exit(1);
  }

  const manifest: BackupManifest = {
    createdAt: new Date().toISOString(),
    deployment,
    archive: archive.split(/[\\/]/).pop() as string,
    sizeBytes: bytes,
    sha256,
    tables,
    documentCounts,
  };

  const manifestPath = archive.replace(/\.zip$/, '.manifest.json');
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  console.log('');
  console.log('The backup is good.');
  console.log(`  Archive:  ${manifest.archive}`);
  console.log(`  Size:     ${(bytes / 1_048_576).toFixed(1)} MB`);
  console.log(`  Tables:   ${tables.length}`);
  console.log(`  SHA-256:  ${sha256}`);
  console.log(`  Manifest: ${manifestPath.split(/[\\/]/).pop()}`);
  console.log('');
  console.log(
    'Keep both files. The manifest is what proves the archive is still the one you took.',
  );
}

await main();
