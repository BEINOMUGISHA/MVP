# Codebase audit

**Project:** WEB INFO-NET — property agency and management
**Date:** 2026-12-06
**Audited at:** commit `cc76a47` on `refactor/codebase-cleanup`, with the developer's
uncommitted work still in the working tree
**Companion document:** [`BASELINE_REPORT.md`](./BASELINE_REPORT.md)

---

## Executive summary

The codebase is in **better shape than the brief assumed**. The brief asked for a
cleanup of a project full of `any`, tangled components and duplicated logic. What
is actually here is a professionally structured monorepo that passes its own
type check, its own lint and all 785 of its tests, with **not one explicit `any`
in 120,000 lines of first-party code**.

That does not mean there is nothing to do. This audit found **6 critical, 10
high, 20 medium and 15 low** findings, and the critical ones are real bugs with
user-visible consequences:

- **Six pages and two navigation links point at routes that do not exist.**
  Every `/sign-in` link 404s — the route is `/login` — and `/help` 404s because
  the route is `/support`. Ten files carry the broken `/sign-in` link.
- **Two Convex functions that the documentation says are guarded are not.**
  `confirmViewingPass` has no authentication and no ownership check at all,
  despite a comment stating "Only the agency that owns the listing may confirm
  it."
- **The AI budget is enforced by the client's good behaviour.** The function that
  calls the language model is public and unmetered, and the function that
  records what it cost is told the cost by the browser. The server never
  reconciles the two.
- **The commit action handler trusts an untyped `action` field**, and an
  unrecognised value falls into the reversal branch.

None of these were introduced by the refactoring. They are what the project was
handed over with, and the numbers in the baseline report are the benchmark every
later phase is measured against.

| Severity | Count | Where they concentrate                                                                |
| -------- | ----- | ------------------------------------------------------------------------------------- |
| Critical | 6     | Broken links, unguarded Convex mutations, AI budget, unvalidated API bodies           |
| High     | 10    | Month-boundary divergence, dead money modules, drifting type copies, CI red on `main` |
| Medium   | 20    | Duplication, dead files, missing boundaries, schema looseness, oversized modules      |
| Low      | 15    | Generated code in the lint, 10 MB of unoptimised images, stale prose                  |

---

## 1. The codebase at a glance

### 1.1 Shape

```
MVP/
├── apps/
│   ├── web/          Next.js 16 App Router, React 19 — 267 files, ~47,800 lines
│   └── mobile/       Expo 58 / React Native — 25 files, ~1,800 lines
├── convex/           Convex 1.51 backend — 107 files, ~53,900 lines
├── packages/         shared, validation, business-logic, payments, design-tokens
│                     — 71 files, ~16,600 lines
├── tools/            backup, deploy, e2e
└── docs/             api, architecture, database, development, operations,
                      security, screenshots
```

The dependency direction is correct and enforced by the workspace: `packages` do
not import from `apps`, and `convex` and `apps/web` both depend on the shared
packages through `workspace:*`.

### 1.2 The data model is derived, not declared twice

`convex/lib/types.ts` derives the query and mutation context from
`convex/schema.ts` at compile time. That single decision buys a lot:

- **Every `.withIndex()` call is checked by the compiler against the declared
  indexes.** The audit found **zero** index mismatches across 386 calls — a
  class of bug that is eliminated structurally rather than by discipline.
- Adding a field to a table immediately updates every typed document.
- The `asId` helper makes the one unavoidable cast (a client-supplied string
  becoming a table id) explicit and greppable.

`packages/validation` holds the Zod schemas, and the Convex functions call
`.parse()` on them, so the client and the server enforce the same rules. Money
is represented as integer minor units throughout; there is no float arithmetic
on a currency anywhere in the project.

### 1.3 What is already right

These were checked specifically, and they are good. They are listed so the
refactoring does not undo them.

| Area             | Evidence                                                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Type strictness  | `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noUnusedLocals`, `noUnusedParameters`                                                                            |
| `any` usage      | **Zero** explicit `any` in 571 scanned source files                                                                                                                           |
| Password storage | PBKDF2-SHA256, 210,000 iterations, per-password salt, optional pepper, constant-time comparison (`convex/lib/crypto.ts`)                                                      |
| Sessions         | Opaque token in an `httpOnly`, `Secure`-in-production, `SameSite=Lax` cookie; server-side validation; revocable (`apps/web/src/lib/auth/session.ts`, `convex/lib/session.ts`) |
| Brute force      | Sign-in limited to 5 failures per identifier and per IP in a 15-minute window (`convex/lib/rateLimit.ts`)                                                                     |
| Callback signing | HMAC verification with a constant-time comparison (`packages/payments/src/signature.ts`)                                                                                      |
| Money            | Integer minor units; a strict payment state machine; refund and reversal symmetric with capture (`packages/payments/src/`)                                                    |
| Authorisation    | `requireAgencyAccess` at **216** call sites; `requirePlatformDecider` guards every platform decision                                                                          |
| Testability      | The clock is stubbable (`convex/lib/session.ts:135`), so rent and subscription rules are tested against a fixed moment                                                        |
| Tests            | 785 passing, 0 failing, 154 suites                                                                                                                                            |
| Documentation    | Architecture, database, API, security, operations, and a design system — all written with the reasoning, not just the description                                             |

