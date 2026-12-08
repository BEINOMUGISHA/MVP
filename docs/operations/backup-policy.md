# The backup policy

What is promised about the data, who is responsible for keeping that promise,
and how anyone can check that it was kept.

The mechanics — how an export is taken, how it is verified, how a restore is
done — are in [the backup and recovery guide](backup-recovery.md). This
document is the policy around them: what the schedule is, who owns it, what
it costs and what happens when it fails.

---

## 1. The promise

|                              |                                                                                              |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| **Recovery point objective** | One hour of writes may be lost.                                                              |
| **Recovery time objective**  | Four hours for a full restore. One hour for a single table or a single agency's records.     |
| **Backups taken**            | Every day at 02:00 UTC.                                                                      |
| **Kept**                     | Thirty days for the daily export. Twelve months for the weekly. Seven years for the monthly. |
| **Proved**                   | A restore drill, every month, that actually restores.                                        |

**The rule the whole policy follows: a backup that cannot be proven is not a
backup.** The monthly drill is not paperwork. It is a restore into a scratch
deployment, followed by a check that the data is there.

---

## 2. What is protected, and what is not

| What                                             | Protected | How                                    |
| ------------------------------------------------ | --------- | -------------------------------------- |
| Every table and every row in the database        | Yes       | `convex export`                        |
| Uploaded files — documents, photographs, avatars | Yes       | `convex export --include-file-storage` |
| The schema                                       | Yes       | Inside the export archive              |
| The platform settings and the audit trail        | Yes       | They are rows                          |
| The code                                         | Yes       | Git, with the commit in the manifest   |
| Environment secrets                              | **No**    | See §4                                 |
| The payment provider's own records               | **No**    | See §4                                 |

The last two are the ones people get wrong. A restored database knows what
the payment provider did, and it cannot make the provider do it again. A
restored deployment cannot sign a payment without the provider's secret.

---

## 3. The schedule, and who runs it

| Backup                      | When                   | Kept for  | Run by                               |
| --------------------------- | ---------------------- | --------- | ------------------------------------ |
| The daily export            | 02:00 UTC              | 30 days   | The `Backup` workflow, automatically |
| The weekly export, off-site | Sunday                 | 12 months | The `Backup` workflow, by hand       |
| The monthly snapshot        | The first of the month | 7 years   | The `Backup` workflow, by hand       |
| The pre-release snapshot    | Before every deploy    | 90 days   | The person deploying                 |
| The restore drill           | Every month            | —         | Operations                           |

The daily export is the workflow in `.github/workflows/backup.yml`. It runs on
a schedule, writes the archive as a workflow artifact, and keeps it for
thirty days.

**Two things the workflow cannot do on its own.**

1. **The off-site copy.** A workflow artifact lives inside GitHub. It is a
   different failure domain from the deployment, which is the point, but it
   is not a different company. The weekly and monthly exports are copied to
   storage the organisation controls — an object store with its own
   retention rules — and that copy is a person doing a thing, not a schedule
   doing it.

2. **The restore drill.** The drill is manual on purpose. It restores into a
   scratch deployment and checks the data, and somebody has to look at the
   result and say so.

### The alert on the schedule

A scheduled workflow that fails is a silent failure unless something watches
it. The nightly export has an alert that fires when the run does not
succeed, and the alert is what makes the schedule a promise rather than a
hope.

**If the daily export has not run for more than 26 hours, that is an
incident.** It is not a ticket to look at next week: the protection the
policy promises is not being provided, and everybody who relies on it should
know.

---

## 4. The secrets

The environment secrets are not in the backup, and cannot be. They are
recovered from the provider that issued them:

| Secret                      | Recovered from                                            |
| --------------------------- | --------------------------------------------------------- |
| `SEED_TOKEN`                | The secrets manager                                       |
| `PAYMENT_SANDBOX_SECRET`    | The secrets manager                                       |
| The payment provider's keys | The provider's dashboard                                  |
| `SENTRY_AUTH_TOKEN`         | sentry.io                                                 |
| `CRON_SECRET`               | The secrets manager                                       |
| `CONVEX_DEPLOY_KEY`         | The repository's Actions secrets, and the secrets manager |
| The database credentials    | Convex, through the deployment key                        |

**A restore is not complete until the secrets are back.** A restored
deployment that is missing `PAYMENT_SANDBOX_SECRET` will accept a forged
callback. That is the kind of thing a drill catches and a checklist does not.

---

## 5. What a restore drill proves

The drill runs every month, and it is worth the hour it takes:

1. Take the most recent weekly export.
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
5. Write down what was found.

A drill that only restores the database and does not check the boundary is
half a drill. The boundary is the thing most likely to break in a restore,
and it is the thing that costs the most if it does.

---

## 6. Responsibilities

| Who           | What they own                                                                 |
| ------------- | ----------------------------------------------------------------------------- |
| Operations    | The schedule running, the alerts, the weekly and monthly copies, the drill.   |
| Engineering   | A restore that is needed at short notice, and the code being deployed safely. |
| Platform team | The access to the exports and to the scratch deployment.                      |

**The weekly copy is a person's job.** It is in the list because a policy
nobody owns is a policy nobody does.

---

## 7. What this policy does not cover, yet

These are honest gaps, not oversights. Each one needs a decision before the
platform carries anything a person would be upset to lose.

| Gap                             | Why it matters                                                                | What it needs                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| The secrets are not backed up   | A lost secret stops the platform working, and some of them cannot be reissued | A secrets manager, and a rehearsal of getting a key back                           |
| The object store copy is manual | The weekly and monthly copies depend on somebody remembering                  | An automated copy with its own retention rules                                     |
| The restore drill is manual     | It happens only if somebody schedules it                                      | A calendar entry with a name against it                                            |
| The drill is not yet automated  | Every drill costs an hour of an engineer's time                               | A script that restores and checks, with a person reading the result                |
| One region                      | Everything is in one place                                                    | A second copy in a second region, once the platform has customers who would notice |

---

## 8. How to check the policy is being kept

Anybody can run this:

```bash
# The last export.
ls -lt ./backups

# What is in it.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/verify-backup.ts ./backups/<the-file>

# The drill.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/backup.ts --deployment prod --out ./backups
```

And the questions to ask the person who owns it:

- When did the last export run, and did it verify?
- When was the last restore drill, and what did it find?
- When was the last copy taken off-site?
- Could you get `PAYMENT_SANDBOX_SECRET` back within an hour, right now?

The last question is the one that matters. Everything else is recoverable
from a file.
