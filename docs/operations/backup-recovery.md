# Backup and recovery

How WEB INFO-NET's data is backed up, how a backup is proven, and what to do
when something has gone wrong.

The export tooling checks archive integrity and required tables. A restore
procedure has not yet been validated in a scratch deployment; the documented
restore steps must not be treated as tested recovery.

---

## 1. What is and is not backed up

| What                                               | Backed up | How                                           |
| -------------------------------------------------- | --------- | --------------------------------------------- |
| The database — every table, every row              | Yes       | `convex export`                               |
| Uploaded files — documents, photos, avatars        | Yes       | `convex export --include-file-storage`        |
| The schema                                         | Yes       | Inside the export archive                     |
| The platform settings (`platformConfig`)           | Yes       | They are rows in the database                 |
| The audit trail (`auditLogs`)                      | Yes       | It is a row in the database                   |
| The application code                               | Separately | Git; the export manifest does not record a commit |
| Environment secrets — payment keys, auth secrets   | **No**    | See §6                                        |
| Third-party state — the payment provider's records | **No**    | See §6                                        |

The last two are the ones people get wrong. A restored database knows what
the payment provider did, but it cannot make the provider do it again. A
restored deployment cannot sign a payment without its provider secret. Both
are recovered from somewhere other than the backup.

---

## 2. The schedule, and what it buys

| Backup or check   | Current schedule                 | Current retention / status                |
| ----------------- | -------------------------------- | ----------------------------------------- |
| Automated export  | Daily at 02:00 UTC, best-effort  | GitHub Actions artifact; 30 days          |
| Manual export     | On demand                       | Operator-managed                           |
| Off-site copy     | Not configured                  | None known                                 |
| Restore drill     | Not scheduled                   | No successful drill is recorded           |

No RPO or RTO has been established. A daily export may leave more than 24
hours of writes unrecoverable, and a production restore time has not been
measured. Convex provider-level recovery features must not be assumed unless
they are enabled and verified for the deployment.

---

## 3. Taking a backup

```bash
# From the repository root, with the production credentials in the
# environment. The script asks Convex for the export, writes the manifest
# beside it, and refuses to produce one that is not sound.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/backup.ts --deployment prod --out ./backups
```

The script will:

1. run `convex export --deployment prod --include-file-storage`;
2. refuse to continue if the file that comes back is not an archive;
3. refuse to continue if the archive is missing any of the tables the
   platform cannot work without — `users`, `agencies`, `agencyMemberships`,
   `properties`, `paymentTransactions`, `paymentRefunds`,
   `viewingCreditLedger`, `viewingBookings`, `auditLogs`, `subscriptions`;
4. refuse to continue if `users`, `agencies` or `properties` is empty,
   because an empty platform is a broken platform, not an empty one;
5. write a manifest holding the archive's SHA-256 checksum, its size, the
   tables it holds and the number of documents in each.

Two files come out. **Keep both.** The manifest is what proves the archive
is still the one you took; an archive on its own is only a file.

**The `--deployment` flag and a deploy key do not go together.** The Convex
CLI refuses the pair — "The `--deployment` flag cannot be used with
CONVEX_DEPLOY_KEY" — because a deploy key already names the deployment. The
script leaves the flag out when `CONVEX_DEPLOY_KEY` is set, which is how the
nightly workflow runs, and passes it when there is no key and the CLI has to
be told which deployment to reach.

---

## 4. Proving a backup

```bash
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/verify-backup.ts --archive ./backups/webinfo-net-prod-<stamp>.zip
```

The check answers three questions:

- **Is this the archive the manifest describes?** The checksum settles it. A
  file whose checksum has changed has either been damaged or has been
  tampered with, and both are worth knowing about.
- **Does it hold everything the platform needs?** The required tables are
  listed above.
- **Does it hold the same number of documents as it did when the backup was
  taken?** This is the check that catches the failure that matters most: a
  truncated archive can be a perfectly valid ZIP and still be missing the
  last hundred documents.

Run it on every backup as it is taken, and again at the start of every
restore drill. A backup that has never been verified is a hope.

---

## 5. Restoring

### 5.1 Before you start

**Restore has not been validated in a scratch deployment.** The commands
below are operational guidance, not a proven recovery procedure. Do not run
`--replace-all` against production until a scratch restore has succeeded and
the incident lead has approved the exact archive and target.

- **Stop the writes.** Put the platform into maintenance mode, or scale the
  deployment to zero, so that nothing is written while the restore runs.
  A restore into a live deployment interleaves the old data and the new.