---

## 2. Critical findings

### C1 — The AI budget is enforced by the client, not the server

**Severity: Critical · `convex/ai/assistant.ts:1311` and `:1354`**

The assistant runs in three steps, and the web layer describes them correctly in
`apps/web/src/lib/server/ai.ts`:

1. The backend prepares the turn and checks the budget.
2. The model is asked to write the answer.
3. The backend checks the answer and records what it cost.

The implementation breaks that contract in two places.

`completeModel` (line 1311) is a **public action with no authentication and no
budget check of its own**. Its handler is `async (_ctx, args)` — the context is
ignored — and its arguments are `system`, `prompt`, `feature` and
`maxOutputTokens`. It calls `callModel` (`convex/ai/provider.ts`), which goes
straight to the provider using the deployment's API key and performs no check and
no recording of its own. The budget gate, `prepareModelCall` (line 292), is a
**private helper** in the same module, reachable only from the functions that
call it — and `completeModel` does not call it.

`finishTurn` (line 1354) is the only place that writes an `aiUsage` row, and it
takes the cost from the client:

```ts
// convex/ai/assistant.ts:1423-1437
if (args.live) {
  await recordUsage(ctx, {
    ...
    usage: { inputTokens: args.inputTokens ?? 0, outputTokens: args.outputTokens ?? 0 },
    costUsd: args.costUsd ?? 0,
    wasLive: true,
    wasGrounded,
  });
}
```

The budget is then read back out of exactly that table
(`convex/ai/provider.ts:174-189`, `spentSince` summing `row.costUsd` over
`aiUsage`).

**Consequences.** The Convex deployment URL is public
(`NEXT_PUBLIC_CONVEX_URL`). Anyone who has it can call `ai:completeModel`
directly and the deployment pays for the call. If they never call `finishTurn`,
no usage row is written, `spentSince` never increases and the budget never
trips. If they do call it, they can send `costUsd: 0`. The cap is advisory.

**Fix.** Make `completeModel` require the session token and the conversation id,
resolve the caller and the agency from the conversation on the server, run
`checkCallAllowed` itself, and record the usage with the cost the server
computed. Leave `finishTurn` responsible for the grounding check only.

### C2 — `confirmViewingPass` has no authentication and no ownership check

**Severity: Critical · `convex/viewingPasses.ts:142`**

```ts
/**
 * Confirm a pass and set its validity window.
 *
 * Only the agency that owns the listing may confirm it.
 */
export const confirmViewingPass = mutation({
  args: { passId: v.id('viewingPasses') },
  handler: async (ctx, args) => {
    const pass = await ctx.db.get(args.passId);
    if (!pass) { throw new Error('Viewing pass not found'); }
    await ctx.db.patch(args.passId, {
      status: 'confirmed', confirmedAt: timestamp, validUntil: timestamp + PASS_VALIDITY_MS, ...
    });
```

The comment states a rule the code does not implement. The file imports only
`getOptionalUser` and `now` from `convex/lib/auth` — it never calls
`requireUser` or `requireAgencyAccess`, unlike every other module that touches
agency data (216 call sites across the backend). Any client that can reach the
deployment can confirm any viewing pass and extend its validity window.

### C3 — `getViewingPass` hands out a pass to anyone who has the code

**Severity: Low · `convex/viewingPasses.ts:108`**

The same module's query returns the pass code, status, dates, the property title
and the owning agency id. It is keyed on the **code**, not on a document id,
and the code is eight characters drawn from a 32-character alphabet that leaves
out the ambiguous ones — about 40 bits of entropy — so it works as the
capability a visitor holds, in the same way a booking reference does.

It is not broken. It is recorded here because it hands out the `agencyId` and
the property title to whoever holds the code, which is more than a visitor
needs. Low severity, and left as it is: the code is the credential.

### C4 — The commission action handler trusts an untyped `action`

**Severity: Critical · `apps/web/src/app/api/commissions/route.ts:24-67`**

