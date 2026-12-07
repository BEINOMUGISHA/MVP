# Testing

How the platform is tested, what the tests actually cover, and what they do
not.

---

## Running the suites

Every command is run from the repository root.

| Suite         | Command                                   | What it does                                                                            |
| ------------- | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| Unit tests    | `pnpm run test`                           | Builds the packages, then runs the Node test runner over the Convex and web test files. |
| Types         | `pnpm run typecheck`                      | Compiles every package with `--noEmit`.                                                 |
| Lint          | `pnpm run lint`                           | ESLint over every package.                                                              |
| Format        | `pnpm run format:check`                   | Prettier over the whole repository.                                                     |
| Web build     | `pnpm --filter @webinfo-net/web build`    | The Next.js production build.                                                           |
| Mobile build  | `pnpm --filter @webinfo-net/mobile build` | `expo export --platform android`.                                                       |
| Browser tests | `pnpm --filter @webinfo-net/web test:e2e` | Playwright, against a running site.                                                     |

`pnpm run test` runs `pnpm run test:build` first, which compiles the shared
packages to `.d.ts` — the tests import the packages the way the apps do, so
they run against what is actually shipped.

### The commands do not all work the same way

Turborepo caches on a hash of the inputs, so a repeated run can be a cache
hit rather than a fresh run. That is sound — turbo does not replay a success
for inputs it has not seen — but when you want to be certain, ask for the
work to be done:

```
pnpm exec turbo run typecheck --force
pnpm exec turbo run lint --force
```

> On a machine whose PowerShell execution policy blocks `pnpm.ps1`, run every
> pnpm command as `pnpm.cmd`. Plain `pnpm` produces **no output and no exit
> code**, which reads as a pass and is not one.

---

## The unit suite

**787 tests in 24 files, all passing.**

| Where           | Files | Lines   | What runs                                                              |
| --------------- | ----- | ------- | ---------------------------------------------------------------------- |
| `convex/test`   | 23    | ~15,300 | The backend, against an in-memory database built from the real schema. |
| `apps/web/test` | 1     | 172     | The web layer's own helpers.                                           |

The backend tests are the bulk of them, and they are not mocks. The harness in
`convex/test/harness.ts` is a small Convex runtime:

- **Every write is validated against the table's own Convex validator.** A
  document the deployed database would reject is rejected in the test too.
- **Every index scan uses the index definitions from the schema.** A query
  that names an index the schema does not declare fails in the test as it
  would in production.
- **A handler runs inside a transaction.** If it throws, nothing it wrote is
  kept. If something it read changed while it ran, the transaction is
  abandoned and the handler runs again — which is how two customers booking
  the last credit at the same moment are kept consistent.

The clock is stubbable: `setTestClock(moment)` from `convex/lib/session.ts`
holds time still, so the rent, lease and subscription rules are tested against
a fixed moment rather than against a clock that moves while the test runs.

The fixtures in `convex/test/fixtures.ts` build a world with two agencies, an
owner, an agent and a manager in each, a property under each, and the plan
that every agency is on. `createSecurityWorld()` is the one the tenancy and
platform tests use.

### Writing a test

```ts
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { setTestClock } from '../lib/auth.js';

import { confirmViewing } from '../viewings.js';

import { createSecurityWorld, SUBJECTS } from './fixtures.js';
import { invoke } from './harness.js';

describe('confirming a viewing', () => {
  test('the agent confirms it', async () => {
    const world = createSecurityWorld();
    setTestClock(1_700_000_000_000);

    world.store.signIn(SUBJECTS.agencyAAgent);

    await invoke(confirmViewing, world.ctx, { bookingId: world.bookingA });
  });
});
```

Three things to keep in mind:

- `invoke(fn, ctx, args)` validates the arguments against the function's own
  argument validator before the handler runs, so a malformed call fails the
  same way it would against a deployment.
- `setTestClock(null)` puts the clock back. Use `beforeEach`/`afterEach`.
- A test that needs a different world builds one. A world is cheap.

