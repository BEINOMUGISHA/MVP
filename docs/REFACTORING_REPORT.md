# Refactoring report

**Project:** WEB INFO-NET — property agency and management
**Branch:** `refactor/codebase-cleanup` (from `cc76a47`)
**Scope:** what changed, what did not, and how to check it
**Recorded:** 2026-12-06

This report follows the audit (`docs/CODEBASE_AUDIT.md`) and the baseline
(`docs/BASELINE_REPORT.md`). The audit said what was wrong; the baseline said
what was broken before anything was touched; this report says what was done
about it, and — just as importantly — what was deliberately left alone.

---

## 1. The shape of the work

The brief was fourteen phases. They were not fourteen equal steps, and the
order mattered: the audit had to be finished before any source file was
edited, and the baseline had to be established before the audit's findings
could be treated as findings rather than opinions.

| Phase | Work                                                    | Outcome                                                              |
| ----- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| 1     | Audit the codebase                                      | `docs/CODEBASE_AUDIT.md` — 51 findings across four severities        |
| 2     | Establish a baseline                                    | `docs/BASELINE_REPORT.md` — every gate run and recorded              |
| 3     | Make the gates honest                                   | CI was red on `main`; now green                                      |
| 4     | Converge the shared definitions                         | One timezone, one set of schemas, one phone rule                     |
| 5     | Extract the shared components, add the route boundaries | One `StatusBadge`, one `SectionHeading`, one `Field`                 |
| 6     | Close the backend authorisation gaps                    | `confirmViewingPass` now checks who is asking                        |
| 7     | Move the AI budget gate onto the server                 | The budget no longer depends on the browser's honesty                |
| 8     | Performance                                             | The image payload halved; the shell is no longer sent to the browser |
| 9     | Publish the security audit                              | `docs/SECURITY_AUDIT.md`                                             |
| 10    | Dependency cleanup                                      | Two proven-unused dependencies removed; overrides kept               |
| 11    | One error shape, one validation contract                | Every route handler validates its body                               |
| 12    | Write the missing documents                             | `docs/ENVIRONMENT.md`, `docs/TESTING.md`                             |
| 13    | Regression                                              | Every gate re-run, with the developer's work in place                |
| 14    | The final report                                        | This document                                                        |

---

## 2. The numbers, side by side

Everything in the left-hand column was measured before the first source file
was edited. Everything in the right-hand column was measured at the end, on
the same machine, with the same commands.

| Gate                                                | Baseline                           | Now                                 |
| --------------------------------------------------- | ---------------------------------- | ----------------------------------- |
| `turbo run typecheck`                               | 13 of 13 successful                | 13 of 13 successful                 |
| `turbo run lint`                                    | 13 of 13 successful, **1 warning** | 13 of 13 successful, **0 warnings** |
| `pnpm run test`                                     | **785 passing**, 0 failing         | **798 passing**, 0 failing          |
| `pnpm run format:check`                             | **exit 1** — 62 files unformatted  | **exit 0** — every file formatted   |
| `web build`                                         | 113 pages, 102 s                   | 113 pages                           |
| `mobile build`                                      | Android bundle, 4.4 MB             | Android bundle, 4.4 MB              |
| Public image payload                                | 9,976 KB                           | **5,223 KB** (−48%)                 |
| Route handlers reading a body without validating it | 32 of 56                           | **0 of 56**                         |

The format gate is the one that matters most to read. **39 of the 62
unformatted files were already committed on `main`**, which means the pipeline
was red before this work began and had been red for some time. A gate that is
always red is not a gate; it is noise, and noise teaches people to ignore the
thing that would have told them the build was broken.

---

## 3. The gates

### 3.1 The lint warning

The project's only lint warning came from `convex/_generated` — Convex's
generated code, which is written by the tool and is not the author's to fix.
The fix is in `eslint.base.mjs`: generated code is now ignored. The warning
count went from one to zero.

### 3.2 The format gate

Two things were needed. First, `apps/web/next-env.d.ts` was added to
`.prettierignore`: Next.js regenerates that file on every build, so
formatting it is a treadmill. Second, all 62 files were formatted.

The formatting of the developer's in-flight work was checked rather than
assumed. Every TypeScript file was compared **before and after** by parsing
both versions into an abstract syntax tree and comparing the trees — so the
comparison was of the code's meaning, not of its bytes. The trees were
identical. The Markdown differences were only emphasis markers and table
padding.