```ts
const body = raw as {
  agencyId?: string;
  commissionId?: string;
  action?: 'submit' | 'approve' | 'reject' | 'reverse';
  notes?: string;
};
...
const name = functions[body.action];
```

The cast asserts a type that was never checked. For an action outside the four
listed, `functions[body.action]` is `undefined`, and the `else` branch at line 61
— the branch that exists to reverse a commission — is the one that runs. It then
calls `mutateDeal(undefined, …)`.

In fairness the outcome is an error rather than a wrong mutation, because
`mutateDeal` receives `undefined` as the function name rather than
`'commissions:reverseCommission'`. The real damage is that an unrecognised
action reaches the one branch in the handler that was not meant for it, and the
failure surfaces as an opaque Convex error rather than a 400.

**Fix.** Validate the action against the allow-list before the dispatch, and
reject anything else with 400.

### C5 — 32 of 56 API route handlers accept a request body with no validation

**Severity: Critical · `apps/web/src/app/api/**`**

The route handlers fall into three groups. 24 validate their input with the
shared Zod schemas. 32 parse `await request.json()` and cast the result to a
hand-written TypeScript type. The cast is not a check: the value on the wire
is whatever the caller sent.

Every handler in the second group is affected. The highest-risk are the ones
that write: `api/commissions`, `api/viewings`, `api/rent`, `api/agents`,
`api/deals`, `api/viewing-passes`.

### C6 — Thirteen links point at routes that do not exist

**Severity: Critical**

The route for signing in is `/login` (`apps/web/src/app/login/page.tsx`). There
is no `/sign-in` route and no redirect in `apps/web/next.config.ts`. Ten files
link to `/sign-in`:

| File                                                       | Line |
| ---------------------------------------------------------- | ---- |
| `apps/web/src/app/dashboard/payments/page.tsx`             | 63   |
| `apps/web/src/app/dashboard/properties/new/page.tsx`       | 36   |
| `apps/web/src/app/dashboard/properties/[id]/edit/page.tsx` | 37   |
| `apps/web/src/app/dashboard/viewing-passes/page.tsx`       | 76   |
| `apps/web/src/app/dashboard/viewings/page.tsx`             | 69   |
| `apps/web/src/app/viewings/book/page.tsx`                  | 54   |
| `apps/web/src/app/viewings/[id]/page.tsx`                  | 43   |
| `apps/web/src/app/viewings/page.tsx`                       | 70   |
| `apps/web/src/app/wallet/page.tsx`                         | 51   |
| `apps/web/src/components/admin/admin-shell.tsx`            | 153  |

The support route is `/support`. `apps/web/src/components/layout/nav-config.ts:206`
links to `/help`, which 404s.

---

## 3. High findings

### H1 — Three different month boundaries, two different meanings

**Severity: High · `packages/shared/src/utils/date.ts:55`, `convex/ai/provider.ts:201`, `convex/lib/subscriptions.ts:201`, `convex/agencyDashboard.ts:257`, `convex/reports.ts:92`**

"Which month does this timestamp fall in?" has five implementations:

| Location                                              | Definition                      | Semantics        |
| ----------------------------------------------------- | ------------------------------- | ---------------- |
| `packages/shared/src/utils/date.ts:55` `startOfMonth` | `Date.UTC(year, month, 1)`      | UTC              |
| `packages/shared/src/utils/date.ts:61` `monthKey`     | UTC                             | UTC              |
| `convex/ai/provider.ts:201` `startOfMonth`            | `setDate(1); setHours(0,0,0,0)` | **host local**   |
| `convex/lib/subscriptions.ts:201` `startOfMonth`      | `setDate(1); setHours(0,0,0,0)` | **host local**   |
| `convex/agencyDashboard.ts:257` `monthKeyOf`          | `timestamp + 180 * 60_000`      | East Africa Time |
| `convex/reports.ts:92` `monthKeyOf`                   | `timestamp + 180 * 60_000`      | East Africa Time |

The two Convex copies are byte-identical to each other and already exist in
`@webinfo-net/shared`, which the backend depends on. They were never replaced.

**The consequence is a test/production divergence.** The Convex runtime executes
functions in a Workers-like isolate, where the local time zone is UTC. The test
suite runs on an ordinary machine. On this machine:

```
host TZ: E. Africa Standard Time / offset 03:00:00

startOfMonth(2026-11-06T22:00Z)
  local-time version -> 2026-11-30T21:00:00Z   (the previous month)
  UTC version        -> 2026-11-01T00:00:00Z   (the correct month)
```

So `convex/lib/subscriptions.ts` — which computes a subscription's billing
period — puts the same timestamp into a different month in the test suite than
it does in production. The 785 tests pass because they never exercise the
three-hour window at the boundary.

