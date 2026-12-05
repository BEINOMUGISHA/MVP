# Development plan

The plan for taking WEB INFO-NET from a verified foundation to a product in
production. Each milestone ends with something demonstrable.

---

## Where we are

**Milestone 0 — Foundation: complete.**

| Deliverable                        | State                                                           |
| ---------------------------------- | --------------------------------------------------------------- |
| pnpm + Turborepo monorepo          | ✅ Configured, all workspaces install                           |
| Next.js 16 web app                 | ✅ Builds and runs                                              |
| Expo 58 mobile app (Android + iOS) | ✅ Builds and runs                                              |
| Convex backend                     | ✅ Schema, queries and mutations written — **not yet deployed** |
| Shared packages                    | ✅ Types, validation, business logic, design tokens             |
| Linting, formatting, TypeScript    | ✅ Configured across every workspace                            |
| Environment templates              | ✅ `.env.example` files, no credentials                         |
| Documentation                      | ✅ README, architecture, database, security, this plan          |

**Milestone 0 has no deployed backend**, because that needs a Convex account
and therefore real credentials — which this repository deliberately does not
contain. Everything else is verified: dependencies install, every workspace
typechecks and lints, and both apps build.

---

## Milestone 1 — Authentication and accounts

_Goal: a real user can sign in and see their own data on web and mobile._

### Backend — **done**

- The platform runs its own session table, so registration works with an
  email address **and** a phone number, and either can sign in.
- Passwords are salted, peppered PBKDF2 digests; one-time codes and reset
  tokens are stored as digests only.
- One-time code verification for both channels, single-use and expiring.
- Password recovery by code and by link, both of which end every session.
- Session management: list the signed-in devices, end one, end them all.
- Account verification, and lockout after repeated failed sign-ins.
- Full role model and agency membership, with the tenant boundary enforced in
  one place. See [`docs/security/architecture.md`](./docs/security/architecture.md).

### Web

- `/auth/sign-in`, `/auth/sign-up`, `/auth/forgot-password` screens.
- Route protection via a Next.js middleware that checks the session.
- Session-aware header: avatar, menu, sign-out.
- `/auth/verify` for the KYC flow.

### Mobile

- Sign-in and sign-up screens with secure token storage (`expo-secure-store`).
- An auth context provider that restores the session on launch.
- A protected-route group in `app/(app)/`.

### Done when

A user can sign up on the web, sign in on mobile, and see the same account.

---

## Milestone 2 — Agencies and listings

_Goal: an agency can publish a listing and a customer can find it._

### Backend

- `agencies.create` and `agencies.update` with permission checks.
- `agents.invite` and `agents.updatePermissions`.
- `properties.update` and `properties.delete`.
- `properties.publish` with a moderation check.
- `favorites.toggle` with the composite index guard.
- `auditLogs` writes on every privileged mutation. **Done** — `lib/audit.ts`
  writes a row for every privileged action and every refused attempt.

### Web

- Agency public profile at `/agencies/[slug]`.
- Listing detail at `/listings/[id]` with an image gallery, amenity list and
  a contact form.
- Search results at `/listings` with working filters and pagination.
- Agency dashboard: list, create and edit listings.

### Mobile

- Listing detail with photo gallery.
- Saved listings backed by `favorites`.
- Push-style local notification on a new enquiry.

### Done when

An agent publishes a listing on mobile and a customer finds it on the web.

---

## Milestone 3 — Property management

_Goal: an agency can run its rented portfolio._

### Backend

- `tenants` CRUD with KYC fields.
- `leases.create`, `leases.renew`, `leases.terminate`.
- `payments.record` with duplicate-payment protection.
- Arrears calculation using `generateBillingPeriods` and `calculateArrears`.
- `maintenanceRequests` with a status workflow.
- A daily scheduled job that flags leases expiring within 60 days.

### Web

- Portfolio dashboard: occupancy rate, rent collected, arrears.
- Lease list with filters by status.
- Payment recording form and a receipt.
- Maintenance request board.

### Mobile

- Tenant view: lease details, balance, payment history.
- Raise a maintenance request with photos.
- Pay rent through a mobile-money gateway.

### Done when

An agency records a month's rent and the tenant's balance updates.

---

## Milestone 4 — Payments and notifications

_Goal: money moves safely and people are told what happened._

### Backend