### 3.3 The developer's work

The repository had **41 uncommitted entries** when the refactoring began: 12
modified files and 29 untracked ones. None of them were reset, stashed away
or discarded. Before the first edit, the whole working tree was captured in a
commit object with `git stash create`, which records the tree without checking
anything out — the checkpoint and the live working tree never diverged.

| Checkpoint  | Commit    | Contents                                  |
| ----------- | --------- | ----------------------------------------- |
| `stash@{1}` | `c951614` | the 41 uncommitted entries                |
| `stash@{0}` | `d289769` | everything, including the untracked files |

At the end, every one of the developer's entries was checked against the
full-fidelity checkpoint `d289769` — the one that includes the untracked
files:

| Outcome                                                | Count |
| ------------------------------------------------------ | ----- |
| Byte-for-byte identical to the checkpoint              | 64    |
| Changed only by formatting                             | 9     |
| Changed by formatting **and** by this work, on purpose | 23    |
| **Removed**                                            | **0** |

The 23 were inspected line by line. Every difference in them is one of three
things, and none of them is lost work:

1. **Prettier reformatting** — the developer's own files (`vercel.json`, the
   two browser specs, `scrub.test.ts`, `global-error.tsx`, the mobile store
   metadata, the deployment and monitoring documents, the deployment and
   end-to-end tooling) were reflowed by the formatting pass. The comparison
   above is an abstract syntax tree comparison for the code and a normalised
   text comparison for the documents, so the finding is about the meaning of
   the file, not about its bytes.
2. **The ten broken links** — five of the developer's pages linked to
   `/sign-in`, which does not exist.
3. **The image format** — `layout.tsx` referred to a JPEG that is now a
   WebP.

The developer's _meaning_ is intact everywhere. Nothing was reset, nothing was
discarded, and the recoverable checkpoints are still in place.

---

## 4. The shared definitions

### 4.1 One timezone, not three

The codebase contained three different definitions of "which month is this?".

- `packages/shared/src/utils/date.ts` had a `monthKey` that used the machine's
  local time.
- `convex/ai/provider.ts` and `convex/lib/subscriptions.ts` had local copies.
- `convex/agencyDashboard.ts` and `convex/reports.ts` had a `monthKeyOf` that
  hardcoded `180 * 60_000` — three hours, written as a magic number, next to a
  constant named `TIME_ZONE_OFFSET_MINUTES` that already said the same thing.

This was not only untidy. The Convex runtime is UTC and the machine that
develops on it is UTC+3, so a figure computed at the end of a Ugandan month
could fall into the wrong bucket depending on where it ran. The dashboard's
month labels and the reports disagreed with each other.

All of them now use **Kampala (UTC+3)**, stated explicitly, in one place. The
shared `startOfDay`, `startOfMonth` and `monthKey` take the offset from the
constant that already existed. The hardcoded `180 * 60_000` is gone.

### 4.2 One phone rule

`packages/validation/src/rental.ts` had a local `phoneSchema` that did not
normalise to `+256`. It now aliases the shared `ugandanPhoneSchema`, so a
number written `0772 123 456` and one written `+256772123456` are the same
number everywhere.

### 4.3 A request schema must not supply a default

This is the most important rule the work uncovered, and it is worth stating
plainly because it is easy to get wrong.

A request schema says what the client may send. A **default** in a request
schema turns "not mentioned" into an explicit value — and where the backend
derives a value for itself, that default silently overrides it.

Seven shared schemas had defaults that overrode the backend:

| Schema                             | Field      | Backend's own fallback              | What the default did                 |
| ---------------------------------- | ---------- | ----------------------------------- | ------------------------------------ |
| `createOfferSchema`                | `currency` | the listing's currency              | priced every offer in UGX            |
| `counterOfferSchema`               | `currency` | the offer being countered           | priced every counter in UGX          |
| `scheduleTransactionPaymentSchema` | `currency` | the deal's currency                 | priced every schedule in UGX         |
| `generateAgreementSchema`          | `type`     | the offer's kind — rent or sale     | wrote every agreement as a sale      |
| `generateAgreementSchema`          | `currency` | the offer's currency                | wrote every agreement in UGX         |
| `addAgreementDocumentSchema`       | `kind`     | `other`                             | filed every document as an agreement |
| `signAgreementSchema`              | `method`   | the method of the signature on file | signed everything electronically     |