- **Take a backup of what is there now**, even though you believe it is
  broken. Restoring over the top of something is irreversible, and the
  thing you restore over may hold the evidence of what went wrong.
- **Work out which restore you need** — see §5.4.

### 5.2 A full restore

```bash
# Restore into a scratch deployment first, never production during a drill.
npx convex import --deployment <scratch-deployment> --replace-all --yes ./backups/webinfo-net-prod-<stamp>.zip

# Select the matching code revision from deployment release records.
git checkout <known-good-revision>
pnpm install
pnpm build

# Deploy functions to the scratch deployment.
npx convex deploy --deployment <scratch-deployment>

# Restore secrets from their secret store before validating integrations. See §6.
```

`--replace-all` deletes every table that is not in the archive, and clears
every table that is in the schema but not in the archive. That is what
makes the restore exact, and it is also why it is dangerous: it will remove
a table that was added after the backup was taken.

### 5.3 A partial restore — one table, one agency

No tested partial-restore procedure is maintained. Table- or agency-level
recovery requires an incident-specific export, review and import plan; do not
copy an unverified command into production.

### 5.4 Choosing the restore

| What happened                            | What to restore                                                                                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------- |
| A table was corrupted                    | That table, from the last good backup                                                           |
| One agency's data is wrong               | That agency's rows, from the last good backup                                                   |
| The deployment was deleted               | Everything, from the most recent verified backup                                                |
| The deployment was compromised           | Everything, from the last backup taken **before** the compromise — and rotate every secret (§6) |
| A release broke the application          | The code, from the previous release. The data is usually fine                                   |
| The provider's records and ours disagree | Neither side. Reconcile against the provider's statement (§7)                                   |

---

## 6. The secrets, and the things the backup cannot carry

These are restored from somewhere else, and the runbook is where that
somewhere else is written down.

| Secret                     | Where it lives               | How it comes back                        |
| -------------------------- | ---------------------------- | ---------------------------------------- |
| Payment provider keys      | The deployment's environment | Re-entered from the provider's dashboard |
| Authentication secrets     | The deployment's environment | Re-entered from the secret store         |
| The database URL           | The deployment's environment | Re-entered from the secret store         |
| Object-storage credentials | The deployment's environment | Re-entered from the provider             |
| The provider's own records | The provider                 | Requested from the provider              |

**On a compromise, every secret in the table above is rotated.** A restore
into a deployment whose secrets were stolen puts the attacker back in.

---

## 7. The drill

A backup that has never been restored is a hypothesis. No monthly or
quarterly restore drill is currently scheduled or recorded.

When a drill is approved, somebody who did not write the backup script should:

1. Create a scratch deployment, never the production one.
2. Restore the most recent verified backup into it.
3. Check the restore against the manifest: the table counts must match.
4. Check the platform actually works on it:
   - sign in as a platform administrator and open the security screen — it
     must report on the restored data, not on an empty platform;
   - open a listing, a payment and a viewing booking and check that they
     show what the manifest says they should;
   - run the application's own test suite against it.
5. Destroy the scratch deployment.
6. Write down what happened, in the incident log, with the date.

If a drill fails, do not report the archive as recoverable until the failure
is understood and a subsequent restore succeeds.

---

## 8. The recovery checklist

Print this. Use it during an incident.

1. **Write it down.** What happened, when, and what was seen.
2. **Stop the bleeding.** If the cause is unknown, scale the deployment to
   zero. Downtime is recoverable; a corrupted ledger is not.
3. **Preserve the evidence.** Take a backup of the current state before
   changing anything, even if it looks broken.
4. **Decide the scope.** Full restore, partial restore, or no restore —
   §5.4.
5. **Find the last good backup.** The most recent one that has been
   _verified_, not merely the most recent one.
6. **Restore into a scratch deployment first** if there is time. It turns a
   four-hour restore into a four-hour check.
7. **Rotate the secrets** if the cause was a compromise — §6.
8. **Reconcile against the provider** if money was involved — §7.
9. **Check the audit trail.** The trail is in the backup, so it survives the
   incident. Use it to work out what happened.
10. **Bring the platform back up**, then tell the people it affects what
    happened and what was done.

---

## 9. Where this sits in the security posture

The audit's `api-security` and `audit-logging` control areas both depend on
the trail being intact, which depends on the backup being sound. That is why
the verification script refuses an archive without a manifest, and why the
manifest records a checksum rather than a timestamp: a timestamp can be
forged by touching a file, and a checksum cannot.

The monthly drill is what keeps the promise honest. The audit reports on
the platform's live state; the drill reports on the platform's ability to
survive.
