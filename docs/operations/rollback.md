# The rollback plan

How to undo a release of WEB INFO-NET, how long each undo takes, and how to
know that it is the right thing to do.

---

## 1. The rule

**A rollback is a decision, not a reaction.** The first thing to do when
something looks broken is to work out which of the three things is broken —
the backend, the website or the application — because the undo is different
for each, and rolling back the wrong one costs more time than the outage.

The rule that follows from that:

> Roll back the thing that changed, and only that thing.

---

## 2. How long each undo takes

| What            | How it is undone                          | How long it takes     | Data loss                    |
| --------------- | ----------------------------------------- | --------------------- | ---------------------------- |
| The website     | Promote the previous deployment on Vercel | **Under a minute**    | None                         |
| The backend     | Deploy the previous commit to Convex      | **About two minutes** | None, if nothing was written |
| The application | Halt the phased rollout on the store      | **Minutes to hours**  | None                         |
| The data        | Restore from a backup                     | **About four hours**  | Up to one hour of writes     |

The website is the fast one, and that is worth knowing: the most visible
failures — a page that will not render, a layout that is broken — are
reversible in under a minute.

---

## 3. When to roll back

Roll back when the release introduced something that was not there before,
and the cause is not yet understood. Investigating a live production incident
while the code that caused it is still running is how an incident becomes an
outage.

| Symptom                                      | What to do                                                                                                                                                                   |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The site will not load at all                | **Roll back the website now.**                                                                                                                                               |
| The site loads but the data is wrong         | Roll back the backend if the data changed; otherwise look at the data.                                                                                                       |
| Errors are spiking with a new stack trace    | **Roll back the website** if it is the code; roll back the backend if the trace is in the functions.                                                                         |
| One agency sees another's data               | **Stop. This is a security incident.** Roll back if the release caused it, and follow `docs/security/incident-response.md`.                                                  |
| Payments are being taken and not credited    | **Stop. This is a financial incident.** Switch the payment gateway to `live` mode — which refuses the gateways with no credentials — and follow the incident response guide. |
| The application is crashing for some devices | Halt the rollout. Do not roll back the website — the website and the application are separate.                                                                               |
| Something is slow but works                  | Do not roll back. Measure first. A rollback is not a performance fix.                                                                                                        |

### The payment switch

The one switch that must be reachable in under a minute, when a payment is
going wrong:

```bash
npx convex env set PAYMENT_GATEWAY_MODE live --prod
```

In `live` mode a gateway with no credentials is refused outright, so the
platform takes no money it cannot settle. The change is effective on the next
request. The reverse — back to `auto` — is the same command with `auto`.

---

## 4. The procedures

### 4.1 The website

Vercel keeps every deployment. To go back to the previous one:

```bash
# The deployments, newest first.
vercel ls

# The one before the current release.
vercel rollback <deployment-url> --target production
```

Or, in the dashboard: **Deployments → the deployment before the release →
⋯ → Promote to Production**. That takes effect immediately and is a new
deployment, so it can itself be promoted again — the history is never
destroyed.

**The environment variables do not change.** A rollback restores the code, not
the configuration. If the release changed `NEXT_PUBLIC_CONVEX_URL`, the
rollback must also set it back, and a code-only rollback will keep pointing
at the wrong backend.

**Check it rolled back:**

```bash
curl https://webinfo-net.ug/api/health
```

The `release` field must be the previous commit.

### 4.2 The backend

The functions are deployed from Git, so the rollback is a deployment of the
previous commit:

```bash
git checkout <the previous good commit>
npx convex deploy
```

**This is the one to be careful with.** The deploy pushes the functions, the
indexes _and_ the schema. If the release changed the schema, the old code may
not work against the new schema — and Convex does not roll the schema back on
its own.

The rule for a backend rollback:

> Only roll the backend back if the release did not change the schema.

If it did change the schema, the deployment is the problem, and the answer is
a forward fix or a restore, not a rollback.

**Before rolling the backend back, take a snapshot:**

```bash
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/backup.ts --deployment prod --out ./backups
```

A rollback of the code does not undo the data the new code wrote. The
snapshot is what makes that undoable.

### 4.2a The scheduled sweep

