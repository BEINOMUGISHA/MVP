# Test environment — WEB INFO-NET

**Date:** 2026-12-10  
**Audited at:** commit `42770d2` on `qa/2026-12-10-system-qa`  
**Machine:** Windows 10 (18362), Node 22.19.0, pnpm 12.25.1, 4 logical cores, 3.8 GB RAM

---

## 1. What was used, and what was not

| Layer              | What was used                                                                                                                          | Why it is safe                                                                                                                                                                                            |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend logic      | The real Convex handlers, against the real schema, in the project's own in-memory Convex runtime (`convex/test/harness.ts`)            | Every write is checked against the table's own validator and every index scan uses the schema's indexes, so a query the deployed database would refuse is refused here too. No deployment was written to. |
| Web application    | A production Next.js build, served on `localhost:3000` with **no backend attached** (`NEXT_PUBLIC_CONVEX_URL` set to the empty string) | The site serves its own fixtures. The same records every run, no network, no account, no money.                                                                                                           |
| Browser            | Playwright 1.65.2 driving the Chromium build already on the machine                                                                    | The browser is the product's own browser.                                                                                                                                                                 |
| Mobile application | The Expo export for Android and iOS, and the mobile unit suite                                                                         | No emulator and no device: `adb` and `java` are not installed on this machine, and iOS needs macOS. See §5.                                                                                               |
| Live deployment    | Read-only probes of `https://necessary-panther-721.convex.cloud`                                                                       | Every call was a query with no arguments that any visitor may make. No account was created, no record written, no payment initiated.                                                                      |

**No real money moved. No customer was contacted. No production record was created, changed or deleted.**

---

## 2. The isolated environment

### 2.1 The backend

The backend was tested through `convex/test/harness.ts`, which the project already
shipped. It is not a mock:

- every write is validated against the table's own Convex validator, so a document
  the deployed database would reject is rejected in the test too;
- every index scan uses the index definitions from `convex/schema.ts`, so a query
  that names an index the schema does not declare fails in the test as it would
  in production;
- a handler runs inside a transaction: a throw keeps nothing it wrote, and a
  conflict re-runs it, which is how two customers booking the last credit at
  the same moment are kept consistent;
- the clock is stubbable, so rent, lease and subscription rules are tested against
  a fixed moment rather than a clock that moves during the run.

The fixtures in `convex/test/fixtures.ts` build two agencies with every role in
each, platform staff, a buyer and a tenant — the world the tenant-isolation and
role-matrix tests run against.

### 2.2 The web application

The site under test is a **production build**:

```
pnpm --filter @webinfo-net/web build
NEXT_PUBLIC_CONVEX_URL='' NEXT_PUBLIC_APP_URL=http://localhost:3000 \
  pnpm --filter @webinfo-net/web exec next start --port 3000
```

The empty string matters twice over. Next.js reads `.env.local` only for variables
that are not already in the environment, so an empty string survives the build —
and an empty string is exactly what tells the site that it has no backend and
should serve its fixtures. `next start` loads `.env.local` again at run time, so
the variable is set for the server as well as for the build.

### 2.3 The browser suite

The QA suite lives in `apps/web/e2e/qa/` and runs against that server:

```
E2E_BASE_URL=http://localhost:3000 \
  pnpm --filter @webinfo-net/web exec playwright test --config=playwright.qa.config.ts
```

| Project      | Viewport   |
| ------------ | ---------- |
| `qa-desktop` | 1440 × 900 |
| `qa-tablet`  | 820 × 1180 |
| `qa-mobile`  | Pixel 7    |

The suite is run in seven pieces — the three route projects, the API surface, the
link check, the responsive check and the crawl — and the pieces are gathered
into one summary. The pieces are the same suite; they are split only so that
each run fits inside the limit the machine places on a background command.

```
node tools/qa/run-browser-suite.mjs
```

### 2.4 The test data

The site runs on its own fixtures — a thousand invented properties, four
agencies and their agents. Every page that shows data says so, plainly, so a
reviewer is never in doubt about what they are looking at.

The backend fixtures are built per test, so a test starts from an empty world and
the data it writes is its own. Nothing a test writes reaches another test, and
nothing a test writes reaches a developer.

---

## 3. The commands

Every command is run from the repository root.

| Suite        | Command                                                                                | What it does                                                                                  |
| ------------ | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Format       | `pnpm run format:check`                                                                | Prettier over the whole repository                                                            |
| Types        | `pnpm run typecheck`                                                                   | `tsc --noEmit` over every package                                                             |
| Lint         | `pnpm run lint`                                                                        | ESLint over every package                                                                     |
| Unit         | `pnpm run test`                                                                        | Builds the packages, then the Node test runner over the Convex, web, mobile and backup suites |
| Build        | `pnpm run build`                                                                       | The Next.js production build and the Expo export                                              |
| Browser      | `pnpm --filter @webinfo-net/web test:e2e`                                              | Playwright against the product's own specs                                                    |
| QA browser   | `pnpm --filter @webinfo-net/web exec playwright test --config=playwright.qa.config.ts` | Playwright against the QA department's specs                                                  |
| Forced types | `pnpm exec turbo run typecheck --force`                                                | A real compile, not a replay from the cache                                                   |
| Forced lint  | `pnpm exec turbo run lint --force`                                                     | A real lint, not a replay from the cache                                                      |

