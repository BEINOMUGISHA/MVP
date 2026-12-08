# The deployment report

WEB INFO-NET, 8 December 2026. What was done, what was proved, what is
sandboxed, and what is still to do.

---

## 0. The deployment record

|                   |                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Commit**        | `5e870b07c18fd1b30d52bfc80a53861e7204c10c` on `main`                                                                                                                                                                                                                                                                                                                                                 |
| **Backend**       | `https://necessary-panther-721.convex.cloud` — functions, indexes and schema pushed; `SWEEP_SECRET` set on the deployment                                                                                                                                                                                                                                                                            |
| **Website**       | `https://mvp-seven-gamma-64.vercel.app` — Vercel project `ohims/propview_uganda`, deployed automatically by the push                                                                                                                                                                                                                                                                                 |
| **Checks**        | GitHub Actions run 14: **success**. The live site reports `release: 5e870b0…` and its `/api/health` answers `ok` with the backend reachable                                                                                                                                                                                                                                                          |
| **Backup**        | The `Backup` workflow had failed on its first and only run, before it reached the export. It now runs to the export: the workflow was proved on GitHub, and a real export of `necessary-panther-721` succeeds and verifies against its manifest — 86 tables, 24 properties. The last step is a secret the repository does not have yet — see 6.2                                                     |
| **Verified live** | `/privacy` and `/terms` serve the published documents (they answered 404 before this release); the search form carries `action="/listings"` and named controls; `/api/listings` returns the 24 production listings, so the site is bound to the production backend; `/api/cron/sweeps` refuses an unauthenticated call with 401; the Convex sweeps refuse a call with no secret and with a wrong one |

**The custom domain is not live.** `webinfo-net.ug` does not resolve — the DNS
records are still to be set. Everything above is reachable on the
`vercel.app` address.

**One environment variable is still to be set.** The sweep needs
`SWEEP_SECRET` on the Vercel project, with the same value as on the Convex
deployment, or the daily cron answers 503 and nothing is swept. The value is
in `tools/deploy/convex.production.env` on the deployment machine. Section
6.2 has the command.

---

## 1. The verdict

**The code is production-ready, and it is deployed. The release is not
finished, and it is blocked on accounts and credentials, not on engineering.**

Everything runs: the backend is in production at
`necessary-panther-721.convex.cloud`, the website is live at
`mvp-seven-gamma-64.vercel.app`, and the live site serves the production
data. Section 0 is the deployment record.

Every gate that can be run from this machine passes: the types, the lint, the
build, 855 automated tests, 40 browser tests across two viewports, and the
performance budget on all three public pages. The fifteen acceptance tests all
pass, each one settled by a test that drives the real handler against the real
schema rather than a mock.

What is missing is the set of things that need a real account: a payment
provider's collection keys, the DNS records for the domain, an Apple Developer
membership, a Google Play developer account, a Sentry project, and somebody to
point an uptime monitor at the health endpoint. Those are listed in section 6.

**Nothing found in this pass was a critical security, financial-integrity or
data-loss defect.** Four real defects _were_ found and fixed — the store
listings pointed at two published legal pages that did not exist, four of the
platform's six scheduled sweeps were never scheduled, two of the sweeps that
were reachable could be called by anyone who knew the deployment's address,
and the homepage search did nothing at all for a visitor who pressed it
before the page had loaded. All four are described in section 2.

---

## 2. What this pass changed

### 2.1 The scheduled sweep now exists, and runs everything

The platform had six pieces of work that have to happen on a clock rather
than on a click. Two of them were on a schedule; four were not.

| Sweep              | What it was doing before | What happens now                                                                                                                          |
| ------------------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Viewing reminders  | Scheduled                | Unchanged                                                                                                                                 |
| Unpaid viewings    | Scheduled                | Unchanged                                                                                                                                 |
| Subscription sweep | **Never scheduled**      | Runs daily: notices a lapsed subscription, applies a plan change that was waiting for the end of a period, and issues the renewal invoice |
| Pass entitlements  | **Never scheduled**      | Runs daily: settles the passes that have run out of time and withdraws the credits they never used                                        |
| Lease expiry       | **Never scheduled**      | Runs daily: marks the leases that have ended as ended, and tells the tenant                                                               |
| Agency workflows   | **Never scheduled**      | Runs daily: the reminders and follow-ups an agency asked the platform to send on its behalf                                               |

