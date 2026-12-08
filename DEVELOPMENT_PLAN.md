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
  **Done** — `app/(auth)/`, with the token in the device's keychain rather
  than in a cookie.
- An auth context provider that restores the session on launch. **Done** —
  `providers/session-provider.tsx`, which reads the token back on start and
  then fetches the account.
- A protected-route group in `app/(app)/`. **Done** — the account screens
  live in `app/(app)/` and say what is needed when nobody is signed in,
  rather than showing an empty screen that looks like a fault.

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

- Listing detail with photo gallery. **Done** — `app/property/[id].tsx`, with
  the photographs taken from the listing and shown as a gallery.
- Saved listings backed by `favorites`. **Done** — the Saved tab, and the
  saved button on the listing itself.
- Push-style local notification on a new enquiry. **Not done** — a local
  notification needs a development build, and the phone is being run in
  Expo Go, which cannot carry one.

### Done when

An agent publishes a listing on mobile and a customer finds it on the web.

---

## Milestone 3 — Property management

_Goal: an agency can run its rented portfolio._

### Backend — **done**

- `tenants` CRUD with KYC fields, and a tenant's own view of their tenancy.
  **Done** — `convex/tenants.ts`.
- `leases.create`, `leases.renew`, `leases.terminate`, plus the rent schedule
  that says when rent falls due and what the late fee is.
  **Done** — `convex/leases.ts`.
- Rent invoices and payments kept **apart**: an invoice says what was owed, a
  payment is the transaction that records money changing hands, and a balance
  is the difference between the two. **Done** — `convex/rent.ts`.
- Arrears calculation, late fees, grace periods, deposits, reminders and the
  lease expiry sweep. **Done** — the rules live in
  `packages/business-logic/src/rental.ts`, which is pure and tested on its own.
- `maintenanceRequests` with a status workflow: report, assign, prioritise,
  cost, photograph, complete and notify. **Done** — `convex/maintenance.ts`.
- Landlord registration, property ownership records and the landlord's own
  portfolio. **Done** — `convex/portfolio.ts`.
- Income statements, expense reports and landlord statements, with billing and
  collection reported side by side. **Done** — `convex/financials.ts`.
- A scheduled job that flags leases expiring within 60 days. **Not done** —
  `leases:expireLeases` and `leases:listExpiringLeases` exist and work, but
  nothing calls them on a schedule yet.

### Web — **done**

- Portfolio dashboard: occupancy rate, rent collected, arrears.
  **Done** — `/dashboard/financials`.
- Lease list with filters by status. **Done** — `/dashboard/leases`.
- Tenant records with their KYC and tenancy status. **Done** —
  `/dashboard/tenants`.
- Rent screen: arrears, invoices and scheduled reminders side by side.
  **Done** — `/dashboard/rent`.
- Maintenance request board. **Done** — `/dashboard/maintenance`.
- Payment recording form and a receipt. **Not done** — the backend records
  payments; the form that does it is still to be built.

### Mobile

- Tenant view: lease details, balance, payment history. **Done** —
  `/tenancy` on the phone, showing the balance, the bills, the payments, the
  faults the tenant has reported and the agency's notifications.
- Lease renewal from the phone: the tenant accepts or declines an offer.
  **Done** — the renewal card on the tenancy screen.
- Raise a maintenance request with photos. **Done** — the fault form on the
  tenancy screen, with photographs taken on the phone
  (`expo-image-picker`) and sent with the report.
- Pay rent through a mobile-money gateway. **Not done** — the gateway exists
  for viewing passes; rent collection through one does not.
- Mobile app sign-in. **Done** — the sign-in screen, with the session in the
  device's keychain, and the tenancy screen reading the backend rather than
  the development fixtures.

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

- Onboarding for anonymous browsing. **Done** — the app browses without an
  account, and the Saved tab explains what signing in would add.
- Map view of listings. **Done** — `app/map.native.tsx` draws the map on a phone,
  with the pins the backend releases and the note that they are approximate.
  `app/map.tsx` is the fallback for platforms that cannot draw one — the
  browser has no native marker — and lists the listings instead.
- Offline cache of the last viewed listings. **Not done** — the cache would
  have to be written to the device, and nothing writes to it yet.

### Done when

A listing is shareable on WhatsApp and renders correctly when opened.

---

## Milestone 5.5 — Transactions and commissions

_Goal: a deal can be run from the first offer to the last payment, and what
it earns can be accounted for._

### Backend — **done**