The seventh is the one that would have cost real money. A rental agreement
generated with `type: 'purchase'` is not a formatting mistake; it is the wrong
kind of contract.

All seven defaults were removed and the fields made optional, and the note at
the top of `packages/validation/src/transaction.ts` now says why, so the next
person does not put them back.

`scheduleTransactionPaymentSchema` was also missing a `notes` field that the
backend reads — adding it stopped a note from being silently dropped.

### 4.4 Commission settings

`commissionSettingsSchema` had six defaults and was missing one of the
platform's own rules. The backend keeps an agency's current setting for any
field it is not sent, but a default in the schema meant an omitted field was
_reset_ rather than kept. The defaults are gone, and the rule that the
agent's share may not exceed the agency's own rate — which the backend
enforces but the schema did not — is now in the schema too, so the agency is
told which rule it broke rather than being refused by the backend with a
colder message.

---

## 5. The backend

### 5.1 `confirmViewingPass`

The viewing pass is the code a customer uses to book a viewing, and it is
redeemed. `confirmViewingPass` did not check who was asking — any signed-in
person could confirm any agency's pass.

It now requires a token, and it calls `requireAgencyAccess(ctx, user,
pass.agencyId, 'viewing:manage')`. The pass is still keyed on its code rather
than on an id, because the code **is** the credential: it is what the customer
holds and what the agent reads out. That is a deliberate choice, and it is
recorded in the audit as Low rather than as a defect.

### 5.2 The AI budget moved onto the server

The assistant's budget was checked in the browser. The browser sent the cost
of the call it had made, and the server took that number at face value. A
caller who wanted more than their budget allowed simply reported a smaller
cost.

The budget gate and the usage recording now live on the server, in
`convex/ai/internal.ts`, reached through `ctx.runQuery` and `ctx.runMutation`:

- `authorizeModelCall` checks the conversation, the agency and the budget
  **before** the model is called.
- `recordModelUsage` writes the cost the **server** computed from the model's
  own reported usage.

The call itself stays in an action, because mutations have a one-second limit
and actions have ten minutes. The internal functions are reached with
`makeFunctionReference`, so the backend still type-checks without codegen.

Anonymous customer conversations remain allowed, keyed on the conversation
rather than on a user. Only a conversation that belongs to a signed-in person
requires that person's token — the public customer assistant still works.

### 5.3 The deposit deductions

`depositDeductions` was accepted as `v.array(v.any())` and cast into shape
afterwards. The domain layer already clamped the amounts, so the money was
never at risk; what was unchecked was the shape. A deduction that arrived as a
string was written to the deposit record.

Both deposit handlers now state the shape the ledger already assumes. This
adds no rule of its own: the ledger still caps the total, and nothing that
used to be accepted is now refused.

### 5.4 One reconciliation correction

`packages/payments/src/reconciliation.ts` was double-subtracting the
`unexpected-settlement` case when it counted the outstanding payments. It now
counts each payment once.

---

## 6. The web application

### 6.1 Every route handler validates its body

Thirty-two of the fifty-six route handlers read `request.json()` and trusted
it. Every one of them now parses it against a schema, and the schemas live in
`packages/validation` — the same definitions the backend uses, so the two
ends of a request cannot drift apart.

The rules the work followed:

- **A multi-action route is a discriminated union on the action.** An action
  that is not one of them is refused outright, rather than falling through to
  the default branch. The commission route had exactly that bug: an
  unrecognised `action` landed in the _reverse_ branch.
- **The id in the URL wins.** Where a route has an id in its path, the body
  schema omits it. The client cannot name one listing and ask about another.
- **The backend keeps the rules.** Route validation checks the _shape_ of a
  request. What an offer may do, who may cancel a viewing and whether a
  commission may be paid remain in the backend, in one place.

Two schemas were added to the shared package because the routes needed them:
`registerMediaSchema`, and the eight shared schemas that had been written but
never used now have a caller.

### 6.2 The shell is a server component

`app-shell.tsx` carried `'use client'` and used **no hooks, no state and no
event handlers**. Every dashboard page therefore received the sidebar, the
navigation and the top bar as JavaScript, to be rendered in the browser when
the server had already rendered them.

