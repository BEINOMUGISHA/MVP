# WEB INFO-NET

**Property agency and management for Uganda.**

WEB INFO-NET is a real estate marketplace and multi-agency property management
SaaS. It connects buyers, tenants and landlords with verified agencies across
Uganda, and gives those agencies the tools to manage the properties they look
after — leases, rent collection, arrears and maintenance in one place.

This repository is the platform foundation: a pnpm + Turborepo monorepo
containing the Next.js web app, the Expo mobile app, the Convex backend and the
shared packages they all build on.

---

## Stack

| Layer      | Technology                                                 |
| ---------- | ---------------------------------------------------------- |
| Web        | Next.js 16 (App Router), React 19, TypeScript 5.9          |
| Mobile     | Expo SDK 58, React Native 0.88, Expo Router, NativeWind 4  |
| Backend    | Convex (schema, queries, mutations)                        |
| Database   | Convex database                                            |
| Styling    | Tailwind CSS 4 (web), Tailwind CSS 3 + NativeWind (mobile) |
| Design     | Shared token package, Manrope + Inter, emerald/gold brand  |
| Components | WEB INFO-NET component kit on the web                      |
| Validation | Zod 4, shared between client and server                    |
| Tooling    | pnpm 12, Turborepo 2, ESLint 9, Prettier 3                 |

---

## Repository layout

```
.
├── apps/
│   ├── web/                    Next.js 16 web application
│   └── mobile/                 Expo (Android + iOS) application
├── packages/
│   ├── shared/                 Domain types, Uganda constants, utilities
│   ├── validation/             Zod schemas shared by client and server
│   ├── business-logic/         Pure domain rules (permissions, pricing, tenancy)
│   └── design-tokens/          Single source of truth for the design system
├── convex/                     Convex backend: schema, queries, mutations
├── docs/                       Extended documentation
├── tools/                      Local development helpers
├── turbo.json                  Turborepo pipeline
├── pnpm-workspace.yaml         Workspace definition
└── tsconfig.base.json          Shared TypeScript configuration
```

---

## Prerequisites

| Tool    | Version                      | Notes                                                         |
| ------- | ---------------------------- | ------------------------------------------------------------- |
| Node.js | ≥ 20.19 (22 LTS recommended) | `node --version`                                              |
| pnpm    | ≥ 10 (12.25.1 pinned)        | `corepack enable && corepack prepare pnpm@12.25.1 --activate` |
| Git     | ≥ 2.30                       | `git --version`                                               |

Expo also needs the platform toolchains for native builds:

- Android: Android Studio + SDK 35, JDK 17
- iOS: macOS with Xcode 16+

The JavaScript tooling in this repository works without them; they are only
needed to produce native binaries.

---

## Setup

```bash
# 1. Install dependencies (from the repository root)
pnpm install

# 2. Create the Convex backend — this writes .env.local in the repository root
pnpm convex:dev

# 3. Point the clients at the deployment
#    copy apps/web/.env.local.example  → apps/web/.env.local
#    copy apps/mobile/.env.example     → apps/mobile/.env
#    then set NEXT_PUBLIC_CONVEX_URL / EXPO_PUBLIC_CONVEX_URL

# 4. Start the web app
pnpm dev:web          # http://localhost:3000

# 5. Start the mobile app (in a second terminal)
pnpm dev:mobile       # scan the QR code with Expo Go
```

### Everyday commands

| Command                  | What it does                                           |
| ------------------------ | ------------------------------------------------------ |
| `pnpm dev`               | Runs every dev task through Turborepo                  |
| `pnpm dev:web`           | Next.js dev server on port 3000                        |
| `pnpm dev:mobile`        | Expo dev server                                        |
| `pnpm build`             | Builds all packages, then the web and mobile apps      |
| `pnpm lint`              | ESLint across every workspace                          |
| `pnpm typecheck`         | TypeScript across every workspace                      |
| `pnpm test`              | The backend test suite                                 |
| `pnpm test:e2e`          | The browser tests — the public site, on a phone too    |
| `pnpm test:performance`  | The page budgets                                       |
| `pnpm format`            | Prettier write                                         |
| `pnpm format:check`      | Prettier check (used in CI)                            |
| `pnpm clean`             | Removes build output                                   |
| `pnpm convex:dev`        | Pushes the backend to the Convex dev deployment        |
| `pnpm convex:deploy`     | Pushes the backend to the Convex production deployment |
| `pnpm seed:convex`       | Writes the demo marketplace into a deployment          |
| `pnpm deploy:check`      | Checks the production environment is complete          |
| `pnpm deploy:production` | Puts the backend into production                       |
| `pnpm assets:mobile`     | Regenerates the app icon, the splash and the favicon   |

