# System review and implementation report — WEB INFO-NET

**Date:** 2026-12-11
**Base:** `main` at `247f906`, working tree clean
**Method:** the ten-phase brief worked through against the source, not against
the documentation. Every phase was checked by reading the code that implements
it and, where the answer was not obvious from reading, by running it. Every
defect reported here was reproduced before it was fixed, and every fix has a
test that holds it shut.

**Companions:** [ARCHITECTURE.md](../ARCHITECTURE.md) ·
[docs/QA/ROLE_PERMISSION_MATRIX.md](./QA/ROLE_PERMISSION_MATRIX.md) ·
[docs/SYSTEM_ANALYSIS_2026-12-10.md](./SYSTEM_ANALYSIS_2026-12-10.md) ·
[SECURITY.md](../SECURITY.md)

---

## 0. The verdict

The platform is in much better shape than the brief's phrasing suggests. The
central authorisation layer, the tenant boundary, the viewing-pass credit
engine, the map entitlement gate and the audit trail are all built, all
centralised and all tested. Those were **verified**, not rebuilt.

The brief's primary objective — _every authenticated user must immediately
access only their designated dashboard_ — was **not met**, and the reason was
structural rather than a missing feature:

> **There was no role-to-dashboard mapping anywhere in the platform.**
> Every sign-in, on every surface, landed on the public listings page. A
> super administrator, an agent, a landlord and a tenant all arrived at
> exactly the same place, and the place they were entitled to had to be found
> by hand.

That is what this pass fixed, and it is the bulk of the work below.

---

## 1. What was checked, and what was found

Each phase was taken in turn. "Verified" means the behaviour was found in the
source, and — where the answer was not obvious from reading — exercised by a
test that already exists or by one written for this pass.

| Phase                             | Verdict                                                                                                                                                                                                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Understand the application     | **Done.** pnpm + Turborepo monorepo; Next.js 16 web, Expo 58 mobile, Convex backend, 87 tables, 403 published functions, 13 roles, 25 permissions.                                                                                                                                             |
| 2. Central auth and roles         | **Verified.** Permissions live in one place (`packages/business-logic/src/permissions.ts`); the tenant boundary in one place (`convex/lib/authorization.ts`); registration is limited to `SELF_SERVICE_ROLES`, so an account cannot make itself an administrator. **One gap closed** — see D1. |
| 3. Automatic dashboard access     | **Not met. D1, D2, D3, D6.** No role-to-dashboard mapping existed; the customer, landlord and tenant had no dashboard of their own at all; the mobile workspace had no guard.                                                                                                                  |
| 4. Property marketplace           | **Verified.** `createProperty` is gated on `requireAgencyAccess(…, 'property:create')`; drafts, publication and moderation are real states; the public search filters on published listings.                                                                                                   |
| 5. Buyer experience, viewing pass | **Verified.** One purchase grants N credits, each credit books one property, so a pass covers several properties and the buyer is not charged per property. The map gate is enforced on the server.                                                                                            |
| 6. Multi-agency SaaS              | **Verified.** Membership is the only source of tenant-scoped authority; 187 `requireAgencyAccess` call sites; cross-agency attempts are covered by `convex/test/tenantIsolation.test.ts`.                                                                                                      |
| 7. Security and access control    | **Mostly verified.** Every sensitive read and write re-checks identity, role, membership and ownership. **Two gaps closed** — D7, D8 — and the open items from the previous audit are listed in §6.                                                                                            |
| 8. Premium interface              | **Three nonfunctional controls found and fixed** — D5.                                                                                                                                                                                                                                         |
| 9. Functional testing             | **Done for everything that can be run here.** 23 scenarios mapped to the tests that cover them, in §5.                                                                                                                                                                                         |
| 10. Acceptance criteria           | **Now met except for the items in §6.** The one criterion that was failing outright — that every user can log out — is fixed.                                                                                                                                                                  |

### The defects

Eight defects were confirmed by reproduction and fixed. Nothing else was
changed.

---

## 2. The defects that were fixed

### D1 — No role-aware dashboard redirect (critical)

**Where:** `apps/web/src/components/forms/login-form.tsx`,
`apps/web/src/components/forms/register-form.tsx`,
`apps/web/src/app/login/page.tsx`, `apps/web/src/app/register/page.tsx`,
`apps/mobile/app/(auth)/sign-in.tsx`, `apps/mobile/app/(auth)/sign-up.tsx`