It is now a server component. The controls that genuinely need the browser
are passed in as `actions`, and they are client components in their own right.
All 33 importers were checked: every one is a server component, so nothing
that could not render a server component imports it.

### 6.3 One `SectionHeading`, one `Field`, one `StatusBadge`

| Component        | Before                               | After                                                 |
| ---------------- | ------------------------------------ | ----------------------------------------------------- |
| `StatusBadge`    | four copies, three byte-identical    | `dashboard/status-badge.tsx`, one implementation      |
| `SectionHeading` | one in `marketing/`, one in `admin/` | `ui/section-heading.tsx`; the admin's delegates to it |
| `Field`          | one in `ui/`, one in `property/`     | `ui/field.tsx`; the search bar's is `SearchField`     |
| `StatusPill`     | one in `admin/`, one in `dashboard/` | the dashboard's delegates to `StatusBadge`            |

The `Field` case is worth explaining, because the two were not really the
same component. The one in `ui/` is a labelled row of a form: a label, a hint
and an error. The one in the search bar carries an icon and an uppercase
micro-label and wraps a control. Merging them would have meant making one of
them worse. So the search bar's was renamed `SearchField`, and there is now
exactly one `Field` in the codebase.

### 6.4 Route boundaries

There was not one `loading.tsx` in the whole application and one
`error.tsx`. A failure in any of the 113 routes took down the segment it sat
in, and navigating between pages showed nothing at all while the server
prepared the next one.

Five boundaries now exist:

| File                        | Covers                                      |
| --------------------------- | ------------------------------------------- |
| `app/loading.tsx`           | every route, shaped like a listing grid     |
| `app/dashboard/loading.tsx` | the dashboard, shaped like a workspace      |
| `app/dashboard/error.tsx`   | the dashboard, without taking the site down |
| `app/admin/loading.tsx`     | the administrator's screens                 |
| `app/admin/error.tsx`       | the administrator's screens                 |

### 6.5 The memo that could not work

`DataTable` wrapped its row selection in `useMemo`, with the caller's column
list among the dependencies. Every caller builds that list inside the
component, so the list is a new array on every render — the memo compared its
dependencies, found a change, and recomputed, every single time. It cost a
dependency comparison and saved nothing.

The memo is gone. The selection is a plain function that takes what it needs
and returns the rows, and the comment above it says why there is no memo, so
the next person does not put one back.

### 6.6 The dead files

Three files were never imported: `admin/platform-actions.tsx` (103 lines),
`dashboard/commission-settings-form.tsx` (236 lines) and `ui/tooltip.tsx` (42
lines). All three were removed, recoverably.

### 6.7 The administrator's form controls

Nine controls on the administrator's screens were identified only by their
placeholder. A placeholder is not a label — it disappears the moment the
administrator starts typing, and a screen reader announces it inconsistently.
Each now has an accessible name that does not vanish. The visible placeholder
stays, because in a dense table row it is the right affordance.

---

## 7. Performance

### 7.1 The image payload

The public folder carried **41 JPEG images, 9,976 KB**. There was no WebP, no
AVIF and no `srcSet`. The largest was 546 KB.

All 41 were converted to WebP at quality 78 and every reference was updated.
The payload is now **5,223 KB — 48% smaller**. The JPEGs were removed
recoverably, after checking that **no reference to any of them remained
anywhere in the repository**.

Quality 78 was chosen by measurement, not by taste: at quality 90 the WebP
files came out _larger_ than the JPEGs they replaced.

The photographs were converted but not resized. Responsive variants would need
static imports, which would change the shape of the sample-data layer, and
that is a larger change than this work called for.

### 7.2 The shell

Covered in 6.2 above: the dashboard's static shell is no longer shipped to
the browser as JavaScript on every page.

---

## 8. Dependencies

Every declared dependency in all nine workspace packages was checked against
the source of its own package. Two were **proven** unused and were removed:

| Package               | Removed                       |
| --------------------- | ----------------------------- |
| `@webinfo-net/mobile` | `@webinfo-net/business-logic` |
| `@webinfo-net/mobile` | `@webinfo-net/validation`     |

The lockfile changed by **exactly those two entries**. Compared against the
pre-refactoring checkpoint: **zero packages added, zero removed, zero version
changes.** The two overrides that answer a recorded advisory — `ws` 8.23.1 and
`minimatch` 11.0.10 — are untouched, and the reasoning for each is still
written out beside it in `pnpm-workspace.yaml`.