### Tests

The backend is covered by a test suite that runs against an in-memory Convex
runtime, so it needs no deployment:

```bash
pnpm test
```

The suite drives the real Convex handlers against the real schema — every
write is validated by the schema's own validators, and every index scan uses
the indexes the schema declares — so a query that names an index the schema
does not have fails in the test as it would in production. It covers the
listing lifecycle (creating, editing, publishing, searching, archiving,
deleting), the permission rules, and the interactions that hang off a
listing: saving it, comparing it, looking at it again and attaching
photographs to it.

The suite runs on Node's built-in test runner, with TypeScript types stripped
at load time, so there is no test framework to install.

The browser tests are a separate gate. They run against a production build of
the site with no backend attached, so they are deterministic and need nothing
from the network:

```bash
pnpm test:e2e         # the functional tests, on a desktop and on a phone
pnpm test:performance # the performance budget, measured on its own
```

The two are separate commands on purpose. A budget measured while other tests
compete for the same cores is a measurement of the machine, so the
performance spec has projects of its own and is run one worker at a time.

> **pnpm 12 runs a supply-chain policy on every install.** It refuses packages
> published within its minimum release age and blocks unreviewed build
> scripts. Both are configured in `pnpm-workspace.yaml` (`minimumReleaseAgeExclude`
> and `allowBuilds`). The policy check adds a couple of minutes to
> `pnpm install` on a large lockfile — that is expected. See
> [docs/development/troubleshooting.md](./docs/development/troubleshooting.md).

---

## Environment variables

Copy `.env.example` and fill in what you need. Every value below is a
placeholder — the project ships no credentials.

| Variable                 | Scope   | Required | Purpose                                              |
| ------------------------ | ------- | -------- | ---------------------------------------------------- |
| `NEXT_PUBLIC_CONVEX_URL` | Web     | yes      | Public Convex deployment URL                         |
| `EXPO_PUBLIC_CONVEX_URL` | Mobile  | yes      | Public Convex deployment URL                         |
| `NEXT_PUBLIC_APP_URL`    | Web     | no       | Canonical site URL (default `http://localhost:3000`) |
| `EXPO_PUBLIC_APP_NAME`   | Mobile  | no       | Display name in the app shell                        |
| `CONVEX_DEPLOYMENT`      | Backend | yes      | Convex deployment name                               |
| `CONVEX_DEPLOYMENT_KEY`  | Backend | yes      | Convex admin key — **secret**                        |
| `SEED_TOKEN`             | Backend | no       | Unlocks the seed mutation — **secret**               |

Anything prefixed `NEXT_PUBLIC_` or `EXPO_PUBLIC_` is compiled into the client
bundle. Only ever put public values in those.

`PAYMENT_GATEWAY_*`, `STORAGE_*` and `EMAIL_*` are reserved for the next
integration milestones and are not read by the current code.

---

## Architecture at a glance

```
                    ┌──────────────┐
                    │   Web (Next) │────┐
                    └──────────────┘    │  NEXT_PUBLIC_CONVEX_URL
                                          ├──►  ┌────────────────┐
                    ┌──────────────┐    │     │ Convex backend │
                    │ Mobile (Expo)│────┘     │  + database     │
                    └──────────────┘          └────────────────┘
                          │                            │
                          └──────── shared packages ──┘
                     shared · validation · business-logic · design-tokens
```

Both clients talk to the same Convex deployment. Shared packages guarantee
that a validation rule, a permission check or a brand colour behaves
identically on every platform.