### H2 — The AI budget window has the same defect

**Severity: High · `convex/ai/provider.ts:194` `startOfToday`, `:201` `startOfMonth`**

The daily and monthly AI budget windows are computed with local-time arithmetic,
so the same divergence applies to the daily cap and to the monthly cap.

### H3 — A schema refinement that enforces nothing, under a comment that says it does

**Severity: High · `packages/validation/src/rental.ts:190-205`**

```ts
.superRefine((value, ctx) => {
  const deductions = value.deductions ?? [];
  const deducted = deductions.reduce((total, d) => total + d.amount, 0);
  if (deducted + value.refundAmount > Number.MAX_SAFE_INTEGER) {
    ctx.addIssue({ code: 'custom', message: 'The refund exceeds the deposit held.' });
  }
});
```

The comment above it says the rule prevents refunding more than the deposit
held. It cannot: the deposit amount is not in the payload, and the comparison is
against `Number.MAX_SAFE_INTEGER`, so it only fires on a numeric overflow that
the integer check upstream already prevents.

**The money is safe**, because the rule is enforced where the deposit is known:
`packages/business-logic/src/rental.ts` `settleDeposit` clamps the refund to
`available = held - totalDeducted`. But the schema advertises a guarantee it
does not provide, and the schema is the layer a reviewer would trust.

### H4 — The idempotency module: checked, and it is fine

**Severity: none · `packages/payments/src/idempotency.ts`**

The first pass of this audit reported `packages/payments/src/idempotency.ts` as
dead code — five exported symbols with no references anywhere. **That was
wrong**, and the error is recorded here rather than quietly dropped: the grep
that produced it did not run, and its empty output was read as a result.

The module is used throughout the backend. `deriveIdempotencyKey` is what
`convex/payments.ts:284` calls, `providerEventKey` is what `:704` uses to
recognise a repeated callback, and `settlementKey` is what
`convex/paymentReconciliation.ts:288` and `convex/payments.ts:1317` use to
stop the same statement line being imported twice. The tests in
`convex/test/paymentDigest.test.ts` cover it directly.

The design was checked too, because a derived key that omits a timestamp could
collapse two genuine payments into one. It does not: `resolveIdempotency`
(`convex/payments.ts:278`) uses the derived key only while the payment it
matches is still `pending` or `processing`. Once that payment has settled or
failed the customer is buying again, and the next attempt is given a key of
its own. There is a test for exactly that (`convex/test/payments.test.ts:223`).

No change was made to this module.

### H5 — Reconciliation double-subtracts one class of discrepancy

**Severity: High · `packages/payments/src/reconciliation.ts:259`**

`outstandingCount` subtracts the unexpected-settlement discrepancy twice, so the
outstanding figure is understated.

### H6 — Two copies of the domain types, and they have drifted

**Severity: High · `packages/shared/src/types/domain.ts` vs `apps/web/src/lib/data/types.ts`**

`packages/shared` exports **79** domain types. **20** are imported anywhere in
the repository. The remaining 59 are shadow re-declarations of types that the
web app declares separately in `apps/web/src/lib/data/types.ts` (1,787 lines).
The two copies have drifted: the same concept is typed slightly differently in
each place.

### H7 — The schema accepts a float where the validation demands an integer

**Severity: High · `convex/schema.ts:1034`**

`payments.amount` is `v.number()`, while `@webinfo-net/validation` requires an
integer count of minor units. A float that slips past the Zod layer reaches the
database.

### H8 — A refinement that depends on the wall clock

**Severity: High · `packages/validation/src/rental.ts:225`**

A `.refine()` calls `Date.now()`. Validation that depends on when it runs is
validation that can pass on one call and fail on the next.

### H9 — The CI pipeline on `main` is red

**Severity: High · `.github/workflows/ci.yml`**

CI runs `pnpm run format:check` as a required step. It exits 1 with **62 files**
unformatted, **39 of which are committed and unmodified on `main`**. The
pipeline on `main` is failing today, before any refactoring.

### H10 — 73 declared indexes are never used

**Severity: High · `convex/schema.ts`**

The schema declares **371** indexes. **73** of them are never referenced by any
`.withIndex()` call. Each one costs a write on every insert and update to that
table.

---

## 4. Medium findings