- Rental and purchase offers, counter-offers, and a negotiation history that
  is written down rather than inferred.
- Offer acceptance opens a transaction; the deal waits for the agreement, the
  signatures and the money before it can be completed.
- Agreement generation with versioned document management and a signature
  workflow across the parties.
- Final payment tracking, and a completion that requires an executed
  agreement and a paid final payment.
- A commission engine with configurable rules, five kinds of beneficiary
  (platform, agency, lead agent, co-agent, referral partner), approvals,
  settlement statements and payment status.
- Every calculation keeps the rule and the inputs as they were, so any figure
  can be reproduced and explained.
- A commission is settled only by an authorised settlement record.

### Web — **done**

- `/dashboard/transactions` — the deal pipeline, and each deal in full.
- `/dashboard/commissions` — the ledger, the approvals and the settlements,
  plus a statement for each beneficiary.
- `/dashboard/commissions/rules` — the administrator's rule editor.

### Done when

A deal is completed, the commission it earned is on the ledger, and the
settlement that pays it says who authorised it.

---

## Milestone 5.8 — Subscriptions and billing

_Goal: independent property agencies can subscribe to the platform, and the
platform can enforce what each subscription buys._

### Backend — **done**

- **Configurable plans.** A plan is a row, not a branch in the code: its
  price, its allowances and the capabilities it unlocks are all
  administrator-configured. The three plans the platform ships with —
  Starter, Professional and Enterprise — are rows in the `plans` table, and
  an administrator may add a plan the platform has never heard of. **Done** —
  `convex/plans.ts`, `convex/lib/planDefaults.ts`.
- **A subscription is a state machine.** Trial, active, grace, past-due,
  cancelled, expired. The status in force is _derived_ from the dates on
  every read, so a subscription cannot quietly keep working after its period
  ended even before a sweep has run. **Done** —
  `packages/business-logic/src/subscriptions.ts`.
- **Registration, renewal, trials, upgrades, downgrades and cancellation.**
  An upgrade applies at once and is charged the prorated difference; a
  downgrade waits for the end of the period already paid for, and is refused
  while the agency is over the smaller plan's allowance. **Done** —
  `convex/subscriptions.ts`.
- **Payment verification.** A payment is recorded as pending and settles an
  invoice only when the provider's own confirmation arrives; the evidence is
  kept, and the callback digest makes a repeated callback safe. **Done** —
  `convex/subscriptions.ts`.
- **Grace periods and expiry.** A lapsed agency keeps reading and loses
  writing, for as long as its grace period lasts and no longer. **Done**.
- **Usage tracking and invoice generation.** The allowances are measured from
  the agency's own records at the moment they are asked for, and the invoices
  and the payments that settle them are kept apart. **Done**.
- **Subscription enforcement on the backend.** The checks live in the
  mutations, not in the interface: a listing, a team member, a landlord, a
  branch, a viewing arrangement and a set of branding are all refused when
  the plan does not pay for them. **Done** —
  `convex/lib/subscriptions.ts`.
- **Expiry never deletes agency data.** There is no code path in the platform
  that removes a record because a payment failed. **Done** — and proved by
  `convex/test/subscriptionEnforcement.test.ts`.

### Web — **done**

- `/pricing` — the public plan comparison, read from the platform's own
  catalogue so that what is advertised is what an agency is sold.
- `/dashboard/subscription` — the agency's own billing: the plan, the dates,
  what the plan allows, how much of it is being used, the invoices, the
  payments and the history, plus upgrade, downgrade, cancel and renew.
- The read-only and renewal experience for a lapsed agency: a banner that
  says what happened and what to do about it, and that says plainly that the
  agency's data is safe. The banner appears on the agency dashboard as well as
  on the billing screen, and every member of the agency can ask whether it may
  still write — `subscriptions:getAccess` is gated on the membership rather
  than on a permission, because the people whose work is being refused are the
  ones who need the answer.
- `/admin` — the SaaS administrator's dashboard: recurring revenue, the plan
  breakdown, the agencies that need attention, and the housekeeping actions.
- `/admin/plans` — the plan editor: price, allowances, capabilities, trial
  and grace.
- `/admin/subscriptions` and `/admin/billing` — every subscription, invoice
  and payment on the platform, with the button that confirms a pending
  payment.

### Done when

An agency subscribes, uses its plan, upgrades when it outgrows it, and — when
it stops paying — finds that its records are still there and that renewing
brings it straight back.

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