More detail: [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Documentation

| Document                                                                   | Covers                                                      |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [ARCHITECTURE.md](./ARCHITECTURE.md)                                       | Layers, boundaries, data flow, key decisions                |
| [DATABASE.md](./DATABASE.md)                                               | Every Convex table, indexes and relationships               |
| [SECURITY.md](./SECURITY.md)                                               | Auth model, tenancy, threat model, secure development rules |
| [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md)                               | Roadmap, milestones, working agreements                     |
| [docs/design-system.md](./docs/design-system.md)                           | Brand, design tokens, component specifications              |
| [docs/PROJECT_GUIDE.md](./docs/PROJECT_GUIDE.md)                           | Full project guide: architecture, features, setup, operations, release status |
| [docs/security/audit-report.md](./docs/security/audit-report.md)           | The security audit: control areas, fixes, what is open      |
| [docs/operations/backup-recovery.md](./docs/operations/backup-recovery.md) | Taking a backup, proving it, restoring it                   |
| [`docs/`](./docs)                                                          | Extended notes per area                                     |

---

## Design system

The visual language of the product lives in
[`packages/design-tokens`](./packages/design-tokens) — one typed source of
truth that generates the Tailwind theme for the web app and the preset for the
mobile app, so a brand colour changed in one place lands on every platform.

| Token set        | Contents                                              |
| ---------------- | ----------------------------------------------------- |
| Colour           | Emerald, action green, warm gold, ink, surfaces       |
| Typography       | Manrope headings, Inter body, a fluid type scale      |
| Spacing & layout | 4px base unit, gutters, section rhythm, touch targets |
| Radius & shadows | Emerald-tinted shadows, a 12px control radius         |
| Motion           | Durations, easings                                    |

The components themselves are in `apps/web/src/components/ui/`, and the live
specification is at **`/design-system`** in the running web app — every value
on that page is read from the token package at runtime, so the documentation
cannot drift from what ships.

```bash
# After editing a token
pnpm --filter @webinfo-net/design-tokens build

# Review the system in the browser
pnpm dev:web   # → http://localhost:3000/design-system
```

More detail: [docs/design-system.md](./docs/design-system.md).

---

## Status

The foundation is complete and verified: dependencies install, every workspace
typechecks and lints, and the web and mobile apps build. The Convex backend
contains a complete schema and working queries and mutations, and it is
**deployed** to the `beinomugisha-innocent/mvp` project — the production
deployment is `https://necessary-panther-721.convex.cloud` and the dev
deployment is `https://calm-kangaroo-973.convex.cloud`. No credentials are
committed here: the deployment name lives in the git-ignored `.env.local` that
`pnpm convex:dev` writes.

The database is seeded with the demo marketplace — 6 agencies, 10 agents and 24
published listings — through `pnpm seed:convex`. Re-run it with `--replace` to
write the fixtures again from scratch.

The property management half of the platform is built: tenants, leases, rent
schedules, invoices, payments, arrears, deposits, reminders, maintenance,
landlord ownership records and the statements that go to landlords. The rent
rules live in
[`packages/business-logic/src/rental.ts`](./packages/business-logic/src/rental.ts)
and are covered by their own tests; see
[ARCHITECTURE.md](./ARCHITECTURE.md#14-the-rental-management-module).

The platform is built and shipping. The web application has 137 routes — 77
pages and 60 API endpoints — covering the public marketplace, the customer
account, and the agency, admin and platform areas, and the backend behind them
holds the whole domain: agencies and their
memberships, listings and media, viewings, viewing passes and the credit wallet
behind them, deals, commissions, tenants, leases, rent schedules, invoices,
arrears, deposits, maintenance, landlord ownership records, landlord
statements, subscriptions and plans, the CRM, the AI assistant and the
platform's own administration.

The work that has to happen on a clock rather than on a click is on a schedule:
one daily cron runs the viewing reminders, the slots held by payments that
never settled, the subscriptions that have lapsed, the renewal invoices, the
viewing passes that have run out of time, the leases that have ended and the
agencies' own workflows. The privacy policy and the terms of service are
published at `/privacy` and `/terms`, and a test checks that they still agree
with the copy the app stores carry.

Authentication, live listings and payments are **not** the next stage — they
are in the product. The sign-in and registration screens, the published
listings, the payment methods (MTN Mobile Money, Airtel Money, bank transfer
and card), the viewing-pass wallet and the rent collection all exist and are
described in [ARCHITECTURE.md](./ARCHITECTURE.md). The mobile application
covers browsing, the saved list, viewing a property, booking a viewing and the
tenant's rent.

The state of the work, the findings from the last review and the numbers the
project is measured against are in
[docs/CODEBASE_AUDIT.md](./docs/CODEBASE_AUDIT.md),
[docs/BASELINE_REPORT.md](./docs/BASELINE_REPORT.md) and
[docs/REFACTORING_REPORT.md](./docs/REFACTORING_REPORT.md). What is still to
come is in [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md).
