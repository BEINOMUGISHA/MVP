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
| Components | shadcn/ui conventions on the web                           |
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

# 2. Create the Convex backend — this writes convex/.env.local
pnpm --filter @webinfo-net/web convex dev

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

| Command             | What it does                                      |
| ------------------- | ------------------------------------------------- |
| `pnpm dev`          | Runs every dev task through Turborepo             |
| `pnpm dev:web`      | Next.js dev server on port 3000                   |
| `pnpm dev:mobile`   | Expo dev server                                   |
| `pnpm build`        | Builds all packages, then the web and mobile apps |
| `pnpm lint`         | ESLint across every workspace                     |
| `pnpm typecheck`    | TypeScript across every workspace                 |
| `pnpm format`       | Prettier write                                    |
| `pnpm format:check` | Prettier check (used in CI)                       |
| `pnpm clean`        | Removes build output                              |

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

| Document                                     | Covers                                                      |
| -------------------------------------------- | ----------------------------------------------------------- |
| [ARCHITECTURE.md](./ARCHITECTURE.md)         | Layers, boundaries, data flow, key decisions                |
| [DATABASE.md](./DATABASE.md)                 | Every Convex table, indexes and relationships               |
| [SECURITY.md](./SECURITY.md)                 | Auth model, tenancy, threat model, secure development rules |
| [DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md) | Roadmap, milestones, working agreements                     |
| [`docs/`](./docs)                            | Extended notes per area                                     |

---

## Status

The foundation is complete and verified: dependencies install, every workspace
typechecks and lints, and the web and mobile apps build. The Convex backend
contains a complete schema and working queries and mutations, but it has **not
been deployed** — that needs your Convex account, so no credentials are
committed here.

Application features beyond the foundation (authentication screens, live
listings, payments) are the next stage. See
[DEVELOPMENT_PLAN.md](./DEVELOPMENT_PLAN.md).
