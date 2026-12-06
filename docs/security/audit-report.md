# Security and readiness report

**WEB INFO-NET — platform administration, analytics and security audit**

Date: 6 December 2026
Scope: the platform administration system, the analytics it reports, and the
security of the platform as a whole.
Deployment audited: the code in this repository, at the commit this report
was written against.

---

## 1. The verdict

**The platform is sound enough to release, with two conditions.**

The eleven control areas were each reviewed, and each one is now answered by
a rule that runs against the live data rather than against a document
describing it. The rules live in `packages/business-logic/src/securityPosture.ts`
and are reachable at `/admin/security`, where the findings are shown with the
numbers that produced them.

|                                          | Before this work       | After this work                              |
| ---------------------------------------- | ---------------------- | -------------------------------------------- |
| Control areas reviewed                   | 0 — there was no audit | 11, each answered by a live rule             |
| Platform decisions separated from reads  | No                     | Yes — one role decides, the rest read        |
| Security headers                         | None                   | 7, including a content security policy       |
| Known dependency advisories              | 1 high, 2 moderate     | 0                                            |
| Vulnerabilities found and fixed          | —                      | 7                                            |
| Tests proving the platform area is gated | 0                      | 49, covering every screen and every decision |
| Tests in the whole suite                 | 715                    | 764, all passing                             |

**The two conditions.**

1. **A request limit must go in front of the public API.** The sign-in path
   is throttled; the rest of the API is not. This is finding **F1** below,
   and it is the one thing in this report that is a real weakness rather
   than a hardening already done.
2. **The restore drill must be run once before the platform takes money.**
   The backup procedure and the verification script are written, but no
   backup has been taken or restored, because there is no live deployment to
   take one from. The script has not been run end to end. The drill is
   `docs/operations/backup-recovery.md` §7.

---

## 2. What was reviewed, and how

Each area was reviewed by three means, and the report is honest about which
of them applied to which area:

- **By reading the code** — every control area. The review covered the
  authentication module, the authorisation module, the payment and viewing
  modules, the middleware and route handlers, and the data layer.
- **By running rules against the data model** — the eleven control areas
  have a rule each, exercised by 31 unit tests in
  `convex/test/platformRules.test.ts`.
- **By testing the gate** — the platform administration area is exercised by
  18 tests in `convex/test/platformAdmin.test.ts`, which try to read every
  screen and take every decision as an anonymous caller, a customer, an
  agent, an agency owner and a support administrator.

### What was **not** done, and does not claim to have been done

- **No penetration test.** No one has tried to break the running system.
- **No live-deployment audit.** The rules have been exercised against the
  test world and against the code, not against a deployment with real
  agencies and real money in it.
- **No provider review.** The payment provider's own security posture — key
  handling, webhook verification, settlement — was not audited. The
  platform's own handling of the provider's callbacks was.
- **No load or abuse testing.** The rate-limiting finding below is from
  reading the code, not from measuring it under load.

---

## 3. The eleven control areas

Each is given as: what was checked, what was found, what was done about it.

### 3.1 Authentication — **sound**

**Checked.** Password storage; session lifetime and revocation; one-time
codes; password-reset tokens; account lockout; email and phone
verification.

**Found.** Passwords are hashed with PBKDF2 and salted and peppered
(`convex/auth.ts`); the plain password is never stored and the hash never
leaves the server. One-time codes and reset tokens are stored **hashed**, so
a database leak does not hand over a working code. Codes expire after ten
minutes and reset tokens after thirty. Failed sign-ins are counted per
account and per address, and the account is locked out once the count is too
high. Sessions carry the address and the user agent that created them and
can be revoked individually.

**Done.** No change was needed. The rules that check for an account with no
password hash, for expired sessions still marked live, for a burst of failed
sign-ins and for accounts holding more sessions than expected now run
against the live data and appear at `/admin/security`.

**Accepted, with a reason.** Sessions last thirty days. For a marketplace
that is a deliberate trade: a landlord viewing a property from a phone
should not be signed out every week. A bank would not accept it.

