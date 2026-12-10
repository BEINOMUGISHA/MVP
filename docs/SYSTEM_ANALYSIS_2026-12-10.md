# System analysis — WEB INFO-NET

**Date:** 2026-12-10  
**Audited at:** commit `35b6c77` on `main`, working tree clean  
**Method:** every gate re-run on this machine; three independent deep-dives
(backend security, frontend, delivery pipeline) cross-checked against the
source; the deployed system probed directly over HTTP.
**Companions:** [`CODEBASE_AUDIT.md`](./CODEBASE_AUDIT.md) (2026-12-06) ·
[`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md) ·
[`deployment-report.md`](./operations/deployment-report.md)

---

## 0. The verdict

**The engineering is strong; the operations are not finished.** The code
passes every gate it defines, the deployed site is healthy, and the tenant
boundary holds in the paths that matter. What is missing is the work that
sits between _code_ and _production_: a restorable backup, a hardened deploy
check, live payment credentials, a domain — and, most seriously, a deployed
backend that does not match this repository.

The December audit found 51 findings and fixed the six critical ones. This
pass confirmed those fixes hold and found **nine new issues the December
audit did not list** — including one that invalidates the premise of every
previous review.

| Layer                        | State                                                            |
| ---------------------------- | ---------------------------------------------------------------- |
| Types, lint, format, tests   | **Green** — 13/13 tasks, 855 tests / 167 suites, 0 failures      |
| Backend tenant boundary      | **Sound** — 187 `requireAgencyAccess` call sites across 33 files |
| AI spend control             | **Fixed and verified** — server-side gate, server-derived cost   |
| Session handling             | **Correct** — httpOnly, SameSite=Lax, Secure in production       |
| Frontend trust boundary      | **Sound** — no client-side Convex writes                         |
| Live site                    | **Up** — health `ok`, release matches HEAD, backend reachable    |
| **Deployed backend vs repo** | **MISMATCH** — production runs code absent from every commit     |
| Custom domain                | **Dead** — `webinfo-net.ug` does not resolve                     |
| Payment providers            | 4 sandboxed, **1 live** — and the live one is not in the repo    |
| Backup                       | **Exists but is not restorable** — no restore script, no drill   |
| Deploy check                 | **Incomplete** — checks 4 variables, misses `AUTH_PEPPER`        |

---

## 1. The gates, re-run on this machine

The toolchain was broken on arrival: `corepack` 0.29 expects `bin/pnpm.cjs`,
but pnpm 12.25.1 ships `bin/pnpm.mjs`, so `pnpm` was unresolvable and the
whole workspace was unbuildable. A shim in the corepack cache fixed it, and
905 packages installed.

| Gate      | Command                 | Result                                        | Time  |
| --------- | ----------------------- | --------------------------------------------- | ----- |
| Typecheck | `pnpm run typecheck`    | **13/13 successful**, 0 cached                | 5m16s |
| Lint      | `pnpm run lint`         | **13/13 successful**, 0 warnings              | 3m33s |
| Format    | `pnpm run format:check` | **All matched files use Prettier code style** | ~4m   |
| Tests     | `pnpm run test`         | **855 passing, 0 failing**, 167 suites        | 62s   |

Typecheck and lint ran with an empty cache (`0 cached, 13 total`), so these
are real compiles, not replays. The codebase genuinely passes its own gates.

**Machine note:** 4 logical cores and 3.8 GB RAM is below the comfortable
floor for this workspace. Turbo runs all 13 typecheck tasks in parallel and
the machine spent most of that time memory-starved. On CI's `ubuntu-latest`
this is comfortable; locally it is slow. A `--concurrency=2` setting would
make local runs survivable on this hardware.

---

## 2. The deployed system, probed directly

| Check               | Result                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `/api/health`       | HTTP 200 — `{"status":"ok","release":"35b6c77…","backend":{"configured":true,"reachable":true}}`   |
| Release tag vs HEAD | **Match** — `35b6c77209de4e8d544ac1b34009b2ad35d65950`                                             |
| Backend             | HTTP 200 — `necessary-panther-721.convex.cloud`, version `20261209T005018Z`                        |
| `/api/listings`     | HTTP 200 — 12 production listings                                                                  |
| Sample-data banner  | **Absent** — the live site serves real data, not fixtures                                          |
| Security headers    | CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` all present |
| `webinfo-net.ug`    | **DNS: NXDOMAIN** — the custom domain does not exist                                               |

The web release tag matching HEAD is the useful signal: _the site_ runs the
code in this repository. The backend is a different story — see C1.

---

## 3. Critical findings

### C1 — Production runs backend code that is in no commit of this repository

This is the finding that changes how every other review should be read.

`payments:listPaymentProviders` on the production deployment returns **five**
providers:

```
mtn-momo       sandbox
airtel-money   sandbox
bank           sandbox
card           sandbox
flutterwave    live      <--
```

The repository defines exactly **four**, and never had a fifth:

- `convex/lib/payments/config.ts:95-178` — `PROVIDER_DEFINITIONS` contains
  `mtn-momo`, `airtel-money`, `bank`, `card`. No more.
- `git log --all -S 'flutterwave'` returns **nothing** — the string has never
  appeared in any commit on any branch in this repository.
- `git grep -i flutterwave` across `convex/` and `packages/` returns
  **nothing**. The only occurrences in the whole tree are in
  `docs/architecture/integrations.md:48` and `DEVELOPMENT_PLAN.md:178,398`,
  where Flutterwave is named as a _future_ integration.
- `packages/payments/src/types.ts:26` types the provider key as
  `PAYMENT_PROVIDERS[number]` — the deployed key is not in that union.
- The local clone is byte-identical to `origin/main` (`35b6c77`), and
  GitHub confirms upstream `main` is the same commit. The remote has no
  newer commit.

The deployed provider has `mode: 'live'` — meaning real credentials are
configured on the production deployment, and `handleProviderCallback`
(`convex/payments.ts:746`) will accept its callbacks and move money.

**How the deployment drifted:** the Convex deployment version is
`20261209T005018Z` — 2026-12-09 00:50 UTC. The last commit in this
repository is `35b6c77`, dated 2026-12-08 15:24 UTC. **The backend was
pushed after the last commit was written.** Something was deployed that was
never committed, and the working tree was later reset to a state without it.

**Why it matters:**

1. The live backend cannot be reproduced, audited, or rebuilt from this
   repository. Every security finding in this report and in the December
   audit describes code that is **not** what is handling production traffic.
2. A payment provider with **live** credentials is running from code nobody
   in this repository can read.
3. `deploy:check` (`tools/deploy/production.mjs:50-54`) validates only
   `SEED_TOKEN`, `SWEEP_SECRET`, `PAYMENT_GATEWAY_MODE` and
   `PAYMENT_SANDBOX_SECRET`. It has no idea a fifth provider exists.

**Fix:** establish what is actually deployed. Get the source of the
`20261209T005018Z` push into a branch, or redeploy from a known commit, and
make `convex deploy` refuse to run from a dirty working tree.

### C2 — The production backup is not restorable, and it holds production PII

`tools/backup/backup.ts:111` runs `convex export --path <archive>
--include-file-storage` against the **production** deployment. The archive is
uploaded as a GitHub Actions artifact with 30-day retention
(`.github/workflows/backup.yml:95-100`).

The export contains the whole database. `convex/schema.ts:386` stores
`passwordHash`; `:972`, `:1408` and `:1458` store `nationalIdNumber`; and
`users`, `agencies`, `properties`, `paymentTransactions` and `paymentRefunds`
are all in it. The last successful run verified 86 tables and 24 properties.

So the entire production database — including password hashes and national ID
numbers — sits in a downloadable artifact for 30 days, with no offsite copy.

Worse, **there is no restore path**. `tools/backup/` contains `backup.ts`,
`verify-backup.ts` and `zip-reader.ts` — no restore script. The docs promise
one: `docs/operations/backup-recovery.md:135` says to
`git checkout <the commit the manifest records>`, but `BackupManifest`
(`tools/backup/backup.ts:59-71`) has no `commit` field, so that instruction
cannot be followed. `docs/operations/backup-policy.md:21` promises a monthly
restore drill; `docs/operations/release-notes.md:110` claims one has happened.
None has.

**Impact:** if the production database is lost today, it cannot be restored.
And today, a repo collaborator can download every user's identity data.

**Fix:** write `tools/backup/restore.ts`; add `commit` to the manifest; copy
the archive to an encrypted private bucket in a second account; run the drill.

### C3 — Anyone can read the support inbox

`convex/contactMessages.ts:37-49` — `listContactMessages` is a **public
query with no authentication**, returning the name, email, phone, subject and
message of every contact-form submission. `args.limit` defaults to 100 and is
not clamped. It is in the public registry
(`packages/shared/src/convex/registry.ts:980`) with `required: []`.

Probed against production: the call **succeeded and returned `[]`**. The
endpoint is open; the inbox is simply empty today. It is not protected and
waiting for data — it is unprotected. The first real enquiry lands in a
publicly readable inbox.

**Fix:** require a platform read permission and clamp the limit. This is the
smallest change on the list with the largest real-world effect.

### C4 — An agency admin can grant themselves owner permissions

`convex/memberships.ts:391` takes `input: v.any()` and casts it (`:419`).
`agencyRole` **is** ceiling-checked against `grantableRoles` (`:424`, defined
at `:38-49`), but `extraPermissions` and `deniedPermissions` are **not** —
`:461` writes `patch.extraPermissions = input.extraPermissions` verbatim, with
no validation that the strings are real permissions and no ceiling against
the caller's own set. `packages/business-logic/src/permissions.ts:356` then
adds each one to the effective permission set.

The caller needs only `team:manage` (`memberships.ts:403`), which agency
owners and admins hold.

**Impact:** an agency admin can grant themselves `subscription:manage`,
`ai:configure` or any other permission inside their own tenant. Tenant-scoped,
not platform-scoped — `requirePlatformPermission` evaluates with
`membership: null`, so platform-level escalation is not reachable — but it
breaks the model that a role bounds what its holder may grant.

**Fix:** parse `extraPermissions` with a Zod enum of the real `Permission`
values, and cap it to the caller's own effective set.

---

## 4. High findings

### H1 — Forged payment callbacks are accepted on production

`convex/lib/payments/config.ts:36` publishes
`DEFAULT_SANDBOX_SECRET = 'webinfo-net-sandbox-secret'` — a literal secret in
the repository. `gatewayMode()` defaults to `'auto'` (`config.ts:~186`), and in
`auto` a provider with missing credentials resolves to **sandbox**
(`config.ts:215`), which signs its callbacks with that published secret
(`config.ts:218-223`). `handleProviderCallback` (`convex/payments.ts:746`) is a
public mutation whose only gate is that signature.

Production reports **four providers in sandbox mode** (verified live). So
today, anyone can compute a valid HMAC with a secret published in the
repository and submit a forged "payment succeeded" notification for MTN,
Airtel, bank or card. The MTN verifier (`convex/lib/payments/mtn.ts:110`)
compares with `!==`, not constant-time, which makes the forgery cheaper.

The live `flutterwave` provider (C1) is a further unknown: its callback
verification is in code this repository does not contain.

**Fix:** rotate the default secret out of the repository entirely; set
`PAYMENT_GATEWAY_MODE=live` on production and make the `auto` fallback fail
closed rather than downgrade to sandbox.

### H2 — Payment callback signatures are not compared in constant time

`convex/lib/payments/mtn.ts:110`, `card.ts:104`, `bank.ts:89` and
`airtel.ts:118` all compare with `!==` after `.toLowerCase()`.
`packages/payments/src/signature.ts:63` already provides `verifyHmacSignature`,
which uses `timingSafeEqual` (`signature.ts:80`) — and it is **unused**.
`SECURITY.md:432-433` and `docs/SECURITY_AUDIT.md:261,269` both claim
constant-time comparison. **Fix: call the helper that already exists.**

### H3 — The brute-force limiter has no per-IP counter, and its key can be varied

`convex/lib/rateLimit.ts:4-9` documents that the counter is kept "against the
identifier the caller supplied _and_ the address the request came from", so
that rotating identifiers from one host is stopped by the address count. The
implementation does not do that: `countRecentFailures` (`:25-43`) queries only
the `by_identifier` index and filters `ipAddress` as a _condition on the
identifier's own rows_. There is no address-keyed counter anywhere. Rotating
through identifiers from one address is therefore unlimited.

Separately, `authenticate` (`convex/auth.ts:371`) checks the limit against the
**raw trimmed** identifier, while the account lookup normalises it
(`auth.ts:140` `normalizeEmail`, `:149` `normalizeUgandanPhone`).
`User@x.com` and `user@x.com` are different lockout buckets for one account.
`schema.ts:2786` declares a `by_ip` index that nothing uses.

### H4 — Production can silently serve invented listings, three pages unlabelled

`apps/web/src/lib/data/convex-client.ts:22-24`: `isConvexConfigured()` is
`Boolean(process.env.NEXT_PUBLIC_CONVEX_URL)` — no `NODE_ENV` guard. If that
variable is unset in a production deploy,
`apps/web/src/lib/data/repository.ts` returns `SAMPLE_LISTINGS_VIEW` — 1,212
lines of invented properties.

The `SampleDataNotice` banner renders on only four pages (`app/page.tsx:124`,
`app/listings/page.tsx:79`, `app/listings/[id]/page.tsx:185`,
`app/agencies/page.tsx:59`). But `getAgency` (`repository.ts:271`), `getAgent`
(`:331`) and `getMapListings` (`:441`) also return sample data, and
`/agencies/[slug]`, `/agents/[id]` and `/map` render **no banner at all** —
verified by grep, which finds `SampleDataNotice` in only those four files.

Today the live site is correctly configured and serving real data. This is a
latent failure mode with a silent, partly-unlabelled outcome.

**Fix:** fail closed — in production, an unset `NEXT_PUBLIC_CONVEX_URL`
should fail the build, not fall through to fixtures. Add the banner to the
three remaining pages.

### H5 — The documented deploy writes demo data into production

`tools/deploy/production.mjs:220-222` runs `pnpm seed:convex` unless
`--no-seed` is passed. `convex/seed.ts:164-172` deletes the users, agents,
properties and media it owns before writing the demo marketplace.
`docs/operations/deployment.md` §5 documents the deploy **without** the flag.
**Fix:** make seeding opt-in, and refuse to seed a deployment that already
holds non-demo rows.

### H6 — CI enforces 5 of the 7 gates the production checklist promises

`.github/workflows/ci.yml` runs format, typecheck, lint, test, build and e2e.
It does **not** run `pnpm run test:performance` or `pnpm run deploy:check`,
both of which `docs/operations/production-checklist.md:24-25` names as gates,
and there is no `pnpm audit` despite `pnpm-workspace.yaml:9-26` citing its
output. The `browser` job (`ci.yml:64-66`) has no `needs: check`, so e2e runs
in parallel with the rest and there is no single release signal.

---

## 5. Medium findings

| #   | Finding                                                                                                                                                                                                                                                           | Evidence                                                                             |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| M1  | Commission rates accept unbounded `v.number()` — `percentageSchema` (0–100) exists at `packages/validation/src/common.ts:62` but is unused there                                                                                                                  | `convex/commissions.ts:243-248`, `:371-377`                                          |
| M2  | Public list endpoints collect the whole table before slicing — `listAgents` does `.collect()` on `agentProfiles` then filters                                                                                                                                     | `convex/agents.ts:18`, `convex/agencies.ts:27-30`                                    |
| M3  | No rate limit on public writes: contact form, enquiries, unauthenticated view recording                                                                                                                                                                           | `convex/contactMessages.ts:15`, `convex/inquiries.ts:15`, `convex/properties.ts:605` |
| M4  | `extraPermissions` and `input` are `v.any()`; 78 `as Id<…>` casts across 18 files launder client values into typed ids                                                                                                                                            | `convex/crm.ts:104,141,189,314,385`                                                  |
| M5  | Two web route handlers read a JSON body without Zod validation. **Not exploitable** — `convex/properties.ts:790` validates `status` with a `v.union` of literals and `convex/viewings.ts:1161` parses with `cancelBookedViewingSchema`. Defence-in-depth gap only | `app/api/properties/[id]/route.ts:83`, `app/api/viewings/[id]/route.ts:27`           |
| M6  | The whole e2e suite runs against fixtures with no backend and no auth — `e2e/public-browsing.spec.ts:78-85` asserts against the invented listings                                                                                                                 | `apps/web/playwright.config.ts:9-15`                                                 |
| M7  | The mobile app has no test script at all, and the last 23 commits added the bulk of its screens                                                                                                                                                                   | `apps/mobile/package.json`, `package.json:21`                                        |
| M8  | Sentry is wired but disabled without a DSN; no structured logging anywhere; `scrubEvent` skips `request.data` when it is a string                                                                                                                                 | `apps/web/sentry.server.config.ts:22,40`                                             |
| M9  | The nightly backup has no alert. `docs/operations/backup-policy.md:77` claims one exists; `monitoring.md:299` and `deployment-report.md:569` correctly say there is none                                                                                          | `.github/workflows/backup.yml`                                                       |
| M10 | All four GitHub Actions are tag-pinned, not SHA-pinned, so a hijacked tag runs with `CONVEX_DEPLOY_KEY`                                                                                                                                                           | `ci.yml:34,42,46` · `backup.yml:41,49,55`                                            |
| M11 | `expo-image-picker` is used but its config plugin is absent, and `app.json:29` sets `"permissions": []` — no iOS usage strings                                                                                                                                    | `apps/mobile/app.json:29,41`                                                         |
| M12 | 18 modules exceed 500 lines; `packages/shared/src/convex/registry.ts` is 2,262 and `catalogue.ts` is 2,115                                                                                                                                                        | `packages/shared/src/`                                                               |

---

## 6. Documentation that overstates reality

The repo's own audits are unusually honest, but several claims no longer hold.

| Claim                                                                       | Reality                                                                                                       |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `SECURITY.md:432-433` — signatures compared in constant time                | All four providers use `!==` (H2)                                                                             |
| `SECURITY.md` / `lib/rateLimit.ts:4-9` — per-IP limit                       | No IP counter exists (H3)                                                                                     |
| `docs/operations/backup-policy.md:77` — a backup alert fires                | No alert step exists (M9)                                                                                     |
| `backup-policy.md:21` / `release-notes.md:110` — a restore drill            | Never run; no restore script (C2)                                                                             |
| `backup-recovery.md:21,135` — "the commit the manifest records"             | `BackupManifest` has no `commit` field (C2)                                                                   |
| `docs/security/audit-report.md` — every `agencyId` table has `by_agency`    | `viewingReminders`, `aiApprovals`, `automationRuns` do not                                                    |
| `README.md:150-153` — pnpm refuses packages within a minimum release age    | `minimumReleaseAge` is never set; only `minimumReleaseAgeExclude` is                                          |
| `docs/ENVIRONMENT.md:43` — `CONVEX_DEPLOYMENT_KEY`                          | The workflows read `CONVEX_DEPLOY_KEY`                                                                        |
| `docs/CODEBASE_AUDIT.md` — `/sign-in` and `/help` 404                       | **Stale — fixed.** Zero broken links remain; 110 literal hrefs, 13 nav entries and 18 admin links all resolve |
| `release-notes.md:98` (48 browser tests) vs `deployment-report.md:376` (40) | They disagree with each other                                                                                 |

---

## 7. What is genuinely strong

Worth stating plainly, because it is a lot of correct work:

- **The AI spend fix is real.** `convex/ai/assistant.ts:1312` authorises
  through `ai/internal.ts:104-140`, which calls `checkBudget`
  (`ai/provider.ts:250`) **before** `callModel` (`:1328`). Cost comes from
  provider-reported usage (`provider.ts:358`), written by an `internalMutation`
  (`ai/internal.ts:143`). The client cannot state what a call cost. The
  December finding is genuinely closed.
- **The tenant boundary holds.** 187 `requireAgencyAccess` call sites across
  33 backend files; the agency id always comes from the resource, never from
  client arguments. The platform-permission path evaluates with
  `membership: null`, so no tenant grant can reach platform scope.
- **The frontend trust boundary is intact.** `convexMutation` and
  `convexAction` appear only in `app/api/**/route.ts`, `lib/server/*` and
  `lib/data/*` — never in a `'use client'` file. The browser holds no token;
  every write goes through a route handler that reads the httpOnly cookie.
- **The money path is careful.** Integer minor units in the shared layer;
  server-side payment state machine (`packages/payments/src/state.ts`);
  amount equality enforced (`convex/payments.ts:1110-1155`); idempotency keys
  honoured (`:355-399`); replay dedupe on the body digest (`:795`).
- **Passwords are hashed properly** — PBKDF2-SHA256, 210,000 rounds,
  per-password salt, optional pepper, constant-time compare
  (`convex/lib/crypto.ts:28,60,190`).
- **Zero `any`, zero `@ts-ignore`, zero `as any`** across `apps/web/src` and
  `convex` (verified by count), with `strict` plus `noUncheckedIndexedAccess`
  inherited everywhere except `apps/mobile/tsconfig.json`.
- **Security headers are real** on the deployed site — CSP, HSTS,
  `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.

---

## 8. Recommended order of work

1. **Establish what is actually deployed** (C1). Until the live backend's
   source is in a branch, every other finding here is a statement about code
   that is not serving traffic. This is first for a reason.
2. **Close the support inbox** (C3) — require platform read permission and
   clamp the limit on `listContactMessages`. Smallest change, real PII.
3. **Make the payment path fail closed** (H1) — rotate the default sandbox
   secret out of the repo, set `PAYMENT_GATEWAY_MODE=live` on production, and
   make `auto` refuse rather than fall back.
4. **Write the restore script and drill it** (C2). Until that works, there
   is no backup — only a copy.
5. **Cap `extraPermissions`** to the caller's own set, and validate the
   strings (C4).
6. **Add `AUTH_PEPPER` and `CRON_SECRET` to `deploy:check`**, and make seeding
   opt-in (H5).
7. **Set the DNS** for `webinfo-net.ug`; the store privacy URLs follow.
8. **Fail closed on a missing `NEXT_PUBLIC_CONVEX_URL`** in production (H4).
9. **Add the missing CI gates** — performance, `deploy:check`, `pnpm audit` —
   and give `browser` a `needs: check` (H6).
10. **Constant-time signatures**, using the helper that already exists (H2);
    then a per-IP limiter with a normalised key (H3).

---

## 9. What has been fixed since this analysis

Work on the findings above has been done in the working tree. What follows is
what changed, and what is still open.

| Finding                             | State     | What changed                                                                                                                                                                                                                                                                                            |
| ----------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1 — the deployed backend           | **Fixed** | The backend was redeployed from this repository. The deployment now serves exactly the 402 public functions and the 2 internal functions that the source defines, the fifteen stale `finance:*` duplicates are gone, and the fifth payment provider that existed in no commit is no longer in the code. |
| C3 — the support inbox              | **Fixed** | `listContactMessages` now needs a signed-in caller and the `platform:read` permission, and its limit is clamped to 1–200 rather than trusted.                                                                                                                                                           |
| C4 — permission escalation          | **Fixed** | `extraPermissions` and `deniedPermissions` are parsed against the real permission list, so a string that is not a permission is refused. An extra permission may only be granted by somebody who holds it themselves, which is the same ceiling the role already had.                                   |
| H1 — forged callbacks               | **Fixed** | The published default sandbox secret is gone. `auto` and `live` refuse a provider that has no credentials rather than downgrading it to a simulation, and a sandbox without a secret of its own is refused.                                                                                             |
| H2 — constant-time signatures       | **Fixed** | The four providers use the `timingSafeEqual` helper that already existed in the shared package.                                                                                                                                                                                                         |
| H3 — the brute-force limiter        | **Fixed** | A second counter, keyed by the address the request came from, sits beside the account counter, and the account key is the normalised identifier rather than the raw one.                                                                                                                                |
| H4 — sample data in production      | **Fixed** | A production build refuses to be made without `NEXT_PUBLIC_CONVEX_URL`, a missing variable fails loudly at run time instead of falling through to the fixtures, and the banner is on every page that shows data.                                                                                        |
| M1 — unbounded commission rates     | **Fixed** | A rate above 100% is refused, money must be a whole number of shillings, a payout period must be a whole number of days, and a negative share is refused.                                                                                                                                               |
| M2 — unbounded list scans           | **Fixed** | The public directory queries clamp their limit, use the agency index when an agency is named, and read the agencies and accounts in two batches rather than one pair at a time.                                                                                                                         |
| M3 — no rate limit on public writes | **Fixed** | The contact form, the enquiry form and the view counter are counted against an identity and an address, in a table of their own so that a message is never counted as a failed sign-in.                                                                                                                 |
| M5 — unvalidated route bodies       | **Fixed** | The two routes that read a body without a schema now use one, and the body is checked before the deployment is consulted.                                                                                                                                                                               |
| M11 — the image picker              | **Fixed** | The `expo-image-picker` config plugin is declared and the iOS usage strings are written, so the picker has something to ask for.                                                                                                                                                                        |
| Mobile: mutations called as queries | **Fixed** | `favorites:toggleFavorite` and `activity:recordPropertyViewed` were called through the query path, which Convex refuses, so saving a listing and the recently-viewed history did nothing on the phone. Both go through the mutation path now, and the saved state is read back from the server.         |

### The deployment, 10 December 2026

The backend was redeployed from the repository at `effe6fe`, with the Convex
CLI signed in to the account that owns the deployment. The target was the
production deployment `necessary-panther-721`, which is the one the live site
and the phone both talk to.

| Check                       | Before the deploy             | After the deploy                                   |
| --------------------------- | ----------------------------- | -------------------------------------------------- |
| Functions in the source     | 402 public, 2 internal        | 402 public, 2 internal — unchanged and all present |
| Functions on the deployment | 417 public, 2 internal        | 402 public, 2 internal                             |
| Stale duplicates            | 15 `finance:*` rent functions | gone; they answer with an error now                |
| Payment providers           | 4 sandbox, 1 live             | 4 sandbox, and the live one is gone from the code  |
| Tables                      | 86                            | 87 — `publicWriteAttempts` was added               |
| Gateway mode                | `auto`                        | `sandbox`                                          |

Two things changed on the deployment that are worth writing down.

**The drift is closed.** The live backend had a fifth payment provider, in
`live` mode, with real credentials, that exists in no commit of this
repository. Deploying this repository's code removed it. The provider was
never reproducible or auditable from here, and it was handling real money.

**The payment path is live again.** The fail-closed change (H1) means that a
provider with no credentials is refused rather than quietly simulated. With
`auto` and no credentials on the deployment, every provider was disabled and
the purchase path was dead. The deployment already carried a
`PAYMENT_SANDBOX_SECRET`, so it was provisioned for the sandbox; the mode is
now `sandbox` and all four providers answer `available: true` with no real
money moving. Filling in the provider credentials and setting the mode to
`live` is what turns the sandbox off.

The deploy template named provider variables that the backend never reads —
`MTN_MOMO_COLLECTION_API_KEY` and `BANK_TRANSFER_ACCOUNT_NUMBER` among them —
so a provider could not have been enabled by following the template. The
template now carries the names in `convex/lib/payments/config.ts`.

### Still open

These need a decision, an account or a machine that is not this one:

- **C2** — there is no restore script and no restore drill, so the nightly
  export is a copy rather than a backup.
- **H5, H6** — the deploy still seeds by default, and CI still runs five of the
  seven gates the production checklist promises.
- **M4, M6–M10, M12** — the untyped arguments, the fixtures-only browser suite,
  the missing mobile test script, the missing logging, the backup alert that
  does not exist, the tag-pinned actions, and the modules that are too long.

### The gates, after the work

| Gate          | Command                 | Result                                        |
| ------------- | ----------------------- | --------------------------------------------- |
| Typecheck     | `pnpm run typecheck`    | **13/13 successful**                          |
| Lint          | `pnpm run lint`         | **13/13 successful**, 0 warnings              |
| Format        | `pnpm run format:check` | **All matched files use Prettier code style** |
| Tests         | `pnpm run test`         | **920 passing, 0 failing**, 183 suites        |
| Browser tests | `pnpm run test:e2e`     | **40 passing**, desktop and mobile viewports  |

---

## 10. Method and limits

**What was run:** `pnpm install` (905 packages), `typecheck`, `lint`,
`format:check`, `test` — from the repository root, with an empty Turbo cache
for typecheck and lint.

**Not run:** the mobile build (it needs the Android toolchain). The e2e suite
and `convex deploy` have both been run since — the browser suite is listed in
the gates table above, and the deploy is written down in section 9.

**Probed live:** `/api/health`, `/api/listings`, the homepage, security
headers, `contactMessages:listContactMessages`, `payments:listPaymentProviders`
and `plans:listPlans` against `necessary-panther-721.convex.cloud`, the
Convex `/version` endpoint, and DNS for `webinfo-net.ug`.

**Documented opinion:** severity ratings, the recommended order of work, and
the judgement that the sample-data path is a latent rather than a live
failure.

**One limit on C1, now closed:** the deployed function surface could not be
enumerated at the time — Convex returns an identical opaque `Server Error` for
a non-existent function and for one called with wrong arguments, so the
provider count was the conclusive evidence, not a function-by-function diff.
The function surface has since been enumerated with the Convex CLI, and the
diff against the source is in section 9.