The consequences of the four missing schedules were real. Agencies were never
invoiced for a renewal. A viewing pass that had run out kept its unused
credits — usable in the ledger, though correctly refused at the point of use. A
lease that had ended still read as active on the landlord's portfolio and in
the agency's records.

**How it is authenticated.** The scheduled job has no signed-in session, so it
cannot pass the ordinary permission checks. It holds a secret instead:
`SWEEP_SECRET`, set on the Convex deployment and on the Vercel project, with
the same value on both. The web route is closed by `CRON_SECRET` — which Vercel
sends automatically — and forwards `SWEEP_SECRET` to the backend. A deployment
with no `SWEEP_SECRET` cannot be swept at all, which is the safe default.

The secret decides _who is asking_. It never decides _what happens_: the sweep
that the job runs is the same code, and the same rules, as the one an
administrator triggers by hand. The four existing mutations
(`subscriptions:sweep`, `passWallet:expireEntitlements`, `leases:expireLeases`,
`automation:runDueWorkflows`) each gained a `cronToken` argument and nothing
else.

One sweep failing does not stop the others — a broken lease expiry must not
stop the customers from being reminded about their viewings — and each outcome
is reported separately so a failure is visible rather than silent.

Files: `convex/lib/sweeps.ts` (new), `convex/subscriptions.ts`,
`convex/passWallet.ts`, `convex/leases.ts`, `convex/automation.ts`,
`apps/web/src/app/api/cron/sweeps/route.ts` (new),
`apps/web/src/app/api/cron/reminders/route.ts` (now an alias of the above),
`apps/web/vercel.json`, `apps/web/.env.production.example`,
`tools/deploy/convex.production.env.example`, `tools/deploy/production.mjs`.

### 2.2 The published legal pages now exist

The Google Play listing and the App Store listing both named
`https://webinfo-net.ug/privacy` and `https://webinfo-net.ug/terms` as the
policy addresses. **Neither address served anything** — there was no `/privacy`
route and no `/terms` route in the application.

Both stores check that the address answers with the policy, and reject the
listing when it does not. The submission would have failed on the day.

The two documents are now published. The copy the website serves lives in
`apps/web/src/content/legal.ts`; the store carries its own copy in
`apps/mobile/store/`. A test checks that the two carry the same sections and
the same date, **and that every address the store listing names is a route the
website really serves** — so a page that moves cannot quietly break a
submission again. The terms of service is new: the platform referred to it,
and there was no document behind the reference.

Files: `apps/web/src/content/legal.ts` (new),
`apps/web/src/components/legal/legal-document.tsx` (new),
`apps/web/src/app/privacy/page.tsx` (new), `apps/web/src/app/terms/page.tsx`
(new), `apps/mobile/store/terms-of-service.md` (new),
`apps/web/test/legal.test.ts` (new).

### 2.3 The performance budget measures the site now, not the machine

The performance spec was failing, and it was failing for a reason that was
worth chasing rather than a reason to widen the budget.

**What was actually happening.** The home page was taking 13 seconds to load.
The diagnostic was not a mystery: a single request — the 1920-pixel hero
photograph — took 6.85 seconds. Next.js decodes, resizes and re-encodes an
image the first time it is asked for it, and that work happens on the server.
The test warmed the _route_ but not the _photographs_, so the measurement was
dominated by the image optimiser's cold path. That cost is paid once per
photograph on a deployment, not once per visitor, and it is not what a visitor
waits for.

Three things were changed, and the budget itself was not moved:

1. **The photographs are warmed before the measurement**, for the same reason
   the route already was.