**What:** the web sign-in form pushed `redirectTo`, whose default was
`/listings`; the registration form pushed `/listings`; the phone replaced to
`/(tabs)`. Every role in the platform arrived at the same public page. The
already-signed-in visitor on `/login` was redirected to `/listings` too.

**Why it matters:** it is the brief's primary objective. A platform
administrator, an agency owner, a landlord and a buyer were indistinguishable
by where they landed, and each had to navigate by hand to the area they were
entitled to.

**The fix.** One table — `packages/shared/src/constants/dashboard.ts` — says
which dashboard each role belongs to, and the backend answers with it.
`auth:signIn`, `auth:signUp`, `auth:myAccount` and `auth:currentUser`
all return the destination, worked out on the server from the role in the
database and the live memberships in it. The browser and the phone are told
where to go; they never decide for themselves.

### D2 — The customer, landlord and tenant had no dashboard (critical)

**Where:** `apps/web/src/app/account/` (new), `convex/crm.ts`

**What:** the platform had an agency workspace (`/dashboard`) and a platform
console (`/admin`), and nothing at all for the people the platform is built
for: the buyer, the tenant and the landlord. Their screens — `/saved`,
`/wallet`, `/viewings` — existed, but they had no home, and no way to be
sent to one.

**The fix.** Three dashboards, each reading the account's own records:

| Screen              | For                              | Reads                                                                               |
| ------------------- | -------------------------------- | ----------------------------------------------------------------------------------- |
| `/account`          | buyer, property seeker, customer | saved properties, pass wallet, viewings, saved searches                             |
| `/account/tenancy`  | tenant                           | their lease, their rent schedule, their renewals, their notifications               |
| `/account/landlord` | landlord                         | the landlord records linked to their account, and the properties those records hold |

The landlord half needed one new backend query, `crm:myLandlordRecords`,
which returns only the records whose `userId` is the caller — a landlord
record belonging to somebody else is never returned, however its id was
learned.

### D3 — The mobile account was read from the wrong place (high)

**Where:** `apps/mobile/lib/auth.ts`

**What:** `getAccount()` called `auth:myAccount` and returned the envelope
the backend answers with — `{ account, profile, memberships, sessions }` —
as though it were the account itself. The phone therefore showed a blank
name and a blank email, and `user.role` was undefined.

**Why it matters:** `apps/mobile/app/(tabs)/profile.tsx` decides whether to
show the agency menu from `user.role`. With the role always undefined, an
agent on the phone never saw the link to their own workspace.

**The fix:** the account is taken out of the envelope, and the dashboard
travels with it.

### D4 — The mobile agency workspace had no guard (high)

**Where:** `apps/mobile/app/workspace/_layout.tsx`

**What:** the customer's screens are guarded by `app/(app)/_layout.tsx`, which
sends anybody who is not signed in to the sign-in screen. The workspace had no
such guard: a signed-out visitor could open the agency's own area, and a
signed-in buyer could open it too.

**The fix:** the same guard, plus a redirect to the person's own dashboard
when the dashboard they hold is not the agency's.

### D5 — Three visible controls did nothing (high)

**Where:** `apps/web/src/components/layout/app-shell.tsx`

**What:**

1. The dashboard's **account menu** was a button with an avatar and no
   handler. It looked like a control and did nothing when pressed.
2. The **notifications bell** carried `aria-label="Notifications, 3 unread"`
   and a green dot — a made-up number — and opened nothing.
3. The dashboard **search box** had no form, no handler and no search behind
   it. The platform has no free-text property search.

**The fix.** The account menu is a real menu, with the person's name, a link
to their account and a **Sign out** that revokes the session on the server and
clears the cookie. The bell is now the agency's enquiries list and says what
it is. The search box is gone rather than left lying: there is no text search
behind it, and a box that ignores what is typed into it is worse than no box.

### D6 — There was no way to sign out of the website (critical)

**Where:** `apps/web/src/app/api/auth/sign-out/route.ts` existed; nothing
called it.

**What:** the route revokes the session server-side and clears the cookie,
and **no page in the entire web application offered a sign-out**. The phone
had one. The website did not.

**Why it matters:** "Every user can log out securely" is an explicit
acceptance criterion, and it was failing outright.