> On a machine whose PowerShell execution policy blocks `pnpm.ps1`, run every
> pnpm command as `pnpm.cmd`. Plain `pnpm` produces **no output and no exit
> code**, which reads as a pass and is not one.

Turborepo caches on a hash of its inputs, so a repeated gate may be a cache hit
rather than a fresh run. The gates that decide this report were run with
`--force`, so they are real compiles.

---

## 4. The live deployment, read only

`https://necessary-panther-721.convex.cloud` was probed with `tools/qa/probe-deployment.mjs`
and `tools/qa/probe-providers.mjs`. Both issue a query with no arguments that any
visitor may make. Neither writes.

What the probe found is recorded in [`FINAL_QA_REPORT.md`](./FINAL_QA_REPORT.md) §8.

---

## 5. What could not be tested here, and why

| Area                                   | Status         | Reason                                                                                                                                                                                                                                                         |
| -------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android on a device or emulator        | **NOT TESTED** | `adb` and `java` are not installed on this machine, and no device is attached                                                                                                                                                                                  |
| iOS on a simulator or device           | **NOT TESTED** | iOS needs macOS with Xcode; this machine is Windows                                                                                                                                                                                                            |
| iOS bundle                             | **PASS**       | `expo export --platform ios` produces a 5.6 MB Hermes bundle. A bundle is not a device: it is not launched, not installed and not interacted with                                                                                                              |
| Android bundle                         | **PASS**       | `expo export --platform android` produces a 5.6 MB Hermes bundle. Not a device                                                                                                                                                                                 |
| A live payment provider                | **NOT TESTED** | No provider credentials are configured. The platform's own sandbox gateway was exercised instead, through the backend suite                                                                                                                                    |
| Google Maps                            | **NOT TESTED** | No API key is configured, so the map falls back to a link                                                                                                                                                                                                      |
| The AI assistants against a real model | **PARTIAL**    | The budget, the authorisation and the grounding of the answer are tested against the records; the wording depends on a provider that is not configured                                                                                                         |
| Signed-in journeys in a browser        | **BLOCKED**    | A signed-in browser journey needs a backend and a seeded account. Signing up on the live deployment would write to somebody's production data, which the brief forbids. The signed-in behaviour is covered at the function level instead, where the rules live |

---

## 6. The Git checkpoint

The brief asks for the developer's work to be preserved and a checkpoint taken
before any defect is fixed. The working tree held 98 changed and untracked files.

```
git checkout -b qa/2026-12-10-system-qa
git add -A
git commit -m "chore(qa): checkpoint the working tree before the system-wide QA pass"
```

|                   |                                                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| Checkpoint commit | `42770d24032cca7c4f398fdc3231f47a26262b31`                                                                        |
| Branch            | `qa/2026-12-10-system-qa`                                                                                         |
| Files preserved   | 98 — every modified and every untracked file, including the mobile motion components, the fonts and the new hooks |

Nothing was stashed, reset or discarded. The checkpoint is a commit on a branch,
so the developer's work is recoverable whether the branch is kept or deleted.

### 6.1 Two local copies that have to be removed by hand

To read the brief this pass was given, two files were copied out of the
desktop application's own session state: `docs/QA/.snapshot.jsonl` and
`docs/QA/.brief.txt`. They are not part of this project. The machine's safety
policy does not allow the QA pass to delete them, so they have been added to
`.gitignore` and **have to be removed by hand**.

The same applies to `tools/qa/find-brief.mjs`, the one-off script that copied
them out, and to `docs/QA/.qa-results.json`, the intermediate Playwright file
that the per-piece files are copied from.

---

## 7. The tools this pass added

| Tool                                  | What it does                                                             |
| ------------------------------------- | ------------------------------------------------------------------------ |
| `tools/qa/extract-inventory.mjs`      | Counts the routes, the screens, the functions, the roles and the tables  |
| `tools/qa/extract-api.mjs`            | Reads every route handler and records the methods it answers             |
| `tools/qa/extract-permissions.mjs`    | Reads the guard out of every handler and maps it to a permission         |
| `tools/qa/analyse-crawl.mjs`          | Turns the browser crawl into findings                                    |
| `tools/qa/probe-deployment.mjs`       | Probes the live deployment, read only                                    |
| `tools/qa/probe-all-api.mjs`          | Calls every route handler and records what it answered                   |
| `tools/qa/build-inventory-report.mjs` | Writes the feature inventory from those records                          |
| `tools/qa/run-gates.ps1`              | Runs the five gates and records the result of each                       |
| `tools/qa/run-browser-suite.mjs`      | Runs the QA browser suite in pieces, each within the machine's limit     |
| `tools/qa/run-final-gates.mjs`        | Runs the five gates and writes each result into `.gates-final.json`      |
| `tools/qa/probe-performance.mjs`      | Measures load, paint, layout shift, JavaScript weight and API latency    |
| `tools/qa/build-final-report.mjs`     | Writes the final report from the evidence, so no figure is typed by hand |
| `tools/qa/slim-playwright-json.mjs`   | Strips the base64 screenshots out of the Playwright result files         |