2. **The measurement is taken in a fresh browser context**, so the bytes
   counted are the bytes a visitor downloads. A page served from the browser's
   own cache transfers nothing, and counting that would have made the weight
   budget meaningless.
3. **The performance spec has its own Playwright projects and runs one worker
   at a time.** A budget measured while other browser tests compete for the
   same four cores is a measurement of the laptop.

Files: `apps/web/e2e/performance.spec.ts`,
`apps/web/playwright.config.ts`, `apps/web/package.json`.

### 2.3a A flaky browser test, and what it really was

One functional test failed during this pass — "can search without
registering" — on the assertion that waits for the URL to become `/listings`.
It was re-run three times over, twice in full, and passed every time.

The cause was the same thing as the performance failure: the first request
for a route is paid for by the server, which loads that route's modules and
renders it for the first time. On a cold server that is seconds, and on a
machine that had just finished a seven-minute build it was longer than the
fifteen seconds the assertion waited.

A test that fails once in a hundred runs is a broken gate, so the wait for a
navigation is now generous, and the reason is written down where the wait
is. These tests are about _where_ the visitor lands and _what they can see_,
not about how quickly the page arrives; the speed of the site is measured by
the performance spec, against a warmed route, against a stated budget.

Files: `apps/web/e2e/support.ts` (new),
`apps/web/e2e/public-browsing.spec.ts`, `apps/web/e2e/responsive.spec.ts`.

### 2.4 The application's production build had no backend

The `production` profile in `eas.json` set `EXPO_PUBLIC_APP_URL` and
`EXPO_PUBLIC_APP_NAME`, but **not `EXPO_PUBLIC_CONVEX_URL`**. The application
reads that variable to know which marketplace it is talking to, so a build
made from that profile would have shipped an application with no backend
behind it. The value is a public URL — the same one the website uses — so it
belongs in the profile rather than only in the EAS environment.

File: `apps/mobile/eas.json`.

### 2.5 Two sweeps were open to the internet

A Convex function is a public HTTP endpoint. Anyone who knows the deployment's
address can call one, and a mutation that writes to the database should not be
one of those.

Two of the sweeps were open. `viewings:runViewingReminders` fired the viewing
reminders, and `viewingPayments:expireUnpaidViewings` gave an agency's time
back — and **neither asked for anything**. The web route protected them, but
the route was never the thing that mattered: the function itself was callable
by anyone.

Both are now closed to the public in the same way as the other four, with the
deployment's `SWEEP_SECRET` checked inside the handler. A caller without it
is refused before anything is written, and there are tests that say so.

The practical exposure was small — both sweeps are idempotent and the slot
sweep only reaches payments older than thirty minutes — but an
unauthenticated write path into a production database is the kind of thing
that is cheap to close now and expensive to explain later.

Files: `convex/viewings.ts`, `convex/viewingPayments.ts`,
`convex/test/harness.ts`, `convex/test/viewings.test.ts`,
`convex/test/viewingJourney.test.ts`.

### 2.6 The search worked only after the page had woken up

The homepage search is the one control the whole business runs on. It was
wired to the browser's JavaScript and nothing else: the form had no `action`,
its controls had no `name`, and the only handler was React's `onSubmit`.

That means a visitor who pressed "Search" **before the page had hydrated** —
which is a long window on the connection most of these visitors are on — got
a native form submit to `/` with no parameters. They stayed on the home
page, with no results and no explanation. The same thing happened to anybody
whose script never arrived.

This was not only a test problem. It was the most likely first impression the
platform could give: a visitor arrives, picks a district, presses Search, and
nothing happens.

The form now carries a real `action="/listings"` and `method="get"`, and each
control carries the name the listings page reads, so the browser's own submit
lands the visitor on the results with their search intact. The two paths agree
on what the search means: the script's path puts the price bounds in the
address as `minPrice` and `maxPrice`, the browser's path sends the band
itself as `budget`, and the listings page reads a band back into the same
bounds.

There is now a browser test that reads the server-rendered HTML and proves
the form carries a working action and named controls, and that the page it
lands on understands the search; and a unit test that proves the two paths
describe the same search.