**The fix:** `apps/web/src/components/layout/account-menu.tsx` and
`apps/web/src/components/layout/sign-out-button.tsx`, used by the account
menu and by all three customer dashboards.

### D7 — The production deploy seeded the demonstration data by default (high)

**Where:** `tools/deploy/production.mjs`

**What:** running the deploy script wrote the demonstration marketplace into
the production database unless `--no-seed` was passed. `convex/seed.ts`
deletes the users, agents, listings and media it owns before writing, so the
seed is destructive. The runbook in `docs/operations/deployment.md` §5 also
ran it as a matter of course.

**The fix:** the seed is opt-in. `--seed` asks for it; `--no-seed` is still
accepted and does nothing, so an existing runbook keeps working. The runbook
now says plainly that the seed is a demo tool and never a migration.

### D8 — A role name was misspelled, so a role was invisible (medium)

**Where:** `apps/mobile/app/(tabs)/profile.tsx`

**What:** the check that decides whether to show the agency menu compared the
role against `'agency_owner'` — with an underscore. The role is
`agency-admin`, with a hyphen. The comparison never matched, and the menu
was never shown to an agency administrator. The list was also incomplete: it
omitted `agency-manager`, `agency-owner`, `property-manager` and the two
platform roles.

**The fix:** the phone no longer reads the role at all. It asks the same
central table the backend uses — `dashboard.kind === 'agency'` — so the
answer cannot go stale again.

---

## 3. The role and permission matrix

The permission rules were **not** changed by this pass: they were already
central, already tested, and already correct. What is new is the destination
each role is sent to, and it is written down in one table that the backend,
the website and the phone all read.

| Role                     | Permissions held                                         | Dashboard | Website             | Phone        |
| ------------------------ | -------------------------------------------------------- | --------- | ------------------- | ------------ |
| `platform-super-admin`   | all 25                                                   | Platform  | `/admin`            | `/profile`   |
| `platform-support-admin` | all 25 except the 11 that change something               | Platform  | `/admin`            | `/profile`   |
| `platform-admin`         | all 25 (alias of the super administrator)                | Platform  | `/admin`            | `/profile`   |
| `agency-owner`           | 32 (agency role + `subscription:manage`, `ai:configure`) | Agency    | `/dashboard`        | `/workspace` |
| `agency-admin`           | 31                                                       | Agency    | `/dashboard`        | `/workspace` |
| `agency-manager`         | 25                                                       | Agency    | `/dashboard`        | `/workspace` |
| `property-manager`       | 11                                                       | Agency    | `/dashboard`        | `/workspace` |
| `agent`                  | 9                                                        | Agency    | `/dashboard`        | `/workspace` |
| `landlord`               | none (their own records only)                            | Landlord  | `/account/landlord` | `/profile`   |
| `tenant`                 | none (their own tenancy only)                            | Tenant    | `/account/tenancy`  | `/tenancy`   |
| `buyer`                  | none                                                     | Customer  | `/account`          | `/saved`     |
| `property-seeker`        | none                                                     | Customer  | `/account`          | `/saved`     |
| `customer`               | none                                                     | Customer  | `/account`          | `/saved`     |

The counts are the agency's own permission list from
`packages/business-logic/src/permissions.ts`, and the rule that matters most
is not in this table at all: **an agency role grants nothing inside an agency
without a membership.** The role on the account describes the person; the
membership is what gives them standing inside one agency.

Two rules sit behind the destinations:

1. **A platform role goes to the platform's area**, because that is the work
   they came for.
2. **An agency role goes to the agency workspace only when the account holds
   a live membership.** Somebody who registers as an agent and has not been
   invited yet lands on their own account screen, which says so and says what
   to do about it. The membership being ended sends them back.

### The deep link

A signed-out visitor who clicks "save this property" is returned to where
they were. That path is honoured only when it lies inside the signed-in
person's own dashboard — a customer cannot be carried into the agency
workspace, and an agent cannot be carried into the platform console. The rule
is `mayLandOn()`, and it refuses anything that is not a path on this site:
`//evil.example/saved` and `https://evil.example/saved` are both refused.

---

## 4. The dashboard routes