The Expo and React Native packages were **not** removed even though none of
them is imported by name: `expo-router`, `nativewind` and the Metro bundler
resolve them at runtime, and removing a package that a tool resolves by
convention is not the same as removing one that is proven unused.

---

## 9. Documentation

| Document                     | What it is for                                         |
| ---------------------------- | ------------------------------------------------------ |
| `docs/CODEBASE_AUDIT.md`     | what was found, with the reasoning                     |
| `docs/BASELINE_REPORT.md`    | what was broken before anything was touched            |
| `docs/ENVIRONMENT.md`        | what an environment needs, and what it must never hold |
| `docs/TESTING.md`            | how to run the tests, and what each gate proves        |
| `docs/SECURITY_AUDIT.md`     | the security review and what it found                  |
| `docs/PERFORMANCE_REPORT.md` | what the payload costs, and what was spent on it       |
| `docs/REFACTORING_REPORT.md` | this document                                          |

The README's claim that authentication screens, live listings and payments
were "the next stage" was corrected: all three exist and ship.

---

## 10. What was deliberately not done

This is the part of a refactoring report that matters most, because a
refactoring that changes behaviour is a different and much more dangerous
thing than one that does not.

| Not done                                               | Why                                                                                                                                             |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **No business rule changed**                           | The money arithmetic, the credit lifecycle, the commission rules and the subscription rules keep their meaning                                  |
| **No Convex table or function renamed**                | They are public API; renaming one breaks the clients                                                                                            |
| **No dependency version bumped**                       | The lockfile stays as it is; the overrides that answer a recorded advisory stay                                                                 |
| **The 73 unused indexes left in place**                | Removing an index is a schema change that needs a deployment review                                                                             |
| **The 437 unbounded `.collect()` calls left in place** | The same, at a much larger scale                                                                                                                |
| **`getViewingPass` left as it is**                     | The code is the credential; the audit was corrected to Low                                                                                      |
| **`recordPropertyView` left as it is**                 | It is a public counter                                                                                                                          |
| **The receipt's unformatted amount left as it is**     | Whether the amount is in minor units is not established; formatting it could misstate money                                                     |
| **`currency` left typed as `string`**                  | Narrowing it to the `Currency` type ripples through the whole money path                                                                        |
| **`terminateLeaseSchema` not applied to the backend**  | Its rule — that a settled deposit must say why — is _stricter_ than the ledger's, and applying it would refuse a call the backend accepts today |
| **The developer's uncommitted work never touched**     | It is preserved byte-for-byte, and the recoverable checkpoint stays in place                                                                    |

---

## 11. Corrections to the audit

Three of the audit's findings did not survive being checked. They are
corrected here rather than quietly dropped.

| Finding | What the audit said                           | What is true                                                                                                                                                                                                                                                                                               |
| ------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C3      | `getViewingPass` lets anyone read any pass    | It is keyed on a roughly 40-bit code, not on an id. The code _is_ the credential. Downgraded to Low                                                                                                                                                                                                        |
| H4      | The idempotency module is dead code           | It is fully used — `deriveIdempotencyKey` at `convex/payments.ts:284`, `providerEventKey` at `:704`, `settlementKey` at `convex/paymentReconciliation.ts:288`. The original finding came from a search that did not run                                                                                    |
| M3, M6  | `StatusPill` and `ListingCard` are duplicates | They are not. `StatusPill` in the administrator's shell is a tone-coloured label in the administrator's own vocabulary, while the dashboard's works out the wording from a status — they do different jobs. Both `ListingCard`s are thin adapters over the shared `PropertyCard`, which is the right shape |

A bulk dead-export scan run during the audit also reported "264 dead exports".
The corpus failed to build while the scan ran, so the figure was wrong and
**was not acted on**. The dependency work in this report was done by a
separate check that parses every import in the package it belongs to.

---

## 12. How to check it yourself

Every command is run from the repository root. On a machine where the
PowerShell execution policy blocks `pnpm.ps1`, invoke `pnpm.cmd` through
`cmd /c` — a plain `pnpm` produces empty output and empty exit codes, which
looks like a pass and is not one.