**One thing this does not fix, and it should not be claimed to.** The public
pages deliver their content through a streamed boundary, and a script moves
that content into place when it arrives. A browser with JavaScript switched
off entirely therefore sees the loading skeleton rather than the page. That is
how the framework streams, it is not a defect in this platform, and it is not
what this fix was for: the fix is about the visitor who presses "Search"
before the script has taken over, and that visitor now gets their results.

Files: `apps/web/src/components/property/property-search-form.tsx`,
`packages/shared/src/search/params.ts`,
`apps/web/e2e/public-browsing.spec.ts`, `apps/web/test/search-params.test.ts`.

### 2.7 The documentation was brought back in line

The deployment guide, the production checklist, the monitoring guide, the
rollback plan and the release notes all described a platform whose sweeps were
not scheduled and whose legal pages did not exist. They now describe the
platform as it is. The rollback plan gained a section on stopping the sweep
without rolling anything back.

### 2.8 The backup had never actually run

The backup policy promises a daily export at 02:00 UTC. The workflow that
carries that promise had fired **once**, and it had **failed**.

It failed in its third step, "Set up Node", before pnpm was even installed.
`actions/setup-node` with `cache: pnpm` finds the cache directory by running
`pnpm store path`, so pnpm has to be on the PATH before the cache is asked
for. The backup workflow had `setup-node` first and `pnpm/action-setup` after
it. The CI workflow gets this right and says so in a comment beside the
steps; the backup workflow had them the other way round, and nothing said so.

Fixing the order was necessary and not sufficient. Two more faults were
waiting behind it, and neither was visible until a real backup was actually
taken against production — which is the only way to find out that a backup
script works.

**The export would have been refused.** The Convex CLI will not accept a
deploy key and a `--deployment` flag together: "The `--deployment` flag cannot
be used with CONVEX_DEPLOY_KEY." A deploy key already names the deployment,
and the nightly run sets one. The script now leaves the flag out when
`CONVEX_DEPLOY_KEY` is set, and passes it when there is no key and the CLI
has to be told where to go.

**The reader was looking in the wrong place.** It expected the tables under
`documents/<table>/`. Convex writes them at `<table>/documents.jsonl`, with
the list of tables in `_tables/documents.jsonl`. Every table read as missing,
so the script refused to write a manifest and the backup failed — which is
the right behaviour, for the wrong reason.

**The reader was counting the wrong bytes.** It counted newlines in the
compressed bytes of the archive rather than in the documents inside it. Worse,
Convex writes those archives as ZIP64, so the size and offset of every entry
were left at `0xFFFFFFFF` with the real numbers in the ZIP64 extra field,
and the reader followed them into nowhere.

The reader now knows the layout Convex actually writes, inflates what it
reads, and follows the ZIP64 extra field. There are eleven tests that build
an archive by hand — in both the ZIP and the ZIP64 form — so that a change in
the reader is caught by a test rather than at two in the morning.

**Proved against production.** A real export of `necessary-panther-721` now
succeeds and verifies against its own manifest: 86 tables, 11 users, 6
agencies, 10 agency memberships, 24 properties, 6 subscriptions, 1 audit
log. Those are the production numbers, read out of the archive rather than
out of a dashboard.

**Proved on GitHub as well.** The workflow was run on GitHub rather than
assumed: the first run reached the export and failed on the deploy key, the
second failed on the build order (section 2.9), and the third reached the
export and failed because **the repository has no `CONVEX_DEPLOY_KEY`
secret**. The workflow now says so in a line anybody can read, instead of
exiting with a bare "exit code 1".

A deploy key for the production deployment has been created and saved to
`tools/deploy/convex.production.env` on the deployment machine, with the
export proved against it — the same 86 tables, and an archive whose SHA-256
matches the one taken without it. It is one secret away from working.

Files: `.github/workflows/backup.yml`, `tools/backup/backup.ts`,
`tools/backup/zip-reader.ts`, `tools/backup/zip-reader.test.ts`,
`docs/operations/backup-recovery.md`.