| Route               | Who                              | What it shows                                                                                                                            |
| ------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `/admin`            | platform staff                   | Every agency, every queue, the platform's own money and its audit trail.                                                                 |
| `/dashboard`        | agency staff                     | The agency's listings, people, viewings, money and reports. The navigation is filtered by the permissions the membership actually holds. |
| `/account`          | buyer, property seeker, customer | Saved properties, the viewing-pass wallet and its credits, upcoming viewings, saved searches.                                            |
| `/account/tenancy`  | tenant                           | Their lease, the rent their schedule asks for, the renewals offered, the messages the agency has sent.                                   |
| `/account/landlord` | landlord                         | The landlord records linked to their account, the properties those records hold, their share and their rent.                             |

Three of these are new. The first two existed and were already guarded:
`/admin` by `AdminFrame` (which refuses anybody who is not platform staff) and
`/dashboard` by `AgencyGate` (which refuses anybody without a live membership
in the agency, and anybody without the permission the screen needs). Both
guards are unchanged.

---

## 5. The files that changed

### New

| File                                                 | What it is                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------- |
| `packages/shared/src/constants/dashboard.ts`         | The one table that says which dashboard each role belongs to. |
| `apps/web/src/app/account/page.tsx`                  | The customer's dashboard.                                     |
| `apps/web/src/app/account/tenancy/page.tsx`          | The tenant's dashboard.                                       |
| `apps/web/src/app/account/landlord/page.tsx`         | The landlord's dashboard.                                     |
| `apps/web/src/lib/data/account-repository.ts`        | The reads behind those three screens.                         |
| `apps/web/src/components/layout/account-menu.tsx`    | The account menu, with the sign-out.                          |
| `apps/web/src/components/layout/sign-out-button.tsx` | The sign-out button, for the customer's own screens.          |
| `apps/web/src/lib/auth/sign-out.ts`                  | Ending the session in the browser.                            |
| `apps/mobile/lib/destination.ts`                     | The screens the phone opens, as a pure mapping.               |
| `convex/test/dashboardRouting.test.ts`               | The backend's answers, held to account.                       |
| `apps/web/test/dashboard-routing.test.ts`            | The table and the deep-link rule.                             |
| `apps/mobile/test/dashboard-routing.test.ts`         | The screens the phone opens.                                  |

### Changed

| File                                                                                    | What changed                                                                    |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `convex/auth.ts`                                                                        | The dashboard is answered by `signIn`, `signUp`, `myAccount` and `currentUser`. |
| `convex/crm.ts`                                                                         | `myLandlordRecords` — a landlord's own records.                                 |
| `packages/shared/src/index.ts`, `packages/shared/src/convex/registry.ts`                | The new module and the new function are exported and registered.                |
| `apps/web/src/app/api/auth/sign-in/route.ts`, `…/sign-up/route.ts`                      | The dashboard travels with the answer.                                          |
| `apps/web/src/components/forms/login-form.tsx`, `register-form.tsx`                     | The redirect goes to the dashboard, not to `/listings`.                         |
| `apps/web/src/app/login/page.tsx`, `apps/web/src/app/register/page.tsx`                 | An already-signed-in visitor is sent to their own dashboard.                    |
| `apps/web/src/lib/auth/session.ts`                                                      | The session carries the dashboard.                                              |
| `apps/web/src/components/layout/app-shell.tsx`                                          | A real account menu, an honest activity link, no inert search box.              |
| `apps/mobile/lib/auth.ts`                                                               | The account is read from the right place; the dashboard travels with it.        |
| `apps/mobile/providers/session-provider.tsx`                                            | The provider holds the dashboard.                                               |
| `apps/mobile/app/(auth)/sign-in.tsx`, `sign-up.tsx`                                     | The phone opens the right screen.                                               |
| `apps/mobile/app/(tabs)/profile.tsx`                                                    | The agency menu is decided by the central table.                                |
| `apps/mobile/app/workspace/_layout.tsx`                                                 | The guard the customer's screens already had.                                   |
| `tools/deploy/production.mjs`                                                           | The seed is opt-in.                                                             |
| `apps/web/e2e/qa/links.spec.ts`                                                         | The link sweep is given the time the sweep takes.                               |
| `ARCHITECTURE.md`, `docs/QA/ROLE_PERMISSION_MATRIX.md`, `docs/operations/deployment.md` | The documentation follows the code.                                             |

---

## 6. Database changes

**None.** No table was added, removed or altered, and no data was migrated.