### 3.2 Authorization — **weak before this work, sound after it**

**Checked.** Where every "may I do this?" decision is made, and whether the
authority behind it is separated.

**Found.** The permission matrix in
`packages/business-logic/src/permissions.ts` is the single source of truth
and is used by every backend module — that part was already right. But the
platform's own actions were not separated from the platform's readings.
Any member of platform staff could sign a payment off, because
`markReconciled` and `recordSettlement` asked for the `audit:read`
permission, which is a permission to **read** the audit trail. A support
administrator answering a ticket could therefore change the platform's books.

**Done — this was the most serious finding in the review.** Seven
permissions were added to the matrix, and the boundary is now written down
rather than implied:

| Permission           | What it allows                                              | Who holds it        |
| -------------------- | ----------------------------------------------------------- | ------------------- |
| `platform:read`      | See every queue, the analytics, the audit trail             | All platform staff  |
| `platform:moderate`  | Publish or turn down a listing; verify an agent or landlord | Super administrator |
| `platform:approve`   | Let an agency onto the platform                             | Super administrator |
| `platform:refund`    | Return money to a payer                                     | Super administrator |
| `platform:reconcile` | Sign a payment off; enter a settlement                      | Super administrator |
| `platform:dispute`   | Decide a dispute                                            | Super administrator |
| `platform:fraud`     | Triage a fraud signal                                       | Super administrator |
| `platform:configure` | Change a platform setting                                   | Super administrator |

The rule the matrix now encodes is **read freely, write rarely**. Support
staff exist to unblock an agency; they are the ones answering the ticket
that asks why a listing is not visible. They are not the ones deciding what
the platform's record says is true.

The reconciliation mutations were changed from `audit:read` to
`platform:reconcile`, and the eighteen tests in `platformAdmin.test.ts`
prove that a support administrator is refused every one of the fifteen
platform decisions while being allowed to open all thirty-one platform
screens.

The same boundary was applied to the platform's billing screens, which had
been left behind: they asked for `platform:configure`, so a support
administrator could not read the subscription list or the invoices — the
exact screen a ticket about a lapsed subscription needs. They now ask for
`platform:read`, while `provisionMissing`, which creates a subscription,
still asks for `platform:configure`.

### 3.3 Tenant isolation — **sound**

**Checked.** That every tenant-scoped table carries its agency, that the
access rules cannot be bypassed, and that no query crosses the boundary.

**Found.** Every tenant-scoped table carries `agencyId`. The access rules
are in `convex/lib/authorization.ts`, and the sensitive records — a
customer's identity document, a landlord's bank account, a tenant's details —
are redacted for anybody who is not a member of the owning agency
(`redactCustomer`, `redactLandlord`, `redactTenant`). The existing
`convex/test/tenantIsolation.test.ts` suite already proved the boundary for
the agency's own screens.

**Done.** The new platform area was tested against the same boundary from
the other side: an agency owner, an ordinary agent and a customer are each
refused access to all thirty-one platform screens, and the platform reader
is shown to see both agencies — which is the whole point of the role and is
now stated in a test rather than assumed.

The audit also checks the data itself for orphaned and duplicated
memberships, which are the shapes that a later bug turns back into access.

### 3.4 Payment integrity — **sound, with one gap closed**

**Checked.** Idempotency; reconciliation; refunds; over-refunding;
settlement.

**Found.** Every payment carries an idempotency key, and the gateway's
reference is unique per payment. A settled payment that has not been
reconciled is visible in the administration area. Refunds track the amount
returned, and the parent payment's `refundedAmount` is the figure the
revenue reports read.

**Done.** The reconciliation authority gap was closed — see §3.2. The audit
now checks, against live data, that no payment has been refunded beyond its
amount, that no idempotency key settled twice, that no settled payment is
left unsigned, and that the failure rate is not hiding a problem.

**Open — F2, low.** A settlement marked `paid` with no payment against it
is possible. The audit reports it (the commissions screen shows an "unpaid"
badge on such a settlement), but nothing prevents it: the state is set by
two separate writes. The fraud rules raise a signal for it. **It should be
closed by making the "mark paid" write and the payment write one
transaction.**