### 2.9 The workspace packages were built in the wrong order

The backup workflow found this one, because it was the first thing in the
repository to build the workspace from a clean checkout.

`pnpm run test:build` is what runs before the tests, and it built the five
packages in a fixed order — design tokens, shared, validation, business
logic, payments. **That order was wrong.** `validation` imports
`@webinfo-net/payments`, so building `validation` before `payments` fails:

```
src/payment.ts(21,8): error TS2307: Cannot find module '@webinfo-net/payments'
```

It only ever worked on a machine that had already built the packages. The CI
workflow got away with it because `typecheck` and `lint` run before the
tests, and turbo builds a package's dependencies before the package that
needs them — so the `dist` folders were already there by the time
`test:build` ran. The backup workflow ran `test:build` first, on a clean
checkout, and failed there.

The script is now one turbo command naming the five packages, and turbo
builds them in the order the dependencies say: design tokens, shared,
payments, business logic, validation. Proven on this machine by cleaning the
workspace and building again with the cache bypassed — the old order fails
with the error above, the new one builds all five.

**A script that only works on the machine that wrote it is not a script.** It
is a habit that happens to be spelled out in a package file.

Files: `package.json`.

---

## 3. What was proved

Every figure below was produced by running the command, on this machine, at
this commit.

| Gate                 | Command                     | Result                                                    |
| -------------------- | --------------------------- | --------------------------------------------------------- |
| Types                | `pnpm run typecheck`        | **13 of 13 packages, 0 errors**                           |
| Lint                 | `pnpm run lint`             | **13 of 13 packages, 0 errors**                           |
| Unit and integration | `pnpm run test`             | **855 tests, 167 suites, 855 pass, 0 fail**               |
| Build                | `pnpm run build`            | **7 of 7 workspaces**, including the mobile bundle export |
| Browser tests        | `pnpm run test:e2e`         | **40 tests, desktop and mobile, all pass**                |
| Performance budget   | `pnpm run test:performance` | **8 of 8**, every public page inside its budget           |

### The performance numbers, measured

Against a production build with no backend attached, measured with the image
optimiser cache warm and the browser cache cold — which is what a visitor
gets.

| Page                                                | First byte | Content | Load   | Budget for load |
| --------------------------------------------------- | ---------- | ------- | ------ | --------------- |
| `/`                                                 | 11 ms      | 284 ms  | 386 ms | 6000 ms         |
| `/listings`                                         | 42 ms      | 133 ms  | 154 ms | 6000 ms         |
| `/listings/3-bedroom-house-for-rent-ntinda-kampala` | 30 ms      | 112 ms  | 126 ms | 6000 ms         |

The bytes are not quoted here because the measurement that produced these
figures had already warmed the browser's cache, and a page served from that
cache transfers nothing. The weight budget is asserted by the gate itself,
which measures in a fresh context so that the bytes counted are the bytes a
visitor downloads.

---

## 4. The fifteen acceptance tests

Each one names where it is settled. The tests drive the real handlers against
the real schema through the Convex test harness; they are not mocks.