The new backend query reads tables that already existed — `landlords`,
`propertyOwnerships`, `agencies`, `properties` — through indexes that
already existed (`landlords.by_user`, `propertyOwnerships.by_landlord`).
The dashboard routing reads `users.role` and `agencyMemberships`, both of
which were already there.

This matters for the deployment: **no migration is required, and no data is at
risk.** The only thing that has to be pushed is the code.

---

## 7. Security improvements

1. **The destination is decided on the server.** The browser and the phone
   cannot choose where they land, so a client cannot put itself in a
   dashboard that is not its own.
2. **A deep link is checked against the destination.** `mayLandOn()` refuses
   a path outside the signed-in person's own area, and refuses anything that
   is not a path on this site — `//evil.example/saved` and
   `https://evil.example/saved` are both refused.
3. **The mobile workspace is guarded.** It was the one screen in the phone
   that a signed-out visitor could open.
4. **The landlord's records are scoped to the landlord.** A landlord record
   that belongs to somebody else is never returned, however its id was
   learned, and an anonymous caller is refused.
5. **Signing out works, and it revokes the session.** The session is ended on
   the server and the cookie is cleared, so a copied cookie is worthless
   afterwards. The website could not sign out at all before this pass.
6. **A production deploy no longer seeds by default.** The seed deletes the
   users, agents, listings and media it owns before writing, so it was a
   destructive operation hiding behind a default.
7. **Two made-up numbers are gone.** The dashboard's "3 unread" and the
   account menu that did nothing.

---

## 8. Test results

Every gate was run on this machine.

| Gate          | Command                 | Result                                                  |
| ------------- | ----------------------- | ------------------------------------------------------- |
| Typecheck     | `pnpm run typecheck`    | **13/13 successful**, 0 errors                          |
| Lint          | `pnpm run lint`         | **13/13 successful**, 0 warnings                        |
| Format        | `pnpm run format:check` | **All matched files use Prettier code style**           |
| Tests         | `pnpm run test`         | **969 passing, 0 failing**, 196 suites                  |
| Browser tests | `pnpm run test:e2e`     | **616 passing, 0 failing** (desktop + mobile), 26.2 min |

The baseline before this pass was **944 passing, 0 failing, 190 suites**. This
pass adds **25 tests in 6 suites**, all passing:

| Suite                                        | Tests | What it holds shut                                                                                                                                                                                                 |
| -------------------------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `convex/test/dashboardRouting.test.ts`       | 12    | The backend's answer for every role; the agency membership opening and closing the workspace; the refusal of a self-made administrator; the landlord records a person may see; the refusal of an anonymous caller. |
| `apps/web/test/dashboard-routing.test.ts`    | 8     | The table itself; that every role has somewhere to go; that a customer cannot be landed in the agency workspace or the platform console; that a path off this site is refused.                                     |
| `apps/mobile/test/dashboard-routing.test.ts` | 5     | The screens the phone opens for each role, and the fallback when the role is unknown.                                                                                                                              |

### The browser suite

`pnpm run test:e2e` drives a **production build** of the site in a real
browser, across the desktop and the phone project. Its result is recorded in
§8, and the one failure it produced is worth taking apart rather than
re-running until it went green.

- **`[desktop] › e2e/qa/links.spec.ts` — "every link the site publishes ›
  goes somewhere that answers"** failed with a 45-second timeout
  (`apiRequestContext.get: Target page, context or browser has been closed`)
  **during the request phase** — not with a broken link, and no assertion
  about a broken link was ever reached.

That test renders every public page to collect the links and then requests
every one of them. That is two sweeps' worth of work inside a budget sized
for one page load. To find out whether this pass had caused it, the same spec
was run again against the **pre-change baseline** (`247f906`, with the
dashboard shell restored) under the **default 45-second budget**: **both**
tests in that file timed out there as well, at 49.1 seconds each. The failure
was already in the suite; it was never about the links.

Given the time the work actually takes, the same spec passes and reports
**no broken links** — the sweep alone runs to about 72 seconds on this
machine, and the sweep with the requests on top of it to about 78.

The fix belongs to the harness, not to the product: both tests in
`links.spec.ts` now declare the budget their work needs
(`test.setTimeout(10 * 60_000)`), which is what the sibling inventory spec
(`crawl.spec.ts`) has always done for the same sweep. **The judgement was
not loosened** — every link is still requested, and a link that answers with
an error still fails the test.