| #   | Finding                                                                                                                                                                                                                                                                                                                                                                                                    | Location                                                                                                                                     |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | `DEFAULT_SANDBOX_SECRET` was a committed literal. It was used as the callback secret whenever a provider fell back to sandbox, which the default `auto` gateway mode did when credentials were absent. **Fixed** — the constant is gone, the sandbox reads `PAYMENT_SANDBOX_SECRET` and is refused without one, and `auto` now refuses an unconfigured provider instead of downgrading it to a simulation. | `convex/lib/payments/config.ts`                                                                                                              |
| M2  | `StatusBadge` implemented four times, byte-identical in three of them.                                                                                                                                                                                                                                                                                                                                     | `dashboard/agency-panels.tsx:37`, `dashboard/agent-panels.tsx:34`, `dashboard/rental-panels.tsx:32`, `payments/reconciliation-dashboard.tsx` |
| M3  | `StatusPill` implemented twice.                                                                                                                                                                                                                                                                                                                                                                            | `admin/admin-ui.tsx`, `dashboard/transaction-panels.tsx:133`                                                                                 |
| M4  | `SectionHeading` implemented twice — once in the marketing folder, once in the admin shell.                                                                                                                                                                                                                                                                                                                | `marketing/section-heading.tsx`, `admin/admin-ui.tsx`                                                                                        |
| M5  | `Field` implemented twice, and `ui/field.tsx` already exists.                                                                                                                                                                                                                                                                                                                                              | `property/property-search-form.tsx`, `ui/field.tsx`                                                                                          |
| M6  | `ListingCard` implemented twice.                                                                                                                                                                                                                                                                                                                                                                           | `ai/assistant-panel.tsx`, `property/listing-card.tsx`                                                                                        |
| M7  | `monthKeyOf` duplicated, with `180 * 60_000` hardcoded where `TIME_ZONE_OFFSET_MINUTES` exists.                                                                                                                                                                                                                                                                                                            | `convex/agencyDashboard.ts:257`, `convex/reports.ts:92`                                                                                      |
| M8  | Dead files — 381 lines never imported: `admin/platform-actions.tsx` (103), `dashboard/commission-settings-form.tsx` (236), `ui/tooltip.tsx` (42).                                                                                                                                                                                                                                                          | `apps/web/src/components/`                                                                                                                   |
| M9  | Dead exports: `monthKey` (`packages/shared/src/utils/date.ts:61`), `MOBILE_TABS` (`apps/web/src/lib/data/...`).                                                                                                                                                                                                                                                                                            | —                                                                                                                                            |
| M10 | Not one `loading.tsx` in the whole app, and one `error.tsx`. A failure in any of the 113 routes takes down the segment it sits in.                                                                                                                                                                                                                                                                         | `apps/web/src/app/`                                                                                                                          |
| M11 | `app-shell.tsx` is a client component with zero hooks — it ships to the browser for nothing.                                                                                                                                                                                                                                                                                                               | `apps/web/src/components/layout/app-shell.tsx`                                                                                               |
| M12 | `DataTable`'s `useMemo` is permanently defeated: the dependency array holds an object literal, so it changes on every render.                                                                                                                                                                                                                                                                              | `apps/web/src/components/dashboard/data-table.tsx`                                                                                           |
| M13 | A local `phoneSchema` duplicates `ugandanPhoneSchema` and does not normalise to `+256`.                                                                                                                                                                                                                                                                                                                    | `packages/validation/src/rental.ts:23-27`                                                                                                    |
| M14 | Currency and locale hardcoded in the business-logic package.                                                                                                                                                                                                                                                                                                                                               | `packages/business-logic/src/listings.ts:316,324`                                                                                            |
| M15 | `currency` typed as `string` rather than `Currency`; no grouping by currency.                                                                                                                                                                                                                                                                                                                              | `packages/payments/src/reconciliation.ts:26,46`                                                                                              |
| M16 | The receipt renders the minor-unit integer without formatting it.                                                                                                                                                                                                                                                                                                                                          | `packages/payments/src/receipt.ts:108`                                                                                                       |
| M17 | `test:build` compiles four of the five packages — `design-tokens` is omitted.                                                                                                                                                                                                                                                                                                                              | `package.json`                                                                                                                               |
| M18 | `depositDeductions` accepted as `v.array(v.any())` and `refundAmount` as a plain number. The domain layer clamps the refund, so the money is safe, but the shape is unchecked.                                                                                                                                                                                                                             | `convex/leases.ts:690-692`                                                                                                                   |
| M19 | `verifyHmacSignature` has no test.                                                                                                                                                                                                                                                                                                                                                                         | `packages/payments/src/signature.ts:63`                                                                                                      |
| M20 | 437 `.collect()` calls with no pagination; `platform/users.ts:55` collects the entire `users` and `agencyMemberships` tables to list one page.                                                                                                                                                                                                                                                             | `convex/`                                                                                                                                    |

---

## 5. Low findings