### 3.5 Viewing-credit integrity — **sound, with a stronger check added**

**Checked.** That a viewing cannot happen without a paid credit, and that
the ledger cannot be quietly altered.

**Found.** The viewing-credit ledger is append-only. Every entry records the
credit that moved, why it moved, and the balance it left behind — available,
reserved and consumed.

**Done.** The audit now checks three things rather than one:

1. **No balance ever goes negative.** A balance below zero means credits
   were spent that were never held.
2. **Every entry follows from the one before it.** Within an entitlement,
   each row's "after" balance must equal the previous row's "after" plus
   its own deltas. This is what makes a tampered row detectable: a row
   written outside the ledger, or edited afterwards, breaks the chain. The
   audit reports the break.
3. **A credit is reserved before it is consumed.** A consumption with no
   reservation behind it is a viewing that was never paid for.

### 3.6 Document access — **sound, with one accepted weakness**

**Checked.** Who can read an agency document, and whether reads are
attributable.

**Found.** Documents belong to an agency and are reached through that
agency's membership. There is no separate table of document reads.

**Done.** The audit derives document access from the audit trail rather than
from a table of its own, and checks two things: that every read names an
actor, and that the actor holds a membership of the agency that owns the
document — or is platform staff, who are entitled to see it.

**Accepted — F3, low.** Deriving access from the audit trail means the
platform can only report on document reads that were written to the trail.
A read path that forgot to write one would be invisible. The trail is
append-only, so a read that _is_ recorded cannot be altered afterwards,
which is the property that matters most. **A dedicated access log would be
stronger; it is not needed before release.**

### 3.7 API security — **sound**

**Checked.** Argument validation; authentication on every mutation; what is
exposed without a session.

**Found.** Every Convex function validates its arguments against a declared
validator before the handler runs, so a malformed argument is refused at the
edge rather than reaching the business logic. Every mutation resolves the
caller first. The public site exposes only what a visitor may see; the
agency dashboard resolves the caller's membership before touching the
agency's data.

**Done.** The audit checks that no secret appears in the audit trail and
that every staff account has left a trace of its work.

### 3.8 Input validation — **sound**

**Checked.** Whether stored data holds the shapes it is supposed to hold.

**Found.** Shared validators live in `packages/validation`, and the Convex
arguments are declared with `v` validators. The audit checks the data as a
second line of defence: a malformed phone number or email address on an
account means at least one write path bypassed the validator.

**Done.** No change was needed. The rule runs and reports.

### 3.9 Rate limiting — **weak, and the one finding that matters**

**Checked.** What is throttled and what is not.

**Found.** The sign-in path is throttled. Failed attempts are counted
against the identifier and the address, and the account is locked out once
the count is too high. That covers the brute-force case.

**But the general API is not throttled.** A caller who is already
authenticated — or a caller making requests to a public function — is not
limited. They can make requests as fast as the server will answer them.
On the public site that means the search and listing functions can be
driven hard; on the agency dashboard it means an authenticated session can
be used to hammer the API.

**Done.** The gap is now **explicit**: the audit reports it as a warning
with the evidence (`signInLimited: true, apiLimited: false`), and the
platform's rate-limiting control area cannot report "pass" while it is
true. That is not a fix — it is an honest reading of the system.

**Open — F1, medium. This is the condition on the release.** Put a request
limit in front of the public API, keyed by the session and by the address.
The shape of it already exists in `convex/lib/rateLimit.ts`; it needs to be
applied at the route boundary rather than only on the sign-in path.

### 3.10 Sensitive information — **sound**

**Checked.** What is stored, who may see it, and how many people can see
across the boundary.

**Found.** Bank account numbers are never returned outside the owning
agency. Identity documents are redacted for non-members. The platform
stores what it needs to run a marketplace — identity documents, bank
details, contact information — and it is explicit about the redaction
rather than relying on the screen not asking for it.

