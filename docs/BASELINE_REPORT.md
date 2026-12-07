# Baseline report

**Project:** WEB INFO-NET — property agency and management
**Scope:** the state of the codebase at the moment the refactoring began
**Recorded:** 2026-12-06

This report is the reference point for every later change. Anything recorded here
as broken was broken **before** the refactoring started, and nothing recorded here
may be attributed to the refactoring.

---

## 1. The starting point

### 1.1 Repository state

| Property                            | Value                                                          |
| ----------------------------------- | -------------------------------------------------------------- |
| Branch at start                     | `main` (tracking `origin/main`)                                |
| Commit at start                     | `cc76a47` — _chore(tools): add the backup and restore scripts_ |
| Branch created for the refactoring  | `refactor/codebase-cleanup` (from `cc76a47`)                   |
| Uncommitted changes found           | **41 entries** — 12 modified, 29 untracked                     |
| Working tree during the refactoring | **not reset, not stashed, not discarded**                      |

The 41 uncommitted entries are the developer's in-flight work: Sentry and Vercel
instrumentation, the Playwright browser suite, the mobile store assets, the
deployment tooling and the production checklist. Every one of them is still in the
working tree at the end of the refactoring.

### 1.2 The recoverable checkpoint

Before a single file was touched, the whole working tree — including the
developer's uncommitted work — was captured in a commit object without altering
the working tree:

```
git stash create "pre-refactor checkpoint 20261206-220659"
git stash store  -m "pre-refactor checkpoint 20261206-220659" c951614
```

|                   |                                                      |
| ----------------- | ---------------------------------------------------- |
| Checkpoint commit | `c951614c8b005aea865ef128e98276381f0557db`           |
| Stored as         | `stash@{1}: pre-refactor checkpoint 20261206-220659` |

`git stash create` records the tree without checking anything out, so the
checkpoint and the live working tree never diverged.

**Restore it by its commit, not by its index.** A stash index is a position
in a list, not a name: storing the second checkpoint moved this one from
`stash@{0}` to `stash@{1}`. The commit is the durable identifier.

```
git stash apply c951614c8b005aea865ef128e98276381f0557db
```

The full-fidelity checkpoint, which also holds the 29 untracked files, is
`d28976960ca7b2463044037582f051249cf02a9e` — currently `stash@{0}`.

### 1.3 Toolchain

| Tool       | Version          | Notes                                                                                              |
| ---------- | ---------------- | -------------------------------------------------------------------------------------------------- |
| Node.js    | v22.19.0         | satisfies `engines.node >= 20.19.0`                                                                |
| pnpm       | 12.25.1          | matches `packageManager` exactly                                                                   |
| Git        | 2.51.0.windows.1 |                                                                                                    |
| TypeScript | 5.9.3            | `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `noUnusedLocals`, `noUnusedParameters` |
| Turborepo  | 2.11.13          |                                                                                                    |
| ESLint     | 9.39.5           | flat config, `typescript-eslint` 8.74.0                                                            |
| Prettier   | 3.10.1           |                                                                                                    |

### 1.4 Size of the codebase

| Workspace      | Source files | Lines   |
| -------------- | ------------ | ------- |
| `apps/web/src` | 267          | ~47,800 |
| `convex`       | 107          | ~53,900 |
| `packages`     | 71           | ~16,600 |
| `apps/mobile`  | 25           | ~1,800  |

Roughly **120,000 lines** of first-party code. The mobile application is a thin
client by design — it holds 25 source files against the web app's 267.

---

## 2. The baseline commands

Every command was run from the repository root on the refactoring branch, with
the developer's uncommitted work still in place. The result column is the real
process exit code.

| #   | Command                                       | Exit  | Result                                                                         |
| --- | --------------------------------------------- | ----- | ------------------------------------------------------------------------------ |
| 1   | `pnpm install --prefer-offline`               | **0** | `Already up to date` — the lockfile matches the installed tree                 |
| 2   | `pnpm run test:build`                         | **0** | `shared`, `validation`, `business-logic` and `payments` all compile to `.d.ts` |
| 3   | `pnpm run typecheck`                          | **0** | 13 of 13 Turborepo tasks successful                                            |
| 4   | `turbo run typecheck --force`                 | **0** | the same result with the cache bypassed — no cached result was hiding an error |
| 5   | `pnpm run lint`                               | **0** | 13 of 13 tasks successful, **1 warning** (see 3.1)                             |
| 6   | `turbo run lint --force`                      | **0** | the same result with the cache bypassed                                        |
| 7   | `pnpm run test`                               | **0** | **785 passing, 0 failing**, 154 suites, 52.5 s (see 3.2)                       |
| 8   | `pnpm --filter @webinfo-net/web build`        | **0** | 113 static pages generated, 102 s to compile, 27.6 s of TypeScript             |
| 9   | `pnpm --filter @webinfo-net/mobile typecheck` | **0** | clean                                                                          |
| 10  | `pnpm --filter @webinfo-net/mobile build`     | **0** | Android Hermes bundle, 4.4 MB, exported to `apps/mobile/dist`                  |
| 11  | `pnpm run format:check`                       | **1** | **62 files are not Prettier-formatted** (see 3.3)                              |

Steps 4 and 6 exist because Turborepo caches on a hash of the inputs. A cache
hit is valid evidence, but it is second-hand. Both were re-run with `--force`
so the baseline rests on a compile that actually happened.

### 2.1 A note on how the commands were run

On this machine the PowerShell execution policy blocks `pnpm.ps1`, so every
command was invoked through `pnpm.cmd`. The first attempt used `pnpm` directly
and produced empty output and empty exit codes — a silent no-op that looked
like a pass. The numbers above come from the `cmd`-invoked runs, where the exit
codes are real.

---

## 3. The failures that were already there

### 3.1 One ESLint warning — in generated code

```
convex/_generated/api.js
  1:1  warning  Unused eslint-disable directive (no problems were reported)