---

## What is covered

| Area                  | Covered                                                                                            |
| --------------------- | -------------------------------------------------------------------------------------------------- |
| The schema            | Every write is checked against the real validators.                                                |
| The tenant boundary   | `requireAgencyAccess` — a caller from another agency is refused before a single document is read.  |
| The platform boundary | `requirePlatformDecider` — an ordinary agent cannot decide a platform decision.                    |
| Money                 | Integer minor units throughout; the deposit ledger; the payment state machine; the reconciliation. |
| Idempotency           | A repeated request is one payment; a customer can buy again once the first has settled.            |
| The credit engine     | Two customers cannot book the last credit at the same moment.                                      |
| The assistant         | The answer composed from the records stands unless the model's answer holds up against them.       |
| The session           | Password hashing, sign-in, sign-out, revocation, rate limiting.                                    |

---

## What is not covered

This is the honest list. None of it was introduced by the refactoring.

| Gap                                  | Detail                                                                                                                                      |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/mobile`                        | No unit tests at all. The mobile app is 25 files and has none.                                                                              |
| `packages/design-tokens`             | No unit tests. It is a set of constants.                                                                                                    |
| The Next.js route handlers           | **No tests.** `apps/web/src/app/api/**` is exercised only by the browser suite, and the browser suite does not reach it.                    |
| The browser suite                    | Three spec files, 256 lines, covering the public site only. **No dashboard, admin, payment, booking or wallet flow is covered end to end.** |
| `packages/payments/src/signature.ts` | `verifyHmacSignature` has no test of its own. It is exercised through the callback tests, but the function itself is not pinned.            |
| The mobile bundle                    | The export is Android-only. iOS needs macOS with Xcode, so it is not built in CI.                                                           |

The gap that matters most is the third one. The route handlers are where a
request from the browser becomes a write, and they are the layer where a
schema is applied. The handlers that validate their input are also the
handlers that are worth testing.

---

## The time-zone rule

The platform is Ugandan: **Africa/Kampala, UTC+3, no daylight saving.**

A "day" and a "month" are Kampala ones. Timestamps are stored as Unix
milliseconds in UTC; the boundaries are computed with an explicit offset,
never from the machine's own time zone.

```ts
// Right — the boundary does not depend on where the code is running.
import { startOfDay, startOfMonth, monthKey } from '@webinfo-net/shared';

const monthStart = startOfMonth(timestamp);
const label = monthKey(timestamp);
```

```ts
// Wrong — the answer depends on the host, and the host is not the same in
// the test suite as it is on the Convex runtime.
const date = new Date(timestamp);
date.setHours(0, 0, 0, 0);
```

Two rules follow from that:

1. **Never call `setHours`, `setDate` or `getDate` in server code.** They
   read the machine's time zone.
2. **Never read the system clock inside a validation rule.** A rule that
   depends on when it runs passes on one call and fails on the next, and
   cannot be tested. Pass the moment in instead — the `proposeRenewalSchema`
   takes a `now` for exactly this reason.

---

## The browser suite

`apps/web/e2e` holds three specs: `public-browsing.spec.ts`,
`responsive.spec.ts` and `performance.spec.ts`. Playwright is configured in
`apps/web/playwright.config.ts`; `tools/e2e/prepare.mjs` prepares the run.

```bash
pnpm --filter @webinfo-net/web test:e2e          # headless
pnpm --filter @webinfo-net/web test:e2e:ui       # with the inspector
pnpm --filter @webinfo-net/web test:performance  # the performance spec alone
```

The suite needs the site running (`pnpm --filter @webinfo-net/web dev`) and
`E2E_BASE_URL` set to point at it.

---

## Before a release

The gates the CI runs, in order:

```
pnpm run format:check
pnpm run typecheck
pnpm run lint
pnpm run test
pnpm run build
```

All five must pass. See
[`docs/operations/production-checklist.md`](./operations/production-checklist.md)
for the rest of the release process.
