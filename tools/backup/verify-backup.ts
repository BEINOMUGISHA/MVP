/**
 * Check that a backup is still the backup it says it is.
 *
 * The script answers three questions:
 *
 *  1. Is the archive the one the manifest describes? The checksum settles
 *     it: a file that has changed since the backup was taken is either
 *     damaged or has been tampered with, and both matter.
 *  2. Does it hold everything the platform needs to come back?
 *  3. Does it hold the same number of documents as it did when the backup
 *     was taken?
 *
 * The third question is the one that catches the failure that matters most:
 * a truncated archive can be a perfectly valid ZIP and still be missing the
 * last hundred documents.
 *
 * Usage:
 *
 *   node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
 *     tools/backup/verify-backup.ts --archive ./backups/webinfo-net-prod.zip
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

import { documentCountFor, looksLikeZip, tablesInArchive } from './zip-reader.js';

/** The tables the platform cannot work without. */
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

/** What a manifest holds. */
interface BackupManifest {
  createdAt: string;
  deployment: string;
  archive: string;
  sizeBytes: number;
  sha256: string;
  tables: string[];
  documentCounts: Record<string, number>;
}

/** Read an argument from the command line. */
function argument(name: string, fallback?: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1 || index === process.argv.length - 1) return fallback;
  return process.argv[index + 1];
}

/** Check a backup against its manifest. */
function main(): void {
  const archive = argument('archive');
  if (!archive) {
    console.error('Say which archive to check with --archive.');
    process.exit(1);
  }

  const manifestPath = archive.replace(/\.zip$/, '.manifest.json');

  let manifest: BackupManifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as BackupManifest;
  } catch {
    console.error(`There is no manifest beside the archive (${manifestPath}).`);
    console.error('An archive without a manifest cannot be proven, so it cannot be trusted.');
    process.exit(1);
  }

  const problems: string[] = [];

  if (!looksLikeZip(archive)) {
    console.error('That file is not an archive.');
    process.exit(1);
  }

  const bytes = readFileSync(archive);
  const sha256 = createHash('sha256').update(bytes).digest('hex');

  if (sha256 !== manifest.sha256) {
    problems.push(
      'The checksum does not match the manifest. The archive has changed since the backup was taken.',
    );
  }

  if (bytes.byteLength !== manifest.sizeBytes) {
    problems.push(
      `The archive is ${bytes.byteLength} bytes but the manifest says ${manifest.sizeBytes}.`,
    );
  }

  const tables = tablesInArchive(archive);

  const missing = REQUIRED_TABLES.filter((table) => !tables.includes(table));
  if (missing.length > 0) {
    problems.push(`The archive is missing: ${missing.join(', ')}.`);
  }

  for (const [table, expected] of Object.entries(manifest.documentCounts)) {
    const actual = documentCountFor(archive, table);
    if (actual !== expected) {
      problems.push(`${table} holds ${actual} documents; the manifest says ${expected}.`);
    }
  }

  console.log('');
  console.log(`Archive:  ${basename(archive)}`);
  console.log(`Taken:    ${manifest.createdAt}`);
  console.log(`From:     ${manifest.deployment}`);
  console.log(`Tables:   ${tables.length}`);
  console.log('');

  if (problems.length === 0) {
    console.log('The backup is intact and holds what the platform needs.');
    return;
  }

  console.error('The backup is not sound:');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

main();