```

`convex/_generated/` is written by the Convex CLI and is gitignored. It is
being linted anyway, and it carries an `eslint-disable` that no longer applies.
**Zero ESLint errors.** The warning is noise from generated code and should be
removed by excluding the directory from the lint glob — it says nothing about
hand-written code.

### 3.2 The test suite is green

| Measure                    | Value     |
| -------------------------- | --------- |
| Tests                      | **785**   |
| Passing                    | **785**   |
| Failing                    | **0**     |
| Cancelled / skipped / todo | 0 / 0 / 0 |
| Suites                     | 154       |
| Duration                   | 52.5 s    |

23 test files:

| Area            | Files | Lines   |
| --------------- | ----- | ------- |
| `convex/test`   | 22    | ~15,300 |
| `apps/web/test` | 1     | 172     |

The Convex suite runs against an in-memory runtime built from the real schema,
so every write is checked by the schema's own validators and every index scan
uses a declared index.

### 3.3 Prettier is not enforced — and CI is red because of it

`pnpm run format:check` exits **1** with **62 files** unformatted. This is the
one genuinely broken gate in the project, and it is broken on `main`, not
because of the refactoring.

The CI workflow at `.github/workflows/ci.yml` runs `pnpm run format:check` as a
required step. Since the check fails, **the CI pipeline on `main` is currently
failing.**

Breaking those 62 files down by Git state is what separates "pre-existing" from
"in flight":

| State                              | Files  | Meaning                        |
| ---------------------------------- | ------ | ------------------------------ |
| Committed and unmodified on `main` | **39** | These are what break CI today  |
| Modified in the working tree       | 2      | The developer's in-flight work |
| Untracked                          | 18     | The developer's in-flight work |

The 39 committed files are the ones that must be fixed for CI to go green. The
21 in-flight files belong to the developer and were deliberately left byte-for-byte
untouched so that the in-progress work is not disturbed.

### 3.4 No test coverage outside the backend

There are no unit tests for `apps/mobile`, `packages/design-tokens`, or for the
Next.js route handlers in `apps/web/src/app/api/**`. The browser suite
(`apps/web/e2e`) is three spec files — `public-browsing.spec.ts`,
`responsive.spec.ts` and `performance.spec.ts`, 256 lines in total — and covers
the public site only. No dashboard, admin, payment, booking or wallet flow is
covered end to end.

This is not a regression introduced by the refactoring. It is the state the
project was handed over in, and it is recorded here so the regression phase at
the end can be compared against it honestly.

---

## 4. The build, in numbers

### 4.1 Web application

| Measure              | Value                                       |
| -------------------- | ------------------------------------------- |
| Routes               | 113 pages generated (73 dynamic, 40 static) |
| Compile time         | 102 s                                       |
| TypeScript phase     | 27.6 s                                      |
| Static generation    | 6.4 s across 3 workers                      |
| Largest client chunk | 374 KB                                      |
| Second largest       | 168 KB                                      |
| Third largest        | 162 KB                                      |
| Total static output  | 2,023 KB                                    |
| Server output        | 47,763 KB                                   |

### 4.2 Mobile application

| Measure        | Value                                                                                  |
| -------------- | -------------------------------------------------------------------------------------- |
| Platform built | Android (`expo export --platform android`)                                             |
| Hermes bundle  | 4.4 MB                                                                                 |
| iOS            | **not built** — the export is Android-only, and iOS needs macOS with Xcode             |
| Screens        | 11 routes across `(tabs)`, `property/[id]`, `viewings/[id]`, `book-viewing`, `tenancy` |

### 4.3 Static assets

`apps/web/public` holds **48 files totalling 9,976 KB**, 41 of them JPEG:

| Measure              | Value                                                      |
| -------------------- | ---------------------------------------------------------- |
| Images over 100 KB   | 35                                                         |
| Images over 200 KB   | 26                                                         |
| Largest single file  | 546 KB (`images/hero/hero-01.jpg`)                         |
| `next/image` imports | 10 files, 17 `<Image>` usages                              |
| Raw `<img>` usages   | 7, each with an `eslint-disable @next/next/no-img-element` |

Every photograph in the project is a baseline JPEG served at its original size.
There is no WebP or AVIF variant, no responsive `srcSet`, and no resizing.

---

## 5. The baseline, stated plainly

**The project was handed over in good health.**

- The types compile cleanly, with no cache and with the cache.
- The lint is clean — no errors, one warning about generated code.
- All 785 tests pass.
- The web application builds and generates all 113 pages.
- The mobile application type-checks and exports an Android bundle.
- There is not a single explicit `any` in the 120,000 lines of first-party code.

**Exactly three things were broken when the refactoring began:**

| #   | Issue                                                                                      | Severity | Fix                                                          |
| --- | ------------------------------------------------------------------------------------------ | -------- | ------------------------------------------------------------ |
| 1   | 39 committed files fail `pnpm run format:check`, which makes the CI pipeline on `main` red | **High** | Format them; the pipeline goes green                         |
| 2   | `convex/_generated/` is linted, producing one spurious warning                             | Low      | Exclude the directory from the lint glob                     |
| 3   | 21 further files fail the format check as part of the developer's in-flight work           | Low      | Left untouched by the refactoring; flagged for the developer |

**Everything else the audit found is an improvement opportunity, not a
regression.** The refactoring that follows therefore holds a high bar: no change
may make any number in this report worse, and the type, lint, test and build
results in section 2 are the acceptance criteria for the end of the work.