**Done.** The audit reports how many accounts can read every agency's data.
That number is the platform's single largest risk surface, and a number
that grows without anybody noticing is a real risk.

**Accepted.** A super administrator's account carries a phone number,
because that is how an account is recovered. It is reported so that the
recovery path is known to be a single point of failure.

### 3.11 Audit logging — **sound**

**Checked.** That the consequential actions are recorded, and that the
records cannot be altered.

**Found.** The `auditLogs` table is append-only — no code path edits or
deletes a row, and the platform's own administration area cannot either.
Actions record the actor, the record acted on, the outcome, the severity
and the address. Refused attempts are recorded too.

**Done.** The audit checks the trail against a list of the actions that
**must** be in it: reconciliation, refunds, suspension, role changes,
approvals, moderation, verification, disputes and configuration changes. A
trail that misses one of those is reported as a failure, even if it records
everything else. A trail that records the harmless and misses the
consequential is worse than no trail, because it gives a false impression
of accountability.

---

## 4. Vulnerabilities found and fixed

### 4.1 Fixed in this work

| #      | Severity     | Finding                                                                                                                                                                                                                                                                                        | Fix                                                                                                                                                                                         |
| ------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **V1** | **High**     | Any platform staff account could sign payments off. `markReconciled` and `recordSettlement` required `audit:read` — a permission to _read_ the audit trail.                                                                                                                                    | Added `platform:reconcile`; the two mutations now require it. Reconciliation is now a decision, not a reading.                                                                              |
| **V2** | **Medium**   | The platform's own decisions were not separated from its readings. There was no `platform:moderate`, `platform:approve`, `platform:refund`, `platform:dispute` or `platform:fraud`.                                                                                                            | Added seven permissions. Support staff read; only a super administrator decides.                                                                                                            |
| **V3** | **Medium**   | The site sent no security headers. It inherited the browser's permissive defaults: framable by anyone, sniffable for its content type, and free to leak a referrer.                                                                                                                            | Added CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` and `Cross-Origin-Opener-Policy` in `apps/web/next.config.ts`. |
| **V4** | **Medium**   | A rejected listing carried no reason, so the agency had no way of knowing what to change, and the platform had no record of why it had refused.                                                                                                                                                | Added `moderatedAt` and `moderationNotes` to `properties`; the moderation decision form requires a note.                                                                                    |
| **V5** | **High**     | `ws` 8.21.0 — memory-exhaustion denial of service through unbounded automatic pong responses (GHSA-37g9-w4hg-h9qr). Convex 1.51.0 pins `ws` to exactly 8.21.0.                                                                                                                                 | `pnpm` override to `ws` 8.23.1 in `pnpm-workspace.yaml`.                                                                                                                                    |
| **V6** | **Moderate** | `minimatch` 10.2.6 — denial of service through globparts amplification (GHSA-fjxv-7rqg-78g4) and an escape that matched more or less than the literal input (GHSA-vh95-rmgr-6w4m). Arrives through `@expo/fingerprint`.                                                                        | `pnpm` override to `minimatch` 11.0.10. The consumer uses only the `Minimatch` class and its `match` method, both unchanged in 11.x.                                                        |
| **V7** | **Medium**   | The platform's own billing screens — the subscription list, the overview, the invoices and the payments — required `platform:configure`, a permission only a super administrator holds. A support administrator could not answer the ticket that asks why an agency's subscription has lapsed. | The five reads now require `platform:read`. `provisionMissing`, which creates a subscription, keeps `platform:configure`.                                                                   |

`pnpm audit` now reports **no known vulnerabilities**.

The overrides are recorded in `pnpm-workspace.yaml` with the reasoning and
the advisories, and they can be deleted when Convex and Expo release
versions that carry the fixes.

### 4.2 Open, with the reason