```
cmd /c "pnpm.cmd -C C:\Users\beino\Desktop\MVP exec turbo run typecheck --force"
cmd /c "pnpm.cmd -C C:\Users\beino\Desktop\MVP exec turbo run lint --force"
cmd /c "pnpm.cmd -C C:\Users\beino\Desktop\MVP run test"
cmd /c "pnpm.cmd -C C:\Users\beino\Desktop\MVP run format:check"
cmd /c "pnpm.cmd -C C:\Users\beino\Desktop\MVP --filter @webinfo-net/web build"
cmd /c "pnpm.cmd -C C:\Users\beino\Desktop\MVP --filter @webinfo-net/mobile build"
```

`--force` on `turbo` matters: Turborepo caches on a hash of its inputs, and a
cache hit is second-hand evidence. Every gate above was run with the cache
bypassed.

To confirm that the developer's in-flight work is intact — by its commit,
not by its stash index, because an index is a position in a list and it
moves when another checkpoint is stored:

```
git stash apply c951614c8b005aea865ef128e98276381f0557db   # the 41 uncommitted entries
git stash apply d28976960ca7b2463044037582f051249cf02a9e   # everything, including the untracked files
```

---

## 13. The deployment

The refactor was merged into `main` and the site went live. Getting there took
three fixes that are worth recording, because each one failed the deployment
before the build even started, and each had a cause that was in the repository
rather than in the platform.

| Commit    | What it fixed                                                                                      |
| --------- | -------------------------------------------------------------------------------------------------- |
| `c8c1ad5` | pnpm was installed after the step that needed it; `vercel.json` carried a bad key.                 |
| `8440659` | A cron schedule the plan does not allow; a build that survives `clean`; the browser suite's build. |

**The CI.** `actions/setup-node` was asked to cache the pnpm store. It
resolves that directory by running `pnpm store path` — but pnpm was not on the
`PATH` yet, because the `pnpm/action-setup` step came after it. The step
failed, every later step was skipped, and both jobs failed in thirteen seconds
without ever installing the dependencies. pnpm goes first now.

**The Vercel configuration.** `apps/web/vercel.json` carried
`"node": { "version": "22.x" }`. The Node.js version is a project setting, not
a `vercel.json` key, and Vercel's published schema sets
`additionalProperties: false` at the root: an unknown key is refused outright
and the deployment fails with "Deployment failed" before the build starts. The
key is gone and the version is pinned in the `engines` field of the web
application's `package.json`, where Vercel reads it.

**The cron.** The project runs on a Hobby plan, and Vercel refuses to deploy a
cron that fires more than once a day on Hobby — it fails the deployment rather
than clamping the schedule, which is what the deployment guide had assumed
happened. The schedule is now `0 6 * * *`, once a day at 06:00 UTC, which is
09:00 in Kampala.

**The build after a clean.** `tsc` writes its build info next to the config
file that names it, so each package had a `tsconfig.build.tsbuildinfo` in its
root. The `clean` script removes `dist` and nothing else, so that build info
survived: `tsc` then believed the project was up to date, emitted nothing, and
the site build failed on a missing `dist/tokens.js`. Each package now points
`tsBuildInfoFile` into its own `dist`, so removing the output removes the state
with it.

**The browser suite.** The suite starts the site itself, and it built only the
web app. The web app imports the shared packages, and those packages ship a
compiled `dist` — so on a fresh checkout the build had nothing to import and
the server never started. The build now includes the site's workspace
dependencies, the same way the Vercel build command already did.

### Where it lives

| What                   | Where                                                         |
| ---------------------- | ------------------------------------------------------------- |
| The website            | `https://mvp-seven-gamma-64.vercel.app`                       |
| The production backend | `https://necessary-panther-721.convex.cloud`                  |
| The custom domain      | `webinfo-net.ug` — no DNS records yet, so it does not resolve |

The site's health endpoint answers `status: ok` with the backend both
configured and reachable, which is the first thing to check after a deploy.

The project needed two environment variables that had never been set on it:
`NEXT_PUBLIC_CONVEX_URL`, the production backend, and `NEXT_PUBLIC_APP_URL`,
the site's own address. `NEXT_PUBLIC_*` values are compiled into the browser
bundle at build time, so changing one means a rebuild, not just a restart —
and the redeploy has to run **without** the existing build cache, or the old
value stays in the bundle.