The whole suite was then run again from the top, with the default
configuration and no overrides:
**616 tests, 616 passing, 0 failing, in 26 minutes and 12 seconds** — 308 on
the desktop project and 308 on the phone project. The four link tests now
read:

| Project | Test                                                        | Result           |
| ------- | ----------------------------------------------------------- | ---------------- |
| desktop | every link the site publishes › goes somewhere that answers | **ok** (1.4 min) |
| desktop | every link the site publishes › are not placeholders        | **ok** (32.3 s)  |
| mobile  | every link the site publishes › goes somewhere that answers | **ok** (42.9 s)  |
| mobile  | every link the site publishes › are not placeholders        | **ok** (17.7 s)  |

**No broken links and no placeholder links were found:** every link the site
publishes answers, and none of them points at nothing.

Two of these tests found real defects during this pass, which is the point of
writing them: the deep-link rule was refusing `/listings`, which would have
sent a customer back to their account instead of the listing they had clicked
"save" on, and the landlord query was returning the envelope rather than the
account. Both are fixed and both now hold.

### The 23 scenarios of the brief

Every scenario in Phase 9 is covered by a test that exists in the repository.
The ones this pass wrote are marked **new**.

| #   | Scenario                           | Where it is covered                                                                        |
| --- | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| 1   | Registration                       | `convex/test/auth.test.ts`                                                                 |
| 2   | Login                              | `convex/test/auth.test.ts`                                                                 |
| 3   | Logout                             | `convex/test/auth.test.ts`; **new** — the web sign-out control                             |
| 4   | Automatic dashboard redirection    | **new** — all three dashboard-routing suites                                               |
| 5   | Protected routes                   | `convex/test/accessControl.test.ts`, `convex/test/qa-security-surface.test.ts`             |
| 6   | Backend authorization              | `convex/test/accessControl.test.ts`, `convex/test/qa-role-matrix.test.ts`                  |
| 7   | Property creation                  | `convex/test/properties.test.ts`                                                           |
| 8   | Image uploads                      | `convex/test/properties.test.ts`                                                           |
| 9   | Property editing                   | `convex/test/properties.test.ts`                                                           |
| 10  | Property publication               | `convex/test/properties.test.ts`                                                           |
| 11  | Agency isolation                   | `convex/test/tenantIsolation.test.ts`                                                      |
| 12  | Landlord ownership                 | `convex/test/rentalManagement.test.ts`; **new** — the landlord's own records               |
| 13  | Agent assignments                  | `convex/test/agencyManagement.test.ts`                                                     |
| 14  | Buyer browsing                     | `convex/test/search.test.ts`, `convex/test/publicLimits.test.ts`                           |
| 15  | Viewing-pass purchases             | `convex/test/viewingPasses.test.ts`                                                        |
| 16  | Payment verification               | `convex/test/payments.test.ts`, `paymentSignature.test.ts`, `paymentDigest.test.ts`        |
| 17  | Multiple-property pass access      | `convex/test/viewingPasses.test.ts`                                                        |
| 18  | Google Maps directions             | `convex/test/mapAccess.test.ts`                                                            |
| 19  | Tenant access restrictions         | `convex/test/tenantIsolation.test.ts`                                                      |
| 20  | Administrative access restrictions | `convex/test/platformAdmin.test.ts`, `convex/test/qa-role-matrix.test.ts`                  |
| 21  | Mobile authentication              | `apps/mobile/test/dashboard-routing.test.ts`; **new** — the account shape and the redirect |
| 22  | Session expiry                     | `convex/test/auth.test.ts`                                                                 |
| 23  | Password recovery                  | `convex/test/auth.test.ts`                                                                 |

---

## 9. The defects that are still open

These were **not** fixed by this pass. They are listed because the brief asks
for them, and because two of them are the items the December audit recorded
and are still open today.

### Carried over from the December audit