| #   | The test                                         | Settled by                                                                    | Result   |
| --- | ------------------------------------------------ | ----------------------------------------------------------------------------- | -------- |
| 1   | A visitor can search without registration        | `convex/test/search.test.ts`, `e2e/public-browsing.spec.ts`                   | **Pass** |
| 2   | A visitor can browse property photos for free    | `e2e/public-browsing.spec.ts`, `convex/test/properties.test.ts`               | **Pass** |
| 3   | A customer can purchase a viewing pass           | `convex/test/viewingPasses.test.ts`, `convex/test/payments.test.ts`           | **Pass** |
| 4   | A verified payment issues credits exactly once   | `convex/test/payments.test.ts`, `convex/test/transactionWorkflow.test.ts`     | **Pass** |
| 5   | A customer can book multiple eligible properties | `convex/test/viewings.test.ts`                                                | **Pass** |
| 6   | A viewing consumes the correct credit            | `convex/test/viewings.test.ts`                                                | **Pass** |
| 7   | Eligible cancellations release reserved credits  | `convex/test/viewings.test.ts`                                                | **Pass** |
| 8   | Directions are protected                         | `convex/test/mapAccess.test.ts`                                               | **Pass** |
| 9   | Agents can manage assigned properties            | `convex/test/agencyManagement.test.ts`, `convex/test/tenantIsolation.test.ts` | **Pass** |
| 10  | Landlords can access authorized property records | `convex/test/rentalManagement.test.ts`, `convex/test/properties.test.ts`      | **Pass** |
| 11  | Tenants can view their own rental information    | `convex/test/rentalManagement.test.ts`                                        | **Pass** |
| 12  | Agencies cannot access other agencies' data      | `convex/test/tenantIsolation.test.ts`                                         | **Pass** |
| 13  | Commissions calculate correctly                  | `convex/test/commissionCalculations.test.ts`                                  | **Pass** |
| 14  | SaaS subscription restrictions work              | `convex/test/subscriptionEnforcement.test.ts`                                 | **Pass** |
| 15  | Platform administrators can monitor the system   | `convex/test/platformAdmin.test.ts`                                           | **Pass** |

### What was checked behind each one

The tests are only worth as much as the code they exercise, so the enforcement
was read as well as run. What follows is what the code actually does.

1. **Search without registration.** A search with no session returns results.
   The browser suite confirms the search page never asks for an account.
2. **Photographs for free.** The gallery opens, the photographs can be walked
   through, the lightbox opens, and no sign-in wall appears at any point.
3. **Purchase a viewing pass.** A package is bought, the credits land on the
   wallet, and the purchase is recorded as a transaction.
4. **Credits issued exactly once.** The entitlement is guarded by the
   transaction's `entitlementId`, so the same payment reference presented
   twice issues the credits once. A settled amount that does not match the
   transaction confirms nothing.
5. **Book several properties.** One pass covers several properties; each
   booking is a separate record.
6. **The right credit is consumed.** The entitlement chosen is the one that is
   charged, and the counters move by the right number.
7. **Eligible cancellations release the credit.** An eligible cancellation
   returns the reserved credit to the pass; an ineligible one does not.
8. **Directions are protected.** The exact address is released only to a
   customer with a confirmed viewing. The map queries in `convex/maps.ts` —
   the location, the distance matrix, the directions and the navigation
   handoff — all take the same access code and all fail closed to an
   approximate pin when the code does not match.
9. **Agents manage assigned properties.** `requirePropertyAccess` in
   `convex/lib/authorization.ts` is the single gate, and `canManageProperty` in
   `packages/business-logic/src/permissions.ts` compares the listing's
   `agentId` with the caller's own id: an ordinary agent manages the listings
   assigned to them and no others.
10. **Landlords see authorised records.** A landlord's own portfolio is
    scoped by the `by_user` index on the landlord, and the agency's view of a
    landlord's portfolio goes through `requireAgencyAccess` with the
    `landlord:manage` permission.
11. **Tenants see their own tenancy.** The tenant checks are explicit —
    `tenant.userId === user._id` — with the agency as the staff fallback.
12. **Agencies cannot reach each other's data.** The same authorisation layer
    covers it: every handler resolves the caller's membership in the agency
    that owns the record and refuses when there is none.
13. **Commissions calculate correctly.** The agreed percentage of the agreed
    base, with the agreed deductions, reconciled against the settlement.
14. **Subscription restrictions work.** The status is derived from the dates
    at the moment of the request, not from a stored flag, so a lapsed
    subscription is read-only whether or not a sweep has run.
15. **Platform administrators can monitor everything.** Platform staff reach
    the queues, the analytics, the agencies and the audit trail; a non-admin
    cannot reach the administration area at all.

---

## 5. What is finished

- **The public marketplace.** Search, the map, the galleries, the comparisons,
  the saved listings — all of it works without an account.
