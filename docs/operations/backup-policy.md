# The backup policy

What is promised about the data, who is responsible for keeping that promise,
and how anyone can check that it was kept.

The mechanics — how an export is taken, how it is verified, how a restore is
done — are in [the backup and recovery guide](backup-recovery.md). This
document is the policy around them: what the schedule is, who owns it, what
it costs and what happens when it fails.

---

## 1. The promise

|                              |                                                                                         |
| ---------------------------- | --------------------------------------------------------------------------------------- |
| **Recovery point objective** | Not established; the automated export runs daily and can be delayed by GitHub Actions. |
| **Recovery time objective**  | Not established; no production restore drill has been completed.                       |
| **Backups taken**            | Daily at 02:00 UTC, on a best-effort GitHub Actions schedule.                           |
| **Kept**                     | Thirty days as a GitHub Actions artifact.                                               |
| **Proved**                   | Archive integrity, required tables and document counts are checked; restore is unproven. |

The workflow proves that an export is structurally intact. It does **not**
prove that the export can be restored. Do not treat the RPO, RTO, off-site
retention or restore-drill targets in older planning documents as current
operational commitments.

---

## 2. What is protected, and what is not

| What                                              | Protected | How                                                  |
| ------------------------------------------------- | --------- | ---------------------------------------------------- |
| Every table and every row in the database         | Yes       | `convex export`                                      |
| Uploaded files — documents, photographs, avatars  | Yes       | `convex export --include-file-storage`               |
| The schema                                        | Yes       | Inside the export archive                           |
| The platform settings and the audit trail         | Yes       | They are rows                                        |
| The code                                          | Separately | Git; the export manifest does not record a revision |
| Environment secrets                               | **No**    | See §4                                               |
| The payment provider's own records                | **No**    | See §4                                               |

The last two are the ones people get wrong. A restored database knows what
the payment provider did, and it cannot make the provider do it again. A
restored deployment cannot sign a payment without the provider's secret.

---

## 3. The schedule, and who runs it

| Backup or check       | When                         | Current implementation                     |
| --------------------- | ---------------------------- | ------------------------------------------- |
| Automated export      | Daily at 02:00 UTC, best-effort | `Backup` workflow; artifact retained 30 days |
| Manual export         | On demand                    | `tools/backup/backup.ts`; retention is up to the operator |
| Restore drill         | Not scheduled                | No successful restore drill is recorded    |

The daily export is the workflow in `.github/workflows/backup.yml`. It runs on
a schedule, writes the archive as a workflow artifact, and keeps it for
thirty days.

**Known gaps.**

1. **No independent copy.** The artifact lives in GitHub; no weekly or monthly
   off-site copy is automated.

2. **No restore proof.** A runbook describes a restore, but it has not been
   verified against a scratch deployment.

3. **No external failure alert.** GitHub's built-in workflow notifications
   depend on repository notification settings; no dedicated backup alert is
   configured. Check the Actions run history manually until monitoring exists.

---

## 4. The secrets

The environment secrets are not in the backup, and cannot be. They are
recovered from the provider that issued them:

| Secret                         | Recovered from                                   |
| ------------------------------ | ------------------------------------------------ |
| Authentication and sweep keys  | The secrets manager                              |
| Email provider key             | The Resend account and secrets manager           |
| Payment provider keys          | The relevant provider dashboards                 |
| `CONVEX_DEPLOY_KEY`            | The repository's Actions secrets and secret store |
| The database credentials       | Convex, through the deployment key               |

Restore the matching secrets before enabling traffic or accepting payments.
Payment callback verification depends on the configured provider secrets.

---

## 5. Restore proof

No restore drill is currently scheduled or recorded. The following is a
proposed checklist for a future drill, not evidence that recovery has been
tested:

1. Use a verified export from the GitHub Actions artifact or a manual export.
2. Restore it into a scratch deployment.
3. Check that it is not merely a file that was produced — check that it is
   data that came back:
   - the row counts per table match the manifest;
   - the schema matches the schema that is deployed;
   - a known listing is there, with its photographs;
   - an agency can read its own records and **cannot** read another's — the
     tenant boundary survives the restore;
   - the payment ledger balances against the transaction list.
4. Destroy the scratch deployment.
5. Record the date, archive, revision used for the code, and outcome.

---

## 6. Responsibilities

| Who           | Current responsibility                                      |
| ------------- | ------------------------------------------------------------ |
| Operations    | Check scheduled workflow runs and retain any manual exports. |
| Engineering   | Maintain export tooling and plan recovery when required.     |
| Platform team | Control access to exports and the production deployment.      |

---

## 7. What this policy does not cover, yet

These are honest gaps, not oversights. Each one needs a decision before the
platform carries anything a person would be upset to lose.

| Gap                            | Why it matters                                      | What it needs                                  |
| ------------------------------ | --------------------------------------------------- | ---------------------------------------------- |
| No independent artifact copy   | GitHub is a shared failure domain                  | Off-site storage with independent retention    |
| No restore drill               | An intact archive may still fail to restore         | A successful scratch-deployment restore        |
| No dedicated failure alert     | A failed scheduled export may go unnoticed          | Monitoring tied to workflow status             |
| No measured RPO or RTO          | Recovery expectations cannot be promised             | Repeated restore drills and approved targets   |
| Secrets are not in the archive | A restore cannot authenticate to external services  | Managed secret storage and a recovery rehearsal |

---

## 8. How to check the policy is being kept

Anybody can run this:

```bash
# The last export.
ls -lt ./backups

# What is in it.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/verify-backup.ts ./backups/<the-file>

# Take a manual export; this is not a restore drill.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/backup.ts --deployment prod --out ./backups
```

And the questions to ask the person who owns it:

- When did the last export run, and did it verify?
- Has a restore been completed in a scratch deployment?
- Is an off-site copy configured?
- Are the authentication, email and payment secrets recoverable?

Do not treat an export or a manifest as proof of a successful restore.