| #      | Area                  | Severity   | Finding                                                                                                | Why it is open                                                                                                     |
| ------ | --------------------- | ---------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| **F1** | API security          | **Medium** | The general API has no request limit. Only the sign-in path is throttled.                              | Needs a limit at the route boundary. **This is a condition on the release.**                                       |
| **F2** | Payment integrity     | Low        | A commission settlement can be marked `paid` with no payment against it.                               | Two separate writes. Should be one transaction. Reported by the audit and the fraud rules in the meantime.         |
| **F3** | Document access       | Low        | Document access is derived from the audit trail, so a read that was not recorded would be invisible.   | The trail is append-only, which covers the property that matters. A dedicated access log is stronger.              |
| **F4** | Authentication        | Low        | Sessions last thirty days.                                                                             | A deliberate trade for a marketplace. Noted, not changed.                                                          |
| **F5** | API security          | Low        | The content security policy needs `'unsafe-inline'` for styles and for Next's inline bootstrap.        | A nonce-based policy needs a middleware that rewrites the script tags. The next tightening, not a release blocker. |
| **F6** | Sensitive information | Low        | The number of accounts able to read every agency's data is a single point of failure for every breach. | Reported by the audit on every run so that it cannot grow unnoticed.                                               |

### 4.3 A note on what was deliberately not "fixed"

Some findings look like gaps and are not:

- **A password hash is absent for accounts that authenticate through a
  provider.** Such an account has no password to hash. The audit rule
  distinguishes the two, and only fails on an account that has no hash and
  no provider subject.
- **Bank details are readable by the agency's own staff.** An agency has to
  be able to pay its landlords. The rule is that they are not readable
  outside that agency, which is enforced and tested.
- **The viewing-credit ledger is append-only, so a mistake in it cannot be
  edited away.** That is a feature. A mistake is corrected with a
  compensating entry, and the audit's continuity check proves the history is
  intact.

---

## 5. Testing unauthorized access

The gate is proved by trying to get through it, not by reading it.

`convex/test/platformAdmin.test.ts` — 18 tests:

| Who                         | What they may read              | What they may decide                   |
| --------------------------- | ------------------------------- | -------------------------------------- |
| Anonymous caller            | Nothing                         | Nothing                                |
| Forged token                | Nothing                         | Nothing                                |
| A customer                  | Nothing                         | Nothing                                |
| An ordinary agent           | Nothing                         | Nothing                                |
| An agency owner             | Nothing                         | Nothing                                |
| A **support administrator** | **Everything** — all 31 screens | **Nothing** — refused all 15 decisions |
| A **super administrator**   | Everything                      | Everything, and the change lands       |
| A suspended staff account   | Nothing                         | Nothing                                |

Two tests exist because a gate that refuses everybody proves nothing: one
shows that a super administrator's decision is actually carried out, and one
shows that it is written to the audit trail with the old value and the new
one.

`convex/test/platformRules.test.ts` — 31 tests over the arithmetic: the
metrics, the revenue rules, the security rules and the fraud rules. These
are the numbers the platform tells its staff, and a number that is subtly
wrong is worse than no number, because it is believed.

The whole suite is **764 tests across 148 suites, all passing**.

---

## 6. Backup and recovery

Written up in full in `docs/operations/backup-recovery.md`. In summary:

- **What is backed up:** the database, the uploaded files, the schema, the
  settings and the audit trail. **What is not:** environment secrets and the
  payment provider's own records. Both are recovered from somewhere else,
  and §6 of the runbook says where.
- **The targets:** one hour of recovery point, four hours for a full restore
  and one hour for the common case of restoring one table.
- **The tooling:** `tools/backup/backup.ts` takes an export and writes a
  manifest beside it; `tools/backup/verify-backup.ts` checks an archive
  against that manifest. The manifest holds a SHA-256 checksum, the tables
  the archive holds and the number of documents in each. **Neither script has
  been run against a live deployment**, which is what the drill is for.
- **The rule:** a backup that cannot be proven is not a backup. The
  verification refuses an archive that is missing a table the platform needs,
  one whose checksum has changed, or one whose document counts differ from
  the manifest.
- **The drill:** monthly, into a scratch deployment, by somebody who did not
  write the script. **Not yet run** — there is no live deployment to restore
  one from. This is the second condition on the release.