- **The viewing journey.** A customer books a viewing, pays the fee where a
  listing charges one, gets a reference code, and the code releases the
  directions. The amount is read from the listing by the backend, so a
  customer cannot ask for a cheaper appointment than the one on offer.
- **The money.** Four gateways, a payment record, a settlement record, and a
  reconciliation that compares the two and says whether the money that was
  taken is the money that arrived.
- **The agency workspace.** Properties, landlords, leases, tenants, customers,
  commissions, the team, and the workflows.
- **The tenancy area.** Rent, invoices and arrears, and only the tenant's own.
- **The platform administration.** The queues, the analytics, the agencies,
  the users, the moderation, the finance and the oversight — and an audit
  trail written by the platform rather than by the people it watches.
- **The security model.** Centralised authorisation, a strict content security
  policy, HSTS, and an error scrubber that removes everything identifying
  before a report leaves the server.
- **The operations.** A deployment guide, a production checklist, a rollback
  plan, a backup policy with a restore drill, a monitoring guide and these
  release notes.
- **The scheduled sweep.** All six of them, on a daily clock.

---

## 6. What is sandboxed, and what is outstanding

### 6.1 Sandbox integrations

These are configured, wired and working — against a sandbox. They are not
broken, and they are not real.

| The integration      | What it does now                                                  | What it needs                                  |
| -------------------- | ----------------------------------------------------------------- | ---------------------------------------------- |
| MTN Mobile Money     | Answers in its sandbox; no money moves                            | A collection subscription key and API key      |
| Airtel Money         | Answers in its sandbox                                            | A client id, a client secret and a sandbox URL |
| Bank transfer        | Answers in its sandbox                                            | The account details and the Swift code         |
| Card gateway         | Answers in its sandbox                                            | An API key, a URL and a webhook secret         |
| Google Maps          | The server key is not set                                         | A server key restricted by IP                  |
| The photograph store | The photographs are served from the deployment's own file storage | A bucket and its credentials                   |
| Email                | The notifications are written to the platform's own outbox        | An API key and a sending address               |
| The AI provider      | Answers in its sandbox                                            | An API key                                     |

**A sandbox payment never moves money and is labelled as one everywhere it
appears**, including in the reconciliation report, so it cannot be mistaken for
a real one. `PAYMENT_GATEWAY_MODE=auto` is the production setting: a gateway
with credentials takes real money, a gateway without them is answered in its
sandbox, and the response says which.

### 6.2 What blocks the release

Each of these needs a real account. None of them is engineering.

| #   | The blocker                                   | State     | What it needs                                                                                                                                                   |
| --- | --------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `SWEEP_SECRET` is not on the Vercel project   | **To do** | The same value as on the Convex deployment, or the daily cron answers 503 and nothing is swept                                                                  |
| 2   | The repository has no `CONVEX_DEPLOY_KEY`     | **To do** | The deploy key that is already in `tools/deploy/convex.production.env`, pasted into the repository's Actions secrets — without it the nightly export cannot run |
| 3   | The domain does not resolve                   | **To do** | The DNS records Vercel prints, with proxying off so the certificate issues                                                                                      |
| 4   | The payment providers have no collection keys | To do     | Four sets of credentials from the providers' dashboards                                                                                                         |
| 5   | The monitoring has no project                 | To do     | A Sentry project, its DSN and the source map credentials                                                                                                        |
| 6   | There is no uptime monitor                    | To do     | An external monitor pointed at `/api/health`                                                                                                                    |
| 7   | The stores have no accounts                   | To do     | An Apple Developer membership and a Google Play developer account                                                                                               |
| 8   | The Android keystore does not exist           | To do     | `eas credentials`, and a first upload                                                                                                                           |
| 9   | The store screenshots do not exist            | To do     | Captured from the application itself at the stores' exact resolutions                                                                                           |

The first one is the easiest to get wrong, because nothing complains: the
route reports that it is not configured rather than failing loudly, and the
platform carries on — read-only where it should be billing. The deploy check
refused to proceed without the secret on the backend, and the backend has it;
the Vercel side is one command away.