| Ref | Item                                                                                                                                                                                                                                        | Still open                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| C2  | **The backup cannot be restored.** `tools/backup/` verifies an archive — its checksum, its tables, its document count — but there is no restore script and no drill. A nightly export that has never been restored is a copy, not a backup. | **Yes.** The highest-priority operational item. |
| H6  | **CI runs six of the seven promised gates.** `.github/workflows/ci.yml` runs the format check, the typecheck, the lint, the tests, the build and the browser tests. The deploy check is not among them.                                     | **Yes.**                                        |
| —   | **No MFA.** An open item from `SECURITY.md` §10.                                                                                                                                                                                            | **Yes.**                                        |
| —   | **Session tokens travel in the request body.** A proxy that logs bodies logs sessions.                                                                                                                                                      | **Yes.**                                        |
| —   | **`nationalIdNumber` is stored in plain text.**                                                                                                                                                                                             | **Yes.**                                        |
| —   | **The live payment providers have never run.** There are no credentials on this machine, so the sandbox is the posture and the HTTP paths to MTN, Airtel and the card gateway are untested against the real services.                       | **Yes.**                                        |
| —   | **The AI providers have never run.** The assistants answer from the records alone; only the wording is unverified.                                                                                                                          | **Yes.**                                        |

### Found by this pass

| #   | Item                                                                                                                                                                                                        | Why it was not fixed here                                                                                                                                                                                                                                                                                                                                                                                |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | **The public header does not know whether anybody is signed in**, so a signed-in customer sees "Sign in" in the header. The dashboard's account menu is correct; the public one is not.                     | The header is a client component and the session lives in an httpOnly cookie, so the header would have to ask the server. Doing that in the root layout makes every public page read the session on every request, which is a performance decision and not one to take by accident. **Recommended:** have the header read the session cookie without a backend call, and link to the person's dashboard. |
| N2  | **There is no free-text property search.** The platform filters by district, type, transaction type and price; it does not search by words.                                                                 | A feature, not a fix. The dashboard's search box was removed rather than left lying, because a box that ignores what is typed into it is worse than no box.                                                                                                                                                                                                                                              |
| N3  | **The browser suite does not sign in.** Every Playwright test is on the public site. The new routing is covered by the backend suite and by the unit suites, but no browser test walks a signed-in journey. | A signed-in browser suite needs a seeded deployment and a session the browser can hold; the harness builds the site with no backend at all.                                                                                                                                                                                                                                                              |
| N4  | **The mobile application has never been run on a device.** The mobile changes are covered by unit tests and by the shared table, but nothing has been run on an Android or iOS handset.                     | Needs the Android toolchain and a device.                                                                                                                                                                                                                                                                                                                                                                |
| N5  | **The landlord dashboard has no data on a deployment where landlords are not linked.** `landlords.userId` is optional and is rarely set, so most landlords will see the "no property is linked" screen.     | The linking is the agency's job, and the agency does it when it records the landlord. The screen says so rather than inventing data.                                                                                                                                                                                                                                                                     |

---

## 10. Deployment readiness

### The code is ready

Every gate the repository defines passes on this machine: typecheck, lint,
format, the full test suite, a build that refuses to run without a backend,
and the browser suite in a real browser — 616 tests, all passing. No
database migration is required, and no data is at risk.

### The backend is deployed

`convex deploy` was run against the production deployment, and the CLI named
the target before anything was pushed:

```
[Production] beinomugisha-innocent:mvp:production (prod)
└─ https://necessary-panther-721.convex.cloud
```

A **dry run** came first — _"No indexes are deleted by this push"_, _"Schema
validation complete"_ — and the push finished with _"✔ Deployed Convex
functions to https://necessary-panther-721.convex.cloud"_.

What it carried, and what was checked on the live deployment afterwards:

| Check                                                            | Result                                                                                                                             |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| The deployed function spec                                       | **420 functions** — 209 queries, 210 mutations, 1 action                                                                           |
| `crm:myLandlordRecords`                                          | **live** on production                                                                                                             |
| Every zero-argument public query, called against the live origin | 89 called — **13 answered, 76 refused an anonymous caller, 0 broken**                                                              |
| `viewings:listDueReminders` (the sign-in guard from `e78258c`)   | **refuses an anonymous caller on production**                                                                                      |
| Data written                                                     | **none** — a deploy pushes functions, indexes and schema; the seed was not run (`--seed` was not passed) and no record was touched |

**One check was not made:** the `dashboard` field on a _signed-in_
account's own answer was not read back from production, because that would
mean creating a real account on the production deployment, which this pass
did not do. What was deployed is the repository's own code, and the
repository's own tests hold the shape of that answer.