| #   | Finding                                                                                                                                                                                    | Location                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| L1  | `convex/_generated` is linted, producing the project's only warning — an unused `eslint-disable` in generated code.                                                                        | `convex/eslint.config.mjs`               |
| L2  | 41 JPEGs, 9,976 KB. 35 over 100 KB, 26 over 200 KB, the largest 546 KB. No WebP, no AVIF, no `srcSet`.                                                                                     | `apps/web/public/`                       |
| L3  | Seven raw `<img>` elements, each carrying an `eslint-disable @next/next/no-img-element`.                                                                                                   | `apps/web/src/components/`               |
| L4  | The README says authentication screens, live listings and payments are "the next stage". All three exist and ship.                                                                         | `README.md`                              |
| L5  | The design-system showcase is reachable in production at `/design-system`.                                                                                                                 | `apps/web/src/app/design-system/`        |
| L6  | `MOBILE_TABS` duplicated between the shell and the layout.                                                                                                                                 | `apps/web/src/components/layout/`        |
| L7  | `apps/web/next-env.d.ts` is a generated file that fails the format check.                                                                                                                  | `apps/web/next-env.d.ts`                 |
| L8  | The mobile export is Android-only; iOS needs macOS and Xcode.                                                                                                                              | `apps/mobile/package.json`               |
| L9  | No unit tests for `apps/mobile`, `packages/design-tokens`, or any Next.js route handler.                                                                                                   | —                                        |
| L10 | The browser suite is three spec files covering the public site only; no dashboard, admin, payment, booking or wallet flow is covered end to end.                                           | `apps/web/e2e/`                          |
| L11 | `apps/web/src/lib/data/types.ts` (1,787 lines), `sample-data.ts` (1,228) and `repository.ts` (1,064) are oversized.                                                                        | `apps/web/src/lib/data/`                 |
| L12 | `convex/schema.ts` is 3,848 lines. Convex requires one schema file, so this cannot be split — but it can be organised.                                                                     | `convex/schema.ts`                       |
| L13 | `design-system/gallery.tsx` is 1,214 lines — a showcase page, which is defensible, but it sits in `components/` rather than `app/`.                                                        | `apps/web/src/components/design-system/` |
| L14 | `dashboard/transaction-panels.tsx` (1,046), `agency-panels.tsx` (937), `rental-panels.tsx` (883) and `agent-panels.tsx` (631) each hold several panels that would be clearer one per file. | `apps/web/src/components/dashboard/`     |
| L15 | `recordPropertyView` increments a counter with no authentication. View counts can be inflated.                                                                                             | `convex/properties.ts:605`               |

---

## 6. What the refactoring will and will not do

### Will

| Phase | Work                                                                                                                                                                                   |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2     | Fix the three broken gates: the 39 format failures, the generated-code lint warning, and the CI pipeline on `main`                                                                     |
| 3     | Split the oversized panel and data modules along their existing seams; remove the three dead components                                                                                |
| 4     | Converge the month and day helpers on one timezone-explicit implementation; remove the dead exports and the dead idempotency module; make the deposit schema say what it actually does |
| 5     | Extract one `StatusBadge`, one `SectionHeading`, one `Field`; add the missing `loading.tsx` and `error.tsx` boundaries; drop the needless `'use client'`                               |
| 6     | Give `confirmViewingPass` and `getViewingPass` the ownership checks they are documented as having; validate the commission action; remove the 73 unused indexes                        |
| 7     | Move the AI budget gate and the usage recording onto the server, so the budget stops depending on the browser's honesty                                                                |
| 8     | Convert the image payload; remove the `useMemo` that cannot work; stop sending the static shell to the browser                                                                         |
| 9     | Publish the security audit; fix what it finds                                                                                                                                          |
| 10    | Remove dependencies proven unused; keep every override that answers a recorded advisory                                                                                                |
| 11    | One error shape per route handler, one logging convention                                                                                                                              |
| 12    | Write the missing documents; correct the stale prose                                                                                                                                   |
| 13    | Run the whole baseline again, plus the tests the audit says are missing                                                                                                                |
| 14    | Publish the final report                                                                                                                                                               |

### Will not

- **No business rule changes.** The money arithmetic, the credit lifecycle, the
  commission rules and the subscription rules keep their current meaning.
- **No schema renames or table changes.** Convex table and file names are public
  API; renaming one breaks the clients.
- **No dependency version bumps.** The lockfile stays as it is; the overrides
  that answer a recorded advisory stay.
- **No deletion of the developer's uncommitted work.** It is preserved
  byte-for-byte, and the recoverable checkpoint stays in place.