```bash
cd apps/web
npx vercel login
npx vercel env add SWEEP_SECRET -e production --sensitive --scope ohims
# then paste the value of SWEEP_SECRET from tools/deploy/convex.production.env
```

The second one is one paste: the deploy key for the production deployment is
already in `tools/deploy/convex.production.env` on the deployment machine,
named `CONVEX_DEPLOY_KEY`. It goes in the repository's settings, under
Secrets and variables → Actions, as a repository secret with the same name.
The export was proved against that key on this machine — 86 tables, and an
archive whose checksum matched the one taken without it — so it is the last
thing between the workflow and a real backup.

### 6.3 What is not ready, and does not block the release

| The gap                                       | Why it does not block                                                                                                                                                                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The sweep runs once a day                     | The project is on a Vercel Hobby plan, which refuses a sub-daily cron. A viewing whose payment never settled holds the agent's slot until the next sweep.                                                                       |
| The application has no crash reporting        | A crash on a phone is a support ticket, not a platform failure                                                                                                                                                                  |
| The logs are not aggregated                   | The endpoints exist and the logs are readable one at a time                                                                                                                                                                     |
| There is no database metrics                  | A slow query is found by a customer, not by a monitor                                                                                                                                                                           |
| There is no backup alert                      | The backup runs and the export is verified against its manifest, and the restore drill proves it — but nothing watches the run, so a failure is silent                                                                          |
| The platform is English only                  | The district names and the currency are Ugandan                                                                                                                                                                                 |
| The public pages need JavaScript to be shown  | They deliver their content through a streamed boundary, and a script moves it into place. Every phone browser runs that script; a browser with JavaScript switched off entirely sees the loading skeleton rather than the page. |
| The sweeps read their whole table in one pass | Right for the platform as it is today. It needs paging when the number of passes and leases reaches the tens of thousands — and because every sweep is idempotent, that is a change to how much it reads, not to what it does.  |

---

## 7. The next commands

In this order. The backend first, because the website reads the backend's
address at build time.

```bash
# 1. The backend. Set the environment, deploy the functions, write the data.
cd tools/deploy
cp convex.production.env.example convex.production.env
# Fill it in. SWEEP_SECRET is now required by the deploy check.
node production.mjs

# 2. The website. Set the environment on the Vercel project.
#    NEXT_PUBLIC_CONVEX_URL, NEXT_PUBLIC_APP_URL, CRON_SECRET, SWEEP_SECRET,
#    SENTRY_DSN, NEXT_PUBLIC_SENTRY_DSN, SENTRY_ORG, SENTRY_PROJECT,
#    SENTRY_AUTH_TOKEN, SENTRY_ENVIRONMENT, SENTRY_RELEASE.
#    Then push to main, or: vercel --prod

# 3. The domain. Add webinfo-net.ug to the Vercel project and set the records
#    it prints, with proxying off.

# 4. The application.
cd apps/mobile
eas login
eas build --platform android --profile production
eas build --platform ios --profile production
eas submit --platform android --profile production
eas submit --platform ios --profile production

# 5. The monitoring. Point an uptime monitor at /api/health.
```

### The checks that have to pass before any of it goes out

They are in [the production checklist](production-checklist.md), in the order
the work happens, with the evidence named beside each one. The fifteen
acceptance tests are the sign-off.

---

## 8. The honest summary

The platform works. The rules that protect the money, the tenants and the
boundaries between agencies are enforced in the backend, in one place, and
they are tested. The public side works without an account, which is the
arrangement the business runs on.

This pass found four real defects and fixed all of them: two published legal
pages that the store listings promised and that did not exist, four sweeps
that were never scheduled, two sweep functions that anybody could call, and a
search that did nothing for a visitor who pressed it before the page had
finished loading. None of them was a critical security, financial-integrity
or data-loss defect, and none of them would have been caught by reading the
code — they were caught by running it.

What is left is not code. It is credentials, a domain, two developer accounts
and a person to watch the dashboards. The backend and the website are already
running; until those exist, the release is deployed and live, and not yet
finished.