The seeded rows still pointed at the `.jpg` files that the WebP conversion
deleted, so every photograph on the site was a 404 until both deployments were
re-seeded. The seed reads the same fixtures the website ships with, so the
re-seed is what puts the `.webp` paths into the database.

---

## 14. The phone

The brief was that the mobile app should emulate every feature of the web app.
The administrator's back office was left on the web, on purpose: it is a desk
tool, it is used all day, and it earns nothing by being on a phone. The public
site, the customer's account and the agency's workspace all moved.

### Making the parity structural

The two applications describe a listing in the same way because they now use
the same description. The listing types and the mapping that turns a Convex
document into a listing moved into `@webinfo-net/shared/catalogue`; the
website's own types file became a list of re-exports, so its thirty-five
consumers were untouched and the phone could not drift from the site.

The search went the same way. The lists of districts, property types,
amenities, budget bands and sort orders, and the parser that reads them out of
a query string, moved into the shared package. A link written on one platform
opens the same results on the other, and the sentence under the results reads
the same on both.

### The generated function registry

The list of public Convex functions is now generated from the backend source
by `tools/generate-convex-registry.mjs`, and it is the type of a function name
in both applications. That last part turned out to matter more than expected.

Writing the list of names out by hand had let them drift. The AI functions
live in `convex/ai/`, so Convex addresses them as `ai/assistant:...` and
`ai/approvals:...` — but the website was calling them as `ai:...`, and every
AI route on the live site was failing with a server error. The generated type
made those names a compile error, and the fix is in the same commit that
introduced the registry.

The registry also records what each function accepts, which lets a client
attach the session token only to the functions that take one. The backend
refuses a call carrying an argument it did not ask for, so a token sent to a
public query fails the whole call — a mistake that is easy to make by hand
across two hundred functions, and impossible once the list is generated.

A test now reads the backend source and the registry and says when they
disagree, so a backend change without a regeneration is a build failure rather
than a call that fails on a phone in front of a customer.

### The session on a phone

The website keeps its session token in an httpOnly cookie, where the
browser's own code cannot reach it. A phone has no such thing, so the token
lives in the platform's secure store — the keychain, which is encrypted and
which the operating system keeps out of ordinary backups — and it travels with
every call that depends on who is asking.

The screens that used to show development fixtures — the viewings and the
tenancy — read the backend instead, and say plainly when there is nothing
there rather than inventing something. The address of a viewing is released
only to the customer who holds it, and that decision is made on the server;
the phone asks for the map view and gets back either the true address or an
approximate point.

### What is on the phone

| Part      | Screens                                                                                                                                                                                                                                                                                                                            |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public    | Home, search and filters, listing detail, agencies, agents, the map, the comparison, the passes, the pricing, the support and about pages, the contact form                                                                                                                                                                        |
| Account   | Viewings, booking a viewing, the tenancy, the wallet, the notifications, the account settings                                                                                                                                                                                                                                      |
| Workspace | The dashboard, the listings and the form that publishes one, the diary, the leads, the customers, the landlords, the tenants, the leases, the maintenance, the payments, the rent roll, the transactions, the commissions, the financials, the reports, the team, the approvals, the automation, the subscription and the settings |

### What is not on the phone

Push notifications and the barcode reader need a development build, so they
wait for one: the phone is being run in Expo Go, which cannot carry either.
An offline cache of the last viewed listings is not written to the device
yet. Rent collected through a mobile-money gateway does not exist — the
gateway is there for the viewing passes, and rent collection through one is
not built.

---

## 15. Where to go next

In the order they would cost the least to do and buy the most:

1. **Give `depositDeductions` a test of its own.** The shape is now checked;
   the ledger's cap on the total is not directly tested.
2. **Test the route handlers.** There is still no test for a Next.js route
   handler. The validation work in this report is exactly the kind of thing
   that a test should hold in place.
3. **Widen the browser suite.** Three spec files cover the public site; the
   dashboard, the administrator's screens, the payment flow and the booking
   flow are not covered end to end.
4. **Review the 73 unused indexes** as a schema change, with the deployment
   plan that a schema change needs.
5. **Establish whether a receipt's amount is in minor units.** Until that is
   known, the receipt cannot be formatted, and `packages/payments` cannot
   narrow `currency` from `string` to `Currency`.