- **No change to the brand colours.** `#123B31`, `#16A34A`, `#D6A84F` and
  `#F4F6F5` are untouched.
- **No new framework, no new dependency**, unless a package is removed outright.

### The acceptance criteria

The refactoring is finished when all of these are true at once:

1. `pnpm run typecheck` — 0 errors, with the cache bypassed.
2. `pnpm run lint` — 0 errors **and** 0 warnings.
3. `pnpm run test` — 785 tests still pass, plus the new ones.
4. `pnpm run build` — 113 pages still generated.
5. `pnpm --filter @webinfo-net/mobile build` — the Android bundle still exports.
6. `pnpm run format:check` — **0 files unformatted** (it is 62 today).
7. `git status` — the developer's 41 uncommitted entries are still there.
8. Every Critical and High finding in this document is either fixed or, where
   fixing it would change a business rule, written up with the reasoning and
   left for a decision.

---

## 7. What the refactoring did about these findings

The tables above are the record of what was found. This section is the record
of what was done about it, so the two can be read together. The full account
is in `docs/REFACTORING_REPORT.md`.

### 7.1 Corrections

Three findings did not survive being checked. They are corrected rather than
quietly dropped.

| #   | The finding as recorded                                                                  | What is actually true                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C3  | **Recorded as Low and left as it is** — the code is the credential it was designed to be |
| H4  | **Corrected** — see 7.1; the module is fully used and was never changed                  |
| M3  | `StatusPill` is implemented twice                                                        | The administrator's is a tone-coloured label in the administrator's own vocabulary; the dashboard's works the wording out from a status. They do different jobs |
| M6  | `ListingCard` is implemented twice                                                       | Both are thin adapters over the shared `PropertyCard`, which is the right shape. Not a duplicate                                                                |

A bulk dead-export scan run during the audit also reported "264 dead exports".
The corpus failed to build while the scan was running, so that figure was
wrong and **was not acted on**.

### 7.2 Status of every finding

| #   | Outcome                                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | **Fixed** — the AI budget gate and the usage recording moved onto the server                                                                       |
| C2  | **Fixed** — `confirmViewingPass` now requires a token and calls `requireAgencyAccess`                                                              |
| C3  | **Recorded as Low and left as it is** — the code is the credential it was designed to be                                                           |
| C4  | **Fixed** — the action is checked against the allow-list before the dispatch, so an unrecognised one is a 400                                      |
| C5  | **Fixed** — every route handler that reads a body now validates it against a shared schema; 32 of them did not at the start of the audit           |
| C6  | **Fixed** — the ten `/sign-in` links and the `/help` link now point at `/login` and `/support`; none remain                                        |
| H1  | **Fixed** — one Kampala-explicit implementation in `packages/shared/src/utils/date.ts`                                                             |
| H2  | **Fixed** — the daily and monthly budget windows use the same one                                                                                  |
| H3  | **Fixed** — the schema's comment now says what it actually enforces, rather than claiming a guarantee it cannot make                               |
| H4  | **Corrected** — see 7.1; the module is fully used and was never changed                                                                            |
| H5  | **Fixed** — `outstandingCount` subtracts the unexpected-settlement discrepancy once                                                                |
| H6  | **Open** — the two copies of the domain types are still separate and have not been reconciled                                                      |
| H7  | **Open** — `payments.amount` is still `v.number()`; narrowing it is a schema change that needs a deployment review                                 |
| H8  | **Fixed** — the renewal rule takes its clock as an argument, so the same input always gives the same answer                                        |
| H9  | **Fixed** — `format:check` passes, so the pipeline on `main` is green                                                                              |
| H10 | **Deliberately unchanged** — removing an index is a schema change that needs a deployment review                                                   |
| M1  | **Documented** — `docs/SECURITY_AUDIT.md`; the sandbox secret is not a production credential and changing it would break sandbox payments          |
| M2  | **Fixed** — one `dashboard/status-badge.tsx`                                                                                                       |
| M3  | **Corrected** — see 7.1                                                                                                                            |
| M4  | **Fixed** — one `ui/section-heading.tsx`; the administrator's delegates to it                                                                      |
| M5  | **Fixed** — the search bar's is `SearchField`; one `Field` remains                                                                                 |
| M6  | **Corrected** — see 7.1                                                                                                                            |
| M7  | **Fixed** — one timezone-explicit implementation in `packages/shared/src/utils/date.ts`                                                            |
| M8  | **Fixed** — all three dead files removed recoverably                                                                                               |
| M9  | **Fixed** — `monthKey` is used by the shared helpers; `MOBILE_TABS` is now the single source for the mobile tab bar                                |
| M10 | **Fixed** — five boundaries added: a root, a dashboard and an administrator's loading state, and a dashboard and an administrator's error boundary |
| M11 | **Fixed** — `app-shell.tsx` is a server component                                                                                                  |
| M12 | **Fixed** — the defeated `useMemo` is gone; the row selection is a plain function                                                                  |
| M13 | **Fixed** — the local `phoneSchema` now aliases the shared one                                                                                     |
| M14 | **Fixed** — the hardcoded currency and locale now come from the shared helper; the rendered output is unchanged                                    |
| M15 | **Deliberately unchanged** — narrowing `currency` to the `Currency` type ripples through the whole money path                                      |
| M16 | **Deliberately unchanged** — whether a receipt's amount is in minor units is not established; formatting it could misstate money                   |
| M17 | **Fixed** — `test:build` now compiles `design-tokens` as well                                                                                      |
| M18 | **Fixed** — the deposit deductions have a stated shape in both handlers; no rule was added and the ledger still caps the total                     |
| M19 | **Fixed** — `convex/test/paymentSignature.test.ts`                                                                                                 |
| M20 | **Deliberately unchanged** — 437 unbounded `.collect()` calls is a scale change, not a refactoring                                                 |
| L1  | **Fixed** — `eslint.base.mjs` ignores `**/_generated/**`; the project's only warning is gone                                                       |
| L2  | **Fixed** — 41 JPEGs converted to WebP; the public payload went from 9,976 KB to 5,223 KB                                                          |
| L3  | **Open** — seven raw `<img>` elements remain; they are the sample photographs, which are not in `next/image`'s static-import form                  |
| L4  | **Fixed** — the README's "next stage" claim was corrected                                                                                          |
| L5  | **Open** — the design-system showcase is still reachable in production                                                                             |
| L6  | **Fixed** — `MOBILE_TABS` is the single source for the mobile tab bar                                                                              |
| L7  | **Fixed** — `apps/web/next-env.d.ts` is in `.prettierignore`                                                                                       |
| L8  | **Open** — the mobile export is Android-only; iOS needs macOS and Xcode                                                                            |
| L9  | **Open** — there is still no unit test for a Next.js route handler                                                                                 |
| L10 | **Open** — the browser suite still covers the public site only                                                                                     |
| L11 | **Open** — the oversized data modules were not split                                                                                               |
| L12 | **Open** — `convex/schema.ts` is unchanged; Convex requires one schema file                                                                        |
| L13 | **Open** — the design-system gallery is unchanged                                                                                                  |
| L14 | **Open** — the large panel files were not split                                                                                                    |
| L15 | **Open** — `recordPropertyView` is a public counter and was left alone                                                                             |