- Payment gateway integration (Flutterwave or Paystack) with webhook
  verification.
- Reconciliation between gateway callbacks and `payments`.
- Email via a transactional provider for verification, enquiries and receipts.
- SMS for rent reminders through a Ugandan SMS gateway.
- Notification preferences per user.

### Web and mobile

- Checkout and payment-status screens.
- Notification centre with per-type tabs.
- Rent-due reminders.

### Done when

A tenant pays rent from the mobile app and the agency's ledger updates without
manual entry.

---

## Milestone 5 — Public marketplace

_Goal: a customer without an account can browse and enquire._

### Web

- SEO: server-rendered listing pages, `sitemap.xml`, `robots.txt`, structured
  data (`RealEstateListing` schema.org).
- Share and deep links.
- Saved searches with email alerts.

### Mobile

- Onboarding for anonymous browsing.
- Map view of listings.
- Offline cache of the last viewed listings.

### Done when

A listing is shareable on WhatsApp and renders correctly when opened.

---

## Milestone 6 — Scale and harden

_Goal: production-ready under real load._

- Image pipeline: resize, thumbnail and CDN delivery.
- Query performance review against the index set.
- Load testing on search and listing detail.
- Error monitoring (Sentry) and structured logging.
- Security headers, CSP, rate limits.
- Backup and export strategy for agency data.
- CI: typecheck, lint, format check, build and dependency audit on every push.

---

## Working agreements

### Definition of done

A task is done when:

1. `pnpm typecheck` passes.
2. `pnpm lint` passes.
3. `pnpm build` passes.
4. The change is covered by a shared validation schema, if it introduces new
   input.
5. Documentation is updated if a public contract changed.

### Code conventions

- TypeScript everywhere, `strict` mode, no `any` in application code.
- `import type` for type-only imports (enforced by ESLint).
- Interfaces over type aliases for object shapes (enforced by ESLint).
- Prefer early returns over nested conditionals.
- No business logic inside React components — it belongs in
  `@webinfo-net/business-logic`.
- No hard-coded colours, radii or spacing — use the design tokens.
- Comments explain **why**, not **what**.

### Git conventions

- Branches: `feature/`, `fix/`, `chore/`, `docs/`.
- Commits: Conventional Commits
  (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `build:`, `test:`).
- Pull requests describe the change, the risk and how it was verified.

### Branching model

```
main ──────●──────────●───────────►
           \        / release
            feature/short-lived
```

`main` must always build. Feature branches are short-lived and rebased
regularly.

---

## Open decisions

Decisions to make before the relevant milestone starts:

| Decision                          | Needed by   | Options                                   |
| --------------------------------- | ----------- | ----------------------------------------- |
| Auth provider                     | Milestone 1 | Clerk, Auth0, Convex Auth                 |
| Payment gateway                   | Milestone 4 | Flutterwave, Paystack, MTN MoMo API       |
| Object storage                    | Milestone 2 | Cloudflare R2, AWS S3, Backblaze B2       |
| Email provider                    | Milestone 4 | Resend, Postmark, SendGrid                |
| SMS provider                      | Milestone 4 | Africell Talking, Arkesel, Uganda Telecom |
| Deployment target for the web app | Milestone 1 | Vercel, self-hosted Node, Cloudflare      |
| Map provider                      | Milestone 5 | Google Maps, Mapbox, OpenStreetMap        |
| Monorepo hosting for the backend  | Milestone 1 | Convex Cloud (default)                    |

---

## Known environment issue

The development machine used to build this foundation has a network that
returns a mixed set of CDN addresses — some fast, some slow, some dead — and
a router DNS resolver that times out before falling back. Together these add
roughly ten seconds to each npm registry request and cause sporadic
connection resets during a large install.

`tools/doh-proxy.cjs` works around both problems. It resolves hostnames over
DNS-over-HTTPS, keeps every address, and fails over between them, preferring
whichever one responded fastest.

```bash
node tools/doh-proxy.cjs --port 8888

# then, in the same shell:
export HTTPS_PROXY=http://127.0.0.1:8888 HTTP_PROXY=http://127.0.0.1:8888
pnpm install
```

This is a local convenience only — nothing in the repository depends on it. On
a normal network no proxy is needed. The permanent fix for the machine is to
set the Wi-Fi adapter's DNS to `8.8.8.8` and `1.1.1.1`, which requires
administrator rights.