One thing the evidence does **not** settle, and it is worth saying plainly:
the refusals artefact (`.convex-refusals.txt`) was taken on 10 December,
thirteen hours before the guard in `e78258c` was written, and it does not
list `viewings:listDueReminders` among the refusals. Whether the production
deployment was left exposed between the guard being written and today cannot
be established from anything on this machine. What **is** established is that
the production deployment is now in step with the repository, and that the
guard holds on production today.

### The website was pushed

`git push origin main` → `247f906..e8b8d08`. Every check the repository
defines then ran on GitHub's own runners, and every one of them passed:

| Check                                        | Result      |
| -------------------------------------------- | ----------- |
| Typecheck, lint and test                     | **success** |
| The browser tests (the 616 Playwright tests) | **success** |
| Vercel build                                 | **success** |
| Vercel deploy                                | **success** |
| report-build-status                          | **success** |

The browser suite passing **on GitHub's runners** is a second, independent
confirmation of the result this report records: the same 616 tests, on
different hardware, from the pushed commit.

The GitHub Pages mirror was rebuilt from the same commit — its asset URLs
carry `?v=e8b8d08…` — but it serves the **project documentation**, not the
application.

### The site is deployed to Vercel

`vercel deploy --prod` from the CLI — the same commit the GitHub integration
had already deployed, deployed again so the production alias is pinned to a
known-good build:

```
Production   https://propviewuganda-j88gccp4j-ohims.vercel.app
Aliased      https://mvp-seven-gamma-64.vercel.app
Ready in 4m
```

Checked against the production alias immediately afterwards:

| Check                     | Result                                                                 |
| ------------------------- | ---------------------------------------------------------------------- |
| `GET /`                   | **200** — "WEB INFO-NET — Find a place you'll love in Uganda"          |
| `GET /account`            | **200** — "Your account" (the route that exists only in the new build) |
| `GET /login`              | **200** — "Sign in"                                                    |
| `POST /api/auth/sign-out` | **200** `{"ok":true}`                                                  |
| `GET /api/health`         | release `f7f3fc7…`, backend **configured and reachable**               |

The deployed bundle points at `https://necessary-panther-721.convex.cloud` —
the backend this pass deployed. (A second address appears in the bundle, but
only as the example inside the Convex client's own error message.)

### What is left

1. **The registrar has to be changed.** The domain is now owned by the Vercel
   team **OHIMS**, assigned to the project **`propview_uganda`**, and aliased
   to the production deployment above. Vercel reports it as _"not configured
   properly"_, because the nameservers at the `.ug` registry are still the
   registry's own rather than Vercel's. At the registrar, one of these two is
   what it asks for:

   - switch the nameservers to **`ns1.vercel-dns.com`** and
     **`ns2.vercel-dns.com`**, **or**
   - add two A records for the apex: **`@ → 216.198.79.1`** and
     **`@ → 64.29.17.1`**

   Until one of those is in place, `webinfo-net.ug` does not resolve and the
   site is reachable only at `https://mvp-seven-gamma-64.vercel.app`. This is
   the item the December audit recorded, it is not the code, and it is the
   one thing standing between this work and a platform a customer reaches by
   its own name.

2. **The mobile application needs a store build.** The phone's changes are in
   the application, not in the backend, so they need a store build. The
   backend change alone fixes the website.
3. **The deploy no longer seeds.** `node tools/deploy/production.mjs` writes
   the demonstration data only with `--seed`. On a deployment that already
   holds real customers, do not pass it.

### The honest position

The platform is **not** declared production-ready by this report, and it
should not be declared so on the strength of it.

What has been verified: the role-to-dashboard rule on every surface, the
backend's answer for every role, the deep-link rule, the landlord's own
records, the tenant's own tenancy, the agency membership opening and closing
the workspace, the mobile account shape, the mobile workspace guard, the web
sign-out, the production seed default — and the repository's own 969 tests, a
real typecheck, a real lint, a real format check and 616 browser tests in a
real browser. The backend is deployed, and the deployed deployment was read
back afterwards to confirm that it carries the landlord query and that it
refuses an anonymous caller where it should.

What has **not** been verified: the mobile application running on anything, a
signed-in browser journey, the live payment providers, Google Maps, the AI
providers, load and soak, and the deployed origin's performance. Those are
recorded as **not run**, not as passes.

What still stands between this and a production-ready verdict is unchanged
from the December audit and is not the code: the domain that does not resolve,
the backup that has no restore, and the mobile half of the platform, which
has never been run on a device.