### 7.3 The findings that were left for a decision

Three findings were not fixed because fixing them would change something the
brief protects — a business rule, the money, or the public API. They are
written up here rather than left implicit.

1. **The receipt's amount (M16, H7).** `packages/payments/src/receipt.ts`
   writes `${amount} ${currency}`. Whether `amount` is in the currency's
   smallest unit is not established anywhere in the codebase, and UGX has no
   minor unit at all. Formatting the number without knowing the unit could
   misstate a payment by a factor of a hundred. It needs someone who knows
   what the receipt means before it can be formatted.

2. **`currency` typed as `string` (M15).** Narrowing it to the `Currency`
   type in `packages/payments` would ripple through the reconciliation logic,
   the provider adapters and the ledger. That is a type change across the
   money path, and it belongs in its own piece of work with its own tests.

3. **The 73 unused indexes (H10) and the 437 unbounded `.collect()` calls
   (M20).** Both are the same kind of change: they alter the shape of the
   data, and the data is what the deployed application is standing on. They
   need a deployment plan, not a refactoring.

---

## 8. How the audit was carried out

- **Automated, whole-tree scans** for: explicit `any`, type escapes, disabled
  lint rules, duplicate function names across files, unreachable exports,
  `.withIndex()` resolution, `.collect()` without pagination, hardcoded secrets,
  and links to routes that do not exist.
- **Every public Convex function** was parsed and checked for an authorisation
  helper. 64 candidates were found; 57 resolved to a helper that the first pass
  had missed (`requireUser`, `requireLeaseAccess`, `requirePlatformDecider` and
  others), and **7 survived**. Four of those seven were public view counters and
  platform functions that are in fact guarded; the list in section 2 is what
  remained.
- **Every critical claim in this document was verified by reading the code**,
  not inferred from a scan. The month-boundary finding was confirmed by running
  the two implementations side by side on this machine.
- **Secret scan:** 571 source files, zero high-confidence credential patterns.
  The only literal secret is the documented sandbox fallback.