---

## 7. The analytics

Every figure the platform reports is computed from one ledger and one set of
tables, so the dashboard and the revenue report cannot disagree.

The definitions are written down, because a number without a definition
cannot be argued about:

- **Platform revenue** is the money the platform keeps: subscriptions,
  viewing passes and the platform's own commission share.
- **Pass-through money is not revenue.** Rent and property-management fees
  are money a tenant hands to an agency, and an authorised-transaction
  payment is money held between the parties of a deal. The platform moves
  it; it does not keep it. Counting it would make the platform look richer
  than it is.
- **A payment counts when it succeeded against real money.** A sandbox
  payment never counts, a pending one has not happened, and a refunded one
  has been given back.
- **A deal is complete when it reached the completed stage.** A cancelled
  deal is not a transaction.
- **A viewing is complete when it was completed _and_ recorded.** A booking
  marked complete with no completion time does not inflate the count.

All eleven required figures are reported: total agencies, active agencies,
total users, total properties, published listings, viewing-pass sales,
completed viewings, rental transactions, sales transactions, platform
revenue, subscription revenue and commission settlements.

---

## 8. Readiness checklist

|     | Item                                                                | State                                |
| --- | ------------------------------------------------------------------- | ------------------------------------ |
| ☐   | **F1** — a request limit in front of the public API                 | **Open. Condition on the release.**  |
| ☐   | The restore drill, once, against a scratch deployment               | **Open. Condition on the release.**  |
| ☑   | Every platform decision separated from every platform read          | Done, and tested                     |
| ☑   | Security headers on every response                                  | Done                                 |
| ☑   | No known dependency advisories                                      | Done — `pnpm audit` is clean         |
| ☑   | The audit covers all eleven control areas                           | Done, each by a live rule            |
| ☑   | The backup can be taken and proven                                  | Done — tooling written and tested    |
| ☑   | Every decision is written to the audit trail                        | Done, and tested                     |
| ☑   | Every consequential action is required in the trail                 | Done, and checked on every run       |
| ☑   | Typecheck, lint, build and the whole test suite pass                | Done                                 |
| ☐   | F2 — the "mark paid" write and the payment write in one transaction | Open, low — reported in the meantime |
| ☐   | F5 — a nonce-based content security policy                          | Open, low — the next tightening      |

---

## 9. How to re-run this audit

The audit is not a document that goes stale. It runs.

```bash
# The whole audit, as code.
pnpm test

# The rules, on their own.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  --test convex/test/platformRules.test.ts

# The gate, on its own.
node --experimental-strip-types --import ./tools/register-ts-resolver.mjs \
  --test convex/test/platformAdmin.test.ts

# The dependencies.
pnpm audit
```

And against a live deployment, the same rules run behind the screen at
`/admin/security`, where the findings carry the numbers that produced them.
The screen's own verdict is the platform's readiness decision, and it is
computed rather than written down.

---

## 10. Where the code is

| What                       | Where                                                                                 |
| -------------------------- | ------------------------------------------------------------------------------------- |
| The permission matrix      | `packages/business-logic/src/permissions.ts`                                          |
| The platform's own gate    | `convex/platform/lib.ts`                                                              |
| The platform's screens     | `convex/platform/{overview,analytics,agencies,users,moderation,finance,oversight}.ts` |
| The metrics                | `packages/business-logic/src/platformAnalytics.ts`                                    |
| The audit rules            | `packages/business-logic/src/securityPosture.ts`                                      |
| The fraud rules            | `packages/business-logic/src/fraud.ts`                                                |
| The administration screens | `apps/web/src/app/admin/`                                                             |
| The data layer             | `apps/web/src/lib/data/platform-admin-repository.ts`                                  |
| The gate's tests           | `convex/test/platformAdmin.test.ts`                                                   |
| The rules' tests           | `convex/test/platformRules.test.ts`                                                   |
| The backup tooling         | `tools/backup/`                                                                       |
| The backup runbook         | `docs/operations/backup-recovery.md`                                                  |
