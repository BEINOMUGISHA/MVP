# WEB INFO-NET Project Guide

This is the main technical and operational guide to the WEB INFO-NET codebase. It describes the repository as it exists today and links to deeper runbooks where a topic needs more detail. When a command or configuration in this guide conflicts with the code, use the checked-in configuration and update the guide with the code change.

## 1. Product overview

WEB INFO-NET is a Uganda-focused property marketplace and multi-agency property management platform. The repository contains a Next.js web client, an Expo mobile client, a Convex backend, shared TypeScript packages, and deployment and operations tooling.

The source includes customer-facing property search and listing flows; agency and agent workspaces; landlord and tenant experiences; rent, leases, maintenance, agreements and transactions; inquiries and messaging; payments and reconciliation; viewing bookings and passes; subscriptions; maps; trust and moderation; and AI assistant functionality. The existence of code is not proof that a feature is connected to live providers or is ready for customers. See [release status](#10-release-status-and-known-gaps).

## 2. Repository map

| Path | Responsibility |
| --- | --- |
| `apps/web` | Next.js App Router web application |
| `apps/mobile` | Expo Router app for Android and iOS |
| `convex` | Database schema, queries, mutations, actions, scheduled jobs and backend tests |
| `packages/shared` | Domain types, Uganda-specific constants, formatting and common utilities |
| `packages/validation` | Zod schemas shared by clients and backend |
| `packages/business-logic` | Pure domain rules for permissions, pricing, listings and tenancy |
| `packages/payments` | Provider-independent payment types and rules |
| `packages/design-tokens` | Shared brand tokens, built for Tailwind web and NativeWind mobile |
| `tools` | Deployment helpers, seed data tools, app assets, test helpers and local utilities |
| `docs` | Architecture, development, security, operations, release and audit material |

This is a pnpm workspace orchestrated by Turborepo. Workspace packages expose compiled `dist/` output. The Turbo `build` task builds package dependencies before their dependants. The EAS mobile post-install hook builds the shared workspace packages before native bundling.

## 3. Technology and system layout

| Layer | Main technologies |
| --- | --- |
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Mobile | Expo SDK 58, React Native 0.88, Expo Router, NativeWind 4, Reanimated 4 |
| Backend and database | Convex schema, queries, mutations, actions and scheduled functions |
| Validation | Zod 4 |
| Workspace tooling | pnpm 12, Turborepo 2, TypeScript 5.9, ESLint 9, Prettier 3 |
| Web hosting | Vercel deployment workflow |
| Native build service | Expo Application Services (EAS) |

```text
Web client ─────┐
                ├── Convex deployment and database
Expo client ────┘
      │
      └── shared types, schemas, domain rules and design tokens

Convex actions ── payment providers, maps/routes, email and other integrations
```

Both clients use the same Convex deployment. Client-side validation improves feedback, but Convex validates again and is the authority for permissions and data writes. Agency-owned records are scoped to an agency; do not trust an `agencyId` supplied by a client without checking membership and permissions on the server.

More detail: [architecture](../ARCHITECTURE.md), [data flow](architecture/data-flow.md), [database conventions](database/README.md), [access-control architecture](ACCESS_CONTROL_ARCHITECTURE.md).

## 4. Main application areas

### Web client

Routes live under `apps/web/src/app`. Current route groups include:

- Public marketplace: listings, agencies, maps, comparison, saved properties, viewing passes and public information pages.
- Accounts: registration, login, password recovery/reset, account and profile pages.
- Workspaces: dashboards for platform administration, agencies, agents, landlords and tenants, plus deals, leases, rent, maintenance, reports, notifications and wallet flows.
- Integrations: Next.js route handlers under `apps/web/src/app/api` for server-side callbacks and operations.

The web app is server-first. Client components are used where interaction requires them. The Convex provider is configured in `apps/web/src/providers`.

### Mobile client

Routes live under `apps/mobile/app`. Expo Router organizes authentication, signed-in tabs, agency/agent workspaces, property details and other feature screens. Secure session material uses `expo-secure-store`. Environment-specific native configuration is in `apps/mobile/app.config.ts`, `app.json` and `eas.json`.

### Convex backend

The schema and backend functions are in `convex/`. The current module families include:

| Area | Representative modules |
| --- | --- |
| Accounts and access | `auth`, `users`, `memberships`, `agents`, `agencyAdmin`, `trust` |
| Marketplace | `properties`, `propertyMedia`, `favorites`, `comparisons`, `inquiries`, `maps` |
| Agency operations | `agencies`, `agencyDashboard`, `agencyRecords`, `agentWorkspace`, `branches`, `portfolio`, `crm`, `activity` |
| Property management | `tenants`, `leases`, `rent`, `maintenance`, `agreements` |
| Money and plans | `payments`, `paymentReconciliation`, `financials`, `finance`, `commissions`, `transactions`, `subscriptions`, `plans`, `saas` |
| Viewings and passes | `viewings`, `viewingPackages`, `viewingPasses`, `viewingPayments`, `passBookings`, `passPayments`, `passWallet` |
| Platform operations | `reports`, `audit`, `automation`, `contactMessages`, `seed` |

The exact public function arguments and return types are defined in those TypeScript modules and the generated Convex API. The older [API reference](api/README.md) is a historical summary and may not reflect the full current API surface; verify against source before relying on its endpoint inventory.

## 5. Roles, tenancy and security

The product distinguishes platform administration from agency membership and customer roles. The shared constants and permission rules live in `packages/shared` and `packages/business-logic`; the backend enforces access in `convex/lib` and the individual functions.

Security rules for changes:

1. Require an authenticated identity for private reads and writes.
2. Check the required role/capability on every privileged operation.
3. Derive agency scope from the resource and verified membership; never rely on a client-provided agency identifier alone.
4. Validate inputs at the backend boundary with shared schemas where available.
5. Audit privileged changes and refused attempts according to the existing audit helpers.
6. Keep secrets in the service that consumes them. `NEXT_PUBLIC_*` and `EXPO_PUBLIC_*` values are shipped in client bundles and are public.

Read [security architecture](security/architecture.md), [review checklist](security/review-checklist.md), [incident response](security/incident-response.md), and the dated [security audit](audits/SECURITY_AUDIT.md) before changing auth, payment, tenancy or privileged flows.

## 6. Local development

### Requirements

- Node.js 20.19 or newer; Node.js 22 LTS is recommended.
- pnpm 12.25.1 (pinned in the root `package.json`).
- Git 2.30 or newer.
- Android Studio, Android SDK and JDK 17 for local Android native builds; macOS and Xcode for local iOS builds. EAS cloud builds do not require a local Android/iOS toolchain.

### First setup

```powershell
git clone <repository-url>
cd MVP
corepack enable
corepack prepare pnpm@12.25.1 --activate
pnpm install
```

Copy the environment templates you need; do not commit filled-in environment files:

```powershell
Copy-Item .env.example .env.local
Copy-Item apps/web/.env.local.example apps/web/.env.local
Copy-Item apps/mobile/.env.example apps/mobile/.env
```

For backend development, sign in to the intended Convex account and start a development deployment. From the repository root:

```powershell
pnpm convex:dev
```

Follow the CLI prompts, then put the resulting public deployment URL in the web and mobile local environment files as `NEXT_PUBLIC_CONVEX_URL` and `EXPO_PUBLIC_CONVEX_URL`. Keep Convex deployment/admin keys only in the backend environment. The exact variable inventory and descriptions are in [Environment variables](ENVIRONMENT.md) and `.env.example`.

Run the clients in separate terminals:

```powershell
pnpm dev:web       # http://localhost:3000
pnpm dev:mobile     # Expo dev server
```

### Useful commands

| Command | Purpose |
| --- | --- |
| `pnpm build` | Build the workspace according to Turbo dependencies |
| `pnpm lint` | Run ESLint across the workspace |
| `pnpm typecheck` | Run TypeScript checks across the workspace |
| `pnpm test` | Run the configured unit/backend suite |
| `pnpm test:e2e` | Run web browser end-to-end tests |
| `pnpm test:performance` | Run the web performance checks |
| `pnpm format:check` | Check formatting |
| `pnpm convex:dev` | Start/push the Convex development deployment |
| `pnpm convex:deploy` | Deploy Convex functions to the configured production deployment |
| `pnpm seed:convex` | Seed demo data; use only on a disposable/development deployment |
| `pnpm deploy:check` | Check production deployment configuration |
| `pnpm assets:mobile` | Regenerate mobile and web app assets |

See [local setup](development/local-setup.md), [workflow](development/workflow.md) and [troubleshooting](development/troubleshooting.md) for full guidance.

## 7. Environment and third-party integrations

There are separate environment contexts: local developer files, Convex deployment variables, Vercel project variables, and EAS build environment/profile variables. Keep them in sync intentionally; do not assume a value in one service is available to another.

Public client variables include the Convex deployment URL, canonical app URL/name and restricted browser/native map keys. Backend credentials for payments, email, callbacks, seed access and admin tasks must remain server-side. Do not paste secrets into issue reports, build logs or source control.

Integrations documented by the source include:

- Convex for backend data and functions.
- Google Maps/Routes for maps and route calculations; native maps need an app-restricted Google Maps key.
- Payment adapters for MTN MoMo, Airtel Money, bank transfer, card gateway seam and Flutterwave.
- Email and monitoring integrations where configured.
- Vercel analytics and Sentry packages in the web app.

Implemented adapters are not necessarily live. Read [provider status](architecture/payments-provider-status.md), [payment architecture](architecture/payment-gateway.md), [Google Maps setup](operations/google-maps.md), [integration patterns](architecture/integrations.md) and the canonical [environment guide](ENVIRONMENT.md) before configuring an integration.

## 8. Testing and quality gates

Run relevant checks before a release or when changing shared behavior:

```powershell
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
pnpm build
```

The web end-to-end and performance checks are separate:

```powershell
pnpm test:e2e
pnpm test:performance
```

Native bundle creation and actual device behavior require a build and device/emulator. A successful TypeScript check or web build is not evidence that a signed APK installs or that payments, push delivery, maps or OTA updates work end to end. Record what was run and what remains unverified. See [testing guidance](TESTING.md) and the dated reports in [`audits/`](audits/).

## 9. Build and deployment

### Android APK for direct install/testing

The mobile EAS profiles are in `apps/mobile/eas.json`. `release-apk` creates an installable Android APK and uses the production channel/environment in this repo. EAS project linkage and Android credentials are configured remotely. From `apps/mobile`:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build --profile release-apk --platform android
```

The app's `eas-build-post-install` script builds the local shared workspace packages before Metro bundling. Build logs and the APK download appear on the EAS build page. The `production` profile makes an Android App Bundle (AAB) for Google Play:

```powershell
npx eas-cli@latest build --profile production --platform android
```

For iOS, EAS creates the artifact for the selected distribution profile; physical-device distribution requires valid Apple signing/distribution setup. See [mobile release instructions](../apps/mobile/BUILD_RELEASE.md) and [OTA workflow](OTA_DEPLOYMENT_WORKFLOW.md).

### Production deployment sequence

1. Configure and deploy Convex production functions and secrets.
2. Confirm backend URL, authentication, access controls, callbacks and monitoring.
3. Deploy the web app with matching public environment values.
4. Build and test the native app against the intended production backend.
5. Complete release checks, backup/restore evidence and monitoring handoff.

Use [deployment runbook](operations/deployment.md), [production checklist](operations/production-checklist.md), [rollback plan](operations/rollback.md) and [backup/recovery runbook](operations/backup-recovery.md). Avoid running seed/replace operations against customer data.

## 10. Release status and known gaps

The latest documented readiness report is dated **2026-12-18** and marks the project **NO-GO for production**. It recorded passing local unit tests and mobile/Convex typechecks, while the signed Android artifact, staged user journeys, provider sandbox/live checks, OTA-on-device, load behavior, backup recovery and production monitoring remained unverified or blocked.

The mobile build troubleshooting has progressed since that report: the workspace dist build hook and direct Babel JSX plugin dependency were added. A successful EAS build has not been confirmed in this documentation; check the latest EAS build page and update this status when an artifact has been built and installed. Do not infer readiness from the source or from a queued/failed build.

Current release evidence and outstanding issues are tracked in [production readiness](audits/PRODUCTION_READINESS_REPORT.md), [known blockers](audits/KNOWN_ISSUES_AND_BLOCKERS.md), [mobile release report](audits/MOBILE_RELEASE_REPORT.md), [OTA verification](audits/OTA_UPDATE_VERIFICATION.md), and [provider status](architecture/payments-provider-status.md). These reports are dated snapshots, not live dashboards.

## 11. Contribution and change conventions

- Follow the workspace's exact dependency pins and update `pnpm-lock.yaml` with manifest changes.
- Put cross-platform schemas, types, constants and pure domain logic in the shared packages rather than duplicating them in clients.
- Add backend permission checks and agency-scoped data access for each privileged operation.
- Add/adjust tests for changed behavior, and update the relevant guide or runbook.
- Use conventional commit subjects such as `feat(web): ...`, `fix(convex): ...`, or `docs: ...`.
- Never commit environment files, access tokens, signing keystores, payment secrets or customer exports.

See [development workflow](development/workflow.md) and [architecture decisions](architecture/decisions.md).

For a step-by-step daily development and service operations workflow, see the [Working and Operations Playbook](WORKING_AND_OPERATIONS.md).

## 12. Documentation directory

- [Documentation index](README.md)
- [Architecture notes](architecture/README.md)
- [Database guidance](database/README.md)
- [API reference](api/README.md) (verify endpoint details against current Convex source)
- [Development guides](development/README.md)
- [Operations runbooks](operations/README.md)
- [Security guides](security/README.md)
- [Design system](design-system.md)
- [Testing strategy](TESTING.md)
- [Audit and QA reports](audits/)