The sweep runs once a day and writes to the database. If a release made a sweep
misbehave, the sweep can be stopped without rolling anything back — and it
should be stopped first, because a sweep that runs against a broken function
keeps making the damage worse.

**Stop it by moving the secret.** The sweep route forwards `SWEEP_SECRET` to
the backend, and the backend refuses a sweep that cannot produce it:

```bash
npx convex env set SWEEP_SECRET "" --prod
```

The route then answers `503`, the sweep does nothing, and nothing is written.
Set it back with the same command and the original value when the fix is in.

**Rolling the backend back does not stop it.** The secret lives on the
deployment, not in the code, so it survives a rollback. If the fix is the code,
roll back and then restore the secret.

**Re-running a sweep is safe.** Every sweep is idempotent: a reminder that has
already fired is not fired twice, a subscription that is already invoiced is
not invoiced again, a lease that is already expired is not expired again, and
a pass that has already been settled is not settled twice. A failed sweep is
therefore a matter of running it again, not of undoing it.

### 4.3 The application

The application is the slow one, and the reason is that the store controls
the pace.

| Store       | How to stop a bad release                                            | How long      |
| ----------- | -------------------------------------------------------------------- | ------------- |
| Google Play | Halt the staged rollout in the Play Console                          | Hours to days |
| App Store   | The release can be removed from review; a live release can be phased | Days          |

**Do not rush a store rollback.** A review rejection and a phased release
that pauses at 10% are both reversible, and both are faster than the
alternative. The application is rarely the cause of a web outage — check the
website and the backend first.

**A note on the release itself.** `eas build` increments the version
automatically. A build of the previous code has a _higher_ version number
than the bad one, so the store accepts it. A build with the same version
number does not reach the store at all.

### 4.4 The data

Only when the data itself is wrong. The procedure is in
[the backup policy](backup-policy.md) and the mechanics are in
[the backup and recovery guide](../operations/backup-recovery.md).

**The order of operations matters:** take the code away first, then restore
the data. Restoring first and then leaving the new code running means the
new code writes the bad data again.

```bash
# 1. Take the code away.
git checkout <the previous good commit>
npx convex deploy
npx convex env set PAYMENT_GATEWAY_MODE live --prod   # if money was involved

# 2. Then restore the data.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  tools/backup/backup.ts --deployment prod --out ./backups   # a fresh snapshot first
```

**A restore is not a rollback.** A restore brings the data back to a point in
time, and everything written since that point is gone. It is the right tool
for a corrupt write, a bad migration or a mistake by a person — and the wrong
tool for a bug, which a rollback fixes for free.

---

## 5. The first hour

| When     | What to do                                                                         |
| -------- | ---------------------------------------------------------------------------------- |
| First 5  | Write down what is broken, when it started, and which of the three parts it is in. |
| First 10 | Roll back the part that changed. The website is under a minute.                    |
| First 20 | Say what is happening — on the status page, and to the people who asked.           |
| First 60 | Work out why. On a paper, not in a chat channel that is scrolling.                 |
| After    | The incident report, the test that was missing, and the change to the checklist.   |

**Say what is happening.** A short message — "the search is down, we are
working on it, the last update was at 14:20" — is worth more than silence,
and much more than a guess.

---

## 6. The communications

| Audience                     | What they need                                 | Where                           |
| ---------------------------- | ---------------------------------------------- | ------------------------------- |
| People using the site        | What is broken and what they should do instead | The status page                 |
| People with a viewing booked | Whether to go to the property or to wait       | A direct message, then the site |
| The team                     | What is being rolled back and why              | The incident channel            |
| Nobody else                  | —                                              | —                               |

**A rolled-back release is worth a release note.** The people who read it are
the customers whose payment failed for twenty minutes, and the ones whose
agency dashboard was wrong for twenty minutes. They should be told, plainly,
what happened and what was done.

---

## 7. After the dust settles

Within a week:

- [ ] The incident report is written: what happened, when, why, and what
      made it worse.
- [ ] The test that would have caught it exists, and it fails without the
      fix.
- [ ] The checklist is changed, so the thing that was missed is a box
      somebody has to tick.
- [ ] If it was a security or financial incident, the incident response
      guide was followed and the right people were told — not later, and not
      only the team.
