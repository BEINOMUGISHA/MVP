# Architecture

This document explains how WEB INFO-NET is put together, why the boundaries are
where they are, and which decisions were deliberate.

---

## 1. Shape of the system

```
┌─────────────────────────────────────────────────────────────────────┐
│                            Clients                                  │
│                                                                     │
│   apps/web          Next.js 16 · React 19 · Tailwind 4 · shadcn/ui │
│   apps/mobile       Expo 58 · React Native 0.88 · NativeWind 4     │
└─────────────────────────────────────────────────────────────────────┘
              │                            │
              │  NEXT_PUBLIC_CONVEX_URL    │  EXPO_PUBLIC_CONVEX_URL
              │  (public, no secrets)      │  (public, no secrets)
              └──────────────┬─────────────┘
                             ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      Convex deployment                               │
│                                                                     │
│   convex/schema.ts      table + index definitions                    │
│   convex/*.ts           queries, mutations, domain guards             │
│   convex/lib/auth.ts    identity resolution and permission checks    │
│                                                                     │
│   ┌───────────────────────────────────────────────────────────────┐ │
│   │                    Convex database                            │ │
│   │  users · agencies · agentProfiles · properties · inquiries   │ │
│   │  favorites · tenants · leases · payments · maintenance       │ │
│   │  notifications · auditLogs · propertyDocuments               │ │
│   └───────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────┘
                             ▲
                             │  imported by
┌─────────────────────────────────────────────────────────────────────┐
│                       Shared packages                                │
│                                                                     │
│   @webinfo-net/shared         types · constants · Uganda utilities   │
│   @webinfo-net/validation     Zod schemas (client + server)         │
│   @webinfo-net/business-logic permissions · pricing · tenancy        │
│   @webinfo-net/design-tokens  colours · spacing · typography        │
└─────────────────────────────────────────────────────────────────────┘
```

### The three rules that keep this coherent

1. **One source of truth per concern.** A validation rule exists once, in
   `packages/validation`. A permission rule exists once, in
   `packages/business-logic`. A brand colour exists once, in
   `packages/design-tokens`.
2. **The backend is the authority.** Clients validate for fast feedback; the
   backend re-validates because it cannot trust the client.
3. **The agency is the tenant boundary.** Every piece of agency-owned data is
   scoped by `agencyId` and every query filters on it.

---

## 2. Monorepo layout

### Workspace packages

| Path                      | Package name                  | Purpose                                    |
| ------------------------- | ----------------------------- | ------------------------------------------ |
| `apps/web`                | `@webinfo-net/web`            | Next.js 16 application                     |
| `apps/mobile`             | `@webinfo-net/mobile`         | Expo application (Android + iOS)           |
| `packages/shared`         | `@webinfo-net/shared`         | Domain types and Uganda-specific constants |
| `packages/validation`     | `@webinfo-net/validation`     | Zod schemas                                |
| `packages/business-logic` | `@webinfo-net/business-logic` | Pure domain rules                          |
| `packages/payments`       | `@webinfo-net/payments`       | Provider-independent payment rules         |
| `packages/design-tokens`  | `@webinfo-net/design-tokens`  | Design system tokens                       |
| `convex`                  | `@webinfo-net/convex`         | Backend source                             |

Packages are consumed as **compiled ESM** (`dist/`), not as raw TypeScript.
Turborepo builds them in dependency order (`dependsOn: ["^build"]`), so
`pnpm build` always produces fresh artifacts before the apps compile.

The dependency graph is acyclic and one-directional:

```
shared ──► validation ──► business-logic ──► apps
   │            │              │
   └────────────┴──────────────┴──► payments ──► apps
   └──────────────► design-tokens ──────────────► apps
```

`business-logic` depends on `shared` but not on `validation`, so domain rules
can be reused in contexts where no schema is needed. `payments` depends on
`shared` only, and `validation` depends on it for the payment vocabulary, so
the two can never disagree about which providers exist or which states a
payment may hold.

---

## 3. Shared packages

### `@webinfo-net/shared`

Holds everything both platforms must agree on:

- **Domain types** (`types/domain.ts`) mirror the Convex schema one-to-one, so
  a Convex document can be passed straight to a React component.
- **Constants** (`constants/`) hold the Uganda vocabulary: districts, property
  types, amenities, payment periods, currency, phone prefixes — and the one
  table that says which dashboard each role belongs to
  (`constants/dashboard.ts`), so the backend, the website and the phone cannot
  disagree about it.
- **Utilities** (`utils/`) hold the formatting rules: UGX currency, East
  Africa Time dates, Ugandan phone normalisation, slugs.

Keeping these here rather than duplicating them in each app means a district
added once appears on the web, on mobile and in the backend.

### `@webinfo-net/validation`

Zod 4 schemas for every input the product accepts: sign-up, agency creation,
listing creation and search, leases, payments, maintenance requests and
inquiries.

These run in **two** places:

- In the client, to give a user immediate feedback on a form.
- In the backend, as the authoritative check before anything is written.

Because both use the same schema, the two can never disagree about what a
valid rent amount is.

### `@webinfo-net/business-logic`

Pure, dependency-free functions that encode the rules of the business:

| Module           | Responsibility                                       |
| ---------------- | ---------------------------------------------------- |
| `permissions.ts` | The permission matrix and the tenancy guard          |
| `pricing.ts`     | Commission, platform fees, rent escalation, deposits |
| `listings.ts`    | Filtering, sorting and visibility rules for listings |
| `tenancy.ts`     | Billing periods, arrears, renewals, occupancy        |

These functions are pure on purpose: the same `filterProperties` runs in a
Convex query, in a server component, and in an optimistic client update.

### `@webinfo-net/design-tokens`

The design system. `src/tokens.ts` is the source of truth and the build emits
two artifacts from it:

- `dist/tokens.css` — a Tailwind CSS v4 `@theme` block plus the raw
  `--wi-*` custom properties. Used by the web app.
- `dist/tailwind-preset.json` — a Tailwind CSS v3 preset. Used by the mobile
  app.

The JSON form is deliberate: it can be `require()`d from any module system, so
Metro and the Tailwind config loader never hit an ESM interop problem.

---

## 4. Web application (`apps/web`)

Next.js 16 with the App Router.

- **Server-first.** Route handlers and server components are the default;
  `'use client'` is opt-in and used only where interaction demands it.
- **Tailwind CSS 4** with a CSS-first `@theme`. The shadcn/ui semantic layer
  (`--background`, `--primary`, `--border`…) is defined in `globals.css` and
  points at the shared tokens, so re-theming the product is a token change.
- **Convex** is wired through `ConvexClientProvider`. When no deployment URL is
  configured the provider is skipped and the app still renders — useful for
  UI work before the backend exists.
- **shadcn/ui** components live in `src/components/ui`. They are copied into
  the repository (the shadcn model) so they can be adapted to the brand rather
  than being locked to upstream defaults.

**Routing convention:** `/listings`, `/listings/[id]`, `/agencies`,
`/agencies/[slug]`, `/dashboard/*`, `/auth/*`.

---

## 5. Mobile application (`apps/mobile`)

Expo SDK 58 with Expo Router and the New Architecture enabled.

- **Expo Router** provides file-based routing under `app/`. The `(tabs)` group
  is the tab shell; `property/[id]` is a stack screen.
- **NativeWind 4** provides Tailwind classes in React Native via a
  `className` prop. `babel-preset-expo` is configured with
  `jsxImportSource: 'nativewind'` and the `nativewind/babel` preset.
- **Reanimated 4** backs the CSS interop. Its Babel plugin ships in
  `react-native-worklets`, so `react-native-worklets/plugin` is registered
  **last** in `babel.config.js` — the order matters.
- **Metro** is configured for the monorepo: `watchFolders` covers the
  workspace root, `nodeModulesPaths` resolves from both the app and the root,
  and `unstable_enableSymlinks` is enabled because pnpm links workspace
  packages with symlinks.

### Why Tailwind 3 on mobile and Tailwind 4 on web

NativeWind 4 is built against Tailwind CSS v3 — `react-native-css-interop`
declares a peer dependency of `tailwindcss: "~3"`. NativeWind 5 would allow
Tailwind 4, but it is still an RC and this foundation targets stable
releases only.

Rather than pin the whole repository to an older Tailwind, each platform uses
the Tailwind major its styling engine officially supports, and
`@webinfo-net/design-tokens` bridges them. The trade-off is deliberate and
confined to one package.

---

## 6. Backend (`convex/`)

### Structure

```
convex/
├── schema.ts        Tables, validators and indexes
├── lib/auth.ts      Identity resolution and permission guards
├── properties.ts    Public search, listing reads and writes
├── agencies.ts      Agency registry
├── inquiries.ts     Customer enquiries and notifications
├── viewings.ts      The viewing module: booking, lifecycle, schedules
├── maps.ts          Google Maps Platform, and the address gate
├── users.ts         The signed-in user's profile
└── _generated/      Produced by `convex dev` (git-ignored)
```

### Function style

Functions are declared with `queryGeneric` / `mutationGeneric` from
`convex/server` rather than the generated `./_generated/server` module. This
means:

- The backend type-checks **before** a Convex deployment exists, so
  `pnpm typecheck` works on a fresh clone.
- There is no generated code in the repository to drift out of date.

`convex dev` still generates `_generated/` locally, and switching to the
generated builders later is a one-line import change per file.

### Query patterns

Reads use **index scans**, never full-table filters, so the cost stays
predictable as the table grows:

```ts
await ctx.db
  .query('properties')
  .withIndex('by_agency_status', (q) =>
    q.eq('agencyId', agencyId).eq('status', 'published'),
  )
  .paginate({ numItems: 24, cursor });
```

Every agency-scoped query filters on `agencyId` first. There is no code path
that reads another agency's rows.

---

## 7. Data flow

### Listing search

```
User types filters
   │
   ├─► client: searchPropertiesSchema.parse(...)     → immediate feedback
   │
   └─► convex: listProperties.query(filters)
              ├─ requireUser / getOptionalUser       → identity
              ├─ index scan on by_status             → published rows
              ├─ filters applied server-side         → authoritative result
              └─ cursor + hasMore                    → pagination
```

### Creating a listing

```
Agent submits the form
   │
   ├─► client: createPropertySchema.parse(...)       → inline errors
   │
   └─► convex: createProperty.mutation(...)
              ├─ requireUser(ctx)                     → must be signed in
              ├─ createPropertySchema.parse(...)      → re-validated
              ├─ requireAgencyAccess(..., 'property:create')
              │                                        → must belong to the agency
              └─ ctx.db.insert('properties', ...)     → written as a draft
```

A listing is always created as `draft`. It becomes `published` only after a
member with `property:publish` moves it through the lifecycle, which is where
moderation happens.

---

## 8. Build and deployment

### Turborepo pipeline

| Task        | Depends on | Notes                                          |
| ----------- | ---------- | ---------------------------------------------- |
| `build`     | `^build`   | Packages build before apps; outputs are cached |
| `dev`       | `^build`   | Persistent, never cached                       |
| `lint`      | `^build`   | Runs after dependencies are built              |
| `typecheck` | `^build`   | Same                                           |
| `clean`     | —          | Removes build output                           |

### Deployment targets

| Target  | Command                                        | Notes                                                |
| ------- | ---------------------------------------------- | ---------------------------------------------------- |
| Web     | `pnpm --filter @webinfo-net/web build`         | Standalone output, deploy to Vercel or any Node host |
| Mobile  | `pnpm --filter @webinfo-net/mobile build`      | Produces an Android JS bundle via `expo export`      |
| Backend | `pnpm --filter @webinfo-net/web convex deploy` | Pushes functions and schema                          |

---

## 9. Key decisions and their rationale

| Decision                               | Rationale                                                 | Cost accepted                                  |
| -------------------------------------- | --------------------------------------------------------- | ---------------------------------------------- |
| pnpm + Turborepo                       | Strict, isolated dependencies; fast cached builds         | Workspace packages must be built               |
| Packages ship compiled ESM             | Works identically in Next, Metro and Node                 | One build step per package                     |
| Tailwind 3 on mobile, 4 on web         | Each platform uses the Tailwind major its engine supports | One extra build artifact in the tokens package |
| Zod schemas shared client/server       | A rule cannot drift between form and API                  | Backend must re-validate (intended)            |
| `agencyId` on every owned table        | Multi-tenancy is structural, not a filter bolted on later | Every query must be scoped                     |
| Listings created as `draft`            | Moderation gate before anything goes public               | Extra publish step                             |
| `queryGeneric` over generated builders | Backend type-checks without a deployment                  | `_generated` still produced by the CLI         |
| No font CDN                            | Builds must work offline and on CI                        | System font stack until assets are self-hosted |
| No committed credentials               | Nothing to leak, nothing to rotate                        | Setup requires `convex dev` once               |

---

## 10. Extending the system

**Add a field to a listing**

1. Add it to `packages/shared/src/types/domain.ts`.
2. Add the validator to `convex/schema.ts`.
3. Add it to `createPropertySchema` in `packages/validation/src/property.ts`.
4. Add it to the insert in `convex/properties.ts`.

**Add a permission**

1. Add it to `PERMISSIONS` in `packages/business-logic/src/permissions.ts`.
2. Map it to a role in `ROLE_PERMISSIONS`.
3. Check it with `can(...)` in the Convex mutation.

**Add a design token**

1. Change `packages/design-tokens/src/tokens.ts`.
2. Rebuild the package — `tokens.css` and `tailwind-preset.json` regenerate.
3. Both platforms pick it up with no further edits.

---

## 11. The viewing credit engine

A customer makes one payment and receives _credits_. One credit authorises one
eligible physical property viewing. The engine that keeps that promise is
spread across four places, each with one job.

| Place                                    | Job                                                                                                                                          |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/business-logic/src/credits.ts` | The rules, as pure arithmetic: the three balances, what each movement does, and which listings a package reaches. No database, no framework. |
| `convex/lib/credits.ts`                  | The write side: every movement of a credit goes through one door, writes its ledger entry, and patches the counters — in one transaction.    |
| `convex/lib/passSettlement.ts`           | The **only** place credits are created: one entitlement and one ledger entry, in one atomic step, for one settled payment.                   |
| `convex/passPayments.ts`                 | The manual confirmation an agency records for a cash payment or a bank transfer.                                                             |
| `convex/payments.ts`                     | The provider gateway. A settled gateway payment issues its credits through the same door.                                                    |
| `convex/passBookings.ts`                 | Reserve, consume, release — the credit lifecycle of a booking.                                                                               |
| `convex/passWallet.ts`                   | The customer's wallet and the audit view over the ledger.                                                                                    |

### The three balances

```
total = available + reserved + consumed
```

A booking _reserves_ a credit rather than spending it: the customer still owns
it, it is simply spoken for. It becomes _consumed_ when the viewing happens and
is _released_ when the booking is cancelled. That is why the wallet shows four
numbers rather than one.

### The rules the engine enforces

1. Only a verified payment issues credits. `convex/lib/passSettlement.ts` is the
   only function that creates an entitlement, and both the manual confirmation
   and the provider gateway call it.
2. One payment issues credits exactly once. The payment reference is the
   idempotency key: a payment that has already settled returns the entitlement
   it created and issues nothing further.
3. One credit authorises one eligible viewing. Eligibility is the package's
   scope (which agencies) and its eligible listings (which properties).
4. Booking reserves a credit; a completed viewing consumes it; an eligible
   cancellation releases it.
5. An expired pass cannot be used for a new booking.
6. Every movement is recorded on an append-only ledger, and the balance of a
   pass can always be re-derived from its entries (`passWallet.verifyLedger`).
7. Credits cannot be edited from outside: there is no mutation that writes a
   balance directly, and the frontend only ever calls the functions above.

### Why expiry is settled separately

An expired pass cannot be used for a booking, and that booking is _refused_ —
but a Convex mutation that throws loses everything it wrote, so the expiry
would be rolled back with the refusal. Recording the expiry is therefore its
own successful operation, `passWallet.expireEntitlements`, which the holder or
the agency may call.

### The same trap in authentication

`auth.signIn` has the same shape: it records the failed attempt _before_ it
refuses the caller, so it returns the refusal as a value rather than throwing
it. Throwing would throw away the very record that counts the attempts, and
the account would never lock. The web route turns that value back into the
same HTTP 401 it always returned.

---

## 12. The payment gateway

The platform takes money through four kinds of provider — MTN Mobile Money,
Airtel Money, a bank transfer and a card — for five kinds of thing: a viewing
pass, rent, an agency subscription, a property management fee and an
authorised transaction.

The providers disagree about everything, so each one sits behind an **adapter**
and the rest of the system speaks one language. Adding a provider is a new
adapter, never a new branch through the payment code.

| Place                                     | Job                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `packages/payments/src/types.ts`          | The vocabulary: providers, methods, states, purposes, and the adapter contract every provider fulfils. |
| `packages/payments/src/state.ts`          | The payment state machine — which state may move to which, and which are terminal.                     |
| `packages/payments/src/idempotency.ts`    | The three idempotency keys, and the digest that recognises a redelivered callback.                     |
| `packages/payments/src/signature.ts`      | HMAC-SHA256 over the raw bytes, and a constant-time comparison.                                        |
| `packages/payments/src/reconciliation.ts` | The arithmetic that compares the platform's books with the providers'.                                 |
| `convex/lib/payments/`                    | One adapter per provider, the registry that chooses between them, and the sandbox.                     |
| `convex/payments.ts`                      | The gateway: start, read, settle, refund, receipt, history.                                            |
| `convex/paymentReconciliation.ts`         | The administrator's dashboard, and the actions behind it.                                              |

### The rules it enforces

1. **The server prices the payment.** A client may ask for a payment; it may
   not say what the payment is worth. The amount comes from the package, the
   invoice or the subscription being paid for.
2. **Only the server may settle a payment.** A payment reaches `succeeded`
   when a _verified_ provider callback or a server-side status check says so.
   There is no function that takes a client's word for it.
3. **A callback is checked on the server**, against the provider's secret, over
   the raw bytes of the body. A missing signature is a failed signature.
4. **Idempotency, three times over** — the request to pay, the provider's
   callback and the provider's settlement each have their own key.
5. **Credits follow money.** The credits are issued inside the settlement, and
   only after the provider's amount has been checked against the amount that
   was asked for.
6. **Credentials never leave the backend.** They are read from the environment
   at call time and are never written to the database or to a query result.
7. **A deployment taking real money refuses rather than pretends.** With
   `PAYMENT_GATEWAY_MODE=live`, a provider whose credentials are missing is
   _disabled_, not downgraded to a simulation.

### The sandbox is not a mock

A sandbox payment produces each provider's **own wire format**, signed the way
that provider signs, and is delivered through exactly the same code path as a
real callback. The sandbox therefore proves the parsing and the signature
check, rather than proving that a mock agrees with itself.

See [`docs/architecture/payment-gateway.md`](docs/architecture/payment-gateway.md)
for the full design and
[`docs/architecture/payments-provider-status.md`](docs/architecture/payments-provider-status.md)
for which providers are operational and which are still in sandbox mode.

---

## 13. The viewing module

A viewing is the one thing on the platform that puts a person in a physical
place, so the rules around it are stricter than anywhere else.

### Where the rules live

| Place                                     | Job                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `packages/business-logic/src/viewings.ts` | The rules, as pure functions: the status machine, the slot arithmetic, the conflict check, the address gate. No database. |
| `packages/validation/src/viewing.ts`      | The shapes every input must have, shared by the apps and the backend so the two cannot disagree.                          |
| `convex/viewings.ts`                      | The module: booking, confirming, moving, cancelling, attendance, feedback, follow-up, schedules and reminders.            |
| `convex/maps.ts`                          | Google Maps Platform, and the decision about who may be told exactly where a listing is.                                  |
| `convex/lib/viewingBookings.ts`           | The parts both booking flows share: the presenter, the actor check, the transition guard and the occupied window.         |

### The lifecycle

```
requested ──► confirmed ──► in-progress ──► completed
    │             │                             │
    │             └──► rescheduled ──► confirmed │
    ▼                     │                       ▼
cancelled ◄───────────────┘                   no-show
```

The transitions are a table, and a booking that is asked to move somewhere it
cannot go is refused rather than quietly ignored.

### One appointment, several properties

A customer may pick several listings and see them in one trip. The request
carries a list of properties and a single slot, and the backend writes one
booking per property — each holding its own credit, because one credit buys
one property viewing — all sharing the slot and the agent.

### Nothing occupies the same slot twice

The slots on offer are generated from the agent's working hours
(`viewingAvailability`) and then have the taken ones removed. A booking that
is cancelled, completed or missed has given its slot back, so the slot returns
to the pool.

### The address is not public

The exact address of a listing is released to exactly two kinds of viewer: the
agency's own staff, and a customer who holds a **confirmed** viewing with a
pass that is still valid. Everybody else — another customer, a visitor who is
not signed in, a customer whose pass has expired, a customer whose booking was
cancelled — is shown an approximate point, moved a few hundred metres away,
with the circle that shows how far it might be.

The decision is made on the server, before any coordinate is written into a
response and before any request is made to Google Maps:

```
convex/maps.ts ──► resolveMapAccess ──► exact | approximate
                          │
                          └──► the Google Routes API, with the secret key
```

The browser key is public — anybody who opens the page has it — so a route to
an exact address could not be protected in the browser. The server key is
secret, and it is only used once the gate has passed.

### Two Google Maps keys

| Key                               | Where it lives | What it may do                                                                   |
| --------------------------------- | -------------- | -------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | The browser    | Draw the map, put the pins on it, and work out a route to the point it was given |
| `GOOGLE_MAPS_SERVER_KEY`          | The server     | Work out the route to a listing — only for a caller the gate has cleared         |

Without the browser key the map is replaced by a link to Google Maps. Without
the server key the address is still shown to a confirmed viewing, but the
turn-by-turn route is not worked out on the server.

### Where the route is worked out

The **destination** is always decided on the server, by the gate above. Where
the route itself is computed depends on what the project has switched on:

| Where       | What it calls                   | Needs                                      |
| ----------- | ------------------------------- | ------------------------------------------ |
| The browser | `google.maps.DirectionsService` | The Maps JavaScript API and the Routes API |
| The server  | The Routes API, v2              | The Routes API                             |

Both need the **Routes API**. The legacy Directions API is closed — Google
answers it with `REQUEST_DENIED` for any project that has not migrated — and
the JavaScript API's own Directions service is now backed by the Routes API
too, so a project without it can draw the map but cannot draw a route.

Neither path leaks anything the gate has not already allowed: the browser is
only ever given the point it is allowed to know, and it routes to that point
and no other. The link that opens Google Maps for turn-by-turn navigation is
built from that same point, and works whether or not a route could be
computed.

### The public map plots approximate positions too

The public map (`/map`) plots every published listing at once, which is
exactly the shape of thing that lets somebody work out where homes are. So
`properties:listPropertiesOnMap` returns each listing at a point a few hundred
metres from the true one, with the radius alongside it, and the map draws the
circle that shows how far the property might really be. The viewport is
matched against the **true** coordinates, so the set of listings is right even
though the pins are not exact.

### The reminders

A reminder is written when the booking is confirmed and fired later by
`viewings:runViewingReminders`: one the evening before, one on the morning of
the viewing. A viewing that was cancelled or moved is not worth reminding
anybody about, and the sweep skips it.

---

## 14. The rental management module

The property management half of the platform: tenants, leases, rent,
maintenance and the statements that go to landlords.

### Where the rules live

The arithmetic of rent collection is in
[`packages/business-logic/src/rental.ts`](./packages/business-logic/src/rental.ts),
which is pure and knows nothing about Convex:

| Rule                             | Function              |
| -------------------------------- | --------------------- |
| Which periods a lease bills for  | `buildRentPeriods`    |
| When a period falls due          | `computeDueDate`      |
| How late it is                   | `daysLate`            |
| What the late fee is             | `computeLateFee`      |
| What an invoice's status is      | `deriveInvoiceStatus` |
| What the lease owes              | `computeArrears`      |
| How close the lease is to ending | `leaseExpiryStatus`   |
| What a renewal would run on      | `renewalTerms`        |
| How a deposit is settled         | `settleDeposit`       |
| What a landlord is left with     | `computeNetIncome`    |

Every caller derives its answer from these, so the arrears report, the
tenant's balance screen and the invoice generator cannot disagree with one
another.

The backend modules are `convex/tenants.ts`, `convex/leases.ts`,
`convex/rent.ts`, `convex/maintenance.ts`, `convex/portfolio.ts` and
`convex/financials.ts`.

### An invoice is not a payment

This is the distinction the whole module turns on. An **invoice** says what
was owed for a period; a **payment** is the transaction that records money
changing hands. They are separate records and are never merged — the balance
on an invoice is the difference between the two.

Only a `completed` payment reduces a balance. A `pending` payment is a
promise, a `failed` one never happened and a `reversed` one has been taken
back. A payment of `kind: 'deposit'` is money held against the lease and does
not reduce the rent owed.

The consequence is that an income statement always reports two figures — what
was billed and what was collected — and never one figure that conflates them.
An agency that reported money it had been billed for as though it had been
paid would be wrong in the direction that matters.

### When rent falls due

A rent schedule says when rent is charged and what happens if it is late: the
day of the month it falls due, how many days of grace there are, and the late
fee.

The due date is the `dueDayOfMonth` of the month the billing period begins.
When a lease starts after that day — one starting on the 20th with rent due on
the 15th — the due date moves to the same day in the following month, because
the earlier date has already passed and charging rent before the tenancy
began would be wrong.

A period that ends part way through the lease is charged **pro rata**. A
tenancy of fifteen days in its last month does not cost a whole month's rent,
and billing it as though it did would be the sort of thing a tenant rightly
complains about.

### A late fee is charged once

When a period is invoiced, the fee that applies at that moment is added to
the invoice and recorded in `lateFee`. The arrears calculation then reads
the invoice rather than working the fee out again — so a period that has
been billed is never charged twice for the same lateness, and the invoice
stays the authority on what is owed.

### The schedule is separate from the lease

The terms of _collection_ live on a `rentSchedules` row rather than on the
lease itself. Changing them closes the old schedule off and opens a new one,
so the terms that applied to each period are still on record, and a lease
that was written before the schedule existed is still billed on the terms on
the lease rather than going unbilled.

### A renewal is agreed before it becomes a lease

The offer and the lease it turns into are separate records. A tenant can
decline a renewal, and the old lease then expires on its own terms; the
renewed lease runs straight on from the old one, so there is no gap in which
the tenant has no tenancy at all.

### What a landlord sees

A landlord with an account sees their own portfolio: the properties they own,
whether they are let, and what those properties earned. They do **not** see
the tenants' names, their phone numbers or their identity documents. The
agency holds that; the landlord's interest is in the rent.

A statement stores its totals rather than recomputing them, because a
statement is a document the landlord is given: the figures it carries must
stay as they were when it was issued, even if the underlying records are
corrected afterwards.

### The money is behind the strictest permissions

Financial records are the most sensitive figures on the platform. Reading an
income statement needs `report:read`; writing an invoice needs
`invoice:manage`; recording a payment needs `payment:record`. An ordinary
agent holds none of them, so the money is out of reach of the people who
answer the phone.

Every function that moves money writes to the audit trail, because a rent
ledger that cannot be explained is a rent ledger nobody will trust.

### The clock is held still for the tests

Rent collection turns on dates: a lease expires, a period falls late, a
reminder goes out. Those rules cannot be tested honestly against a clock that
moves while the test runs, so `now()` is centralised in
[`convex/lib/session.ts`](./convex/lib/session.ts) and the test suite holds
it at a fixed moment.

### Where each side of the platform sees it

The agency's side is on the web: `/dashboard/tenants`, `/dashboard/leases`,
`/dashboard/rent`, `/dashboard/maintenance` and `/dashboard/financials`.
Each one is behind the permission that guards the data behind it, so a
membership scoped to assigned properties sees only its own properties and an
ordinary agent sees none of the money.

The tenant's side is on the phone, on the `/tenancy` screen: the lease, the
balance, the bills, the payments, the faults they reported, what the agency
has told them, and the renewal offer waiting for an answer.

A landlord's side is the portfolio: the properties they own, whether they are
let, and what those properties earned.

---

## 15. The transaction and commission modules

A deal on the platform is a pipeline, and two modules carry it:

```
offer → counter-offer → acceptance → agreement → document → signature →
payment → completion → commission → approval → settlement
```

The first module is the transaction (`convex/transactions.ts` and
`convex/agreements.ts`); the second is the commission engine
(`convex/commissions.ts`).

### Where the rules live

The money side of the platform follows the same rule as the rent side: the
rules live in one place and every side of the platform reads them from there.

- **How much a deal is worth and how it is split** —
  [`packages/business-logic/src/commission.ts`](../packages/business-logic/src/commission.ts).
  Pure functions, no database, no clock. The gross, the split, the rounding,
  the rule resolution and the lifecycle transitions all live here, so the
  same figure comes out whichever way it is asked for.
- **What the platform will let happen** — the Convex modules, which check
  permissions, write the records and refuse the moves that are not allowed.
- **What the reader sees** — the web pages, which show the figures the
  backend produced and offer only the actions that apply.

### The history is written down, not inferred

Every step of a negotiation appends a row to `offerEvents`. Nothing rewrites
an event and nothing is inferred from the current state of an offer, so a
reader can see what was offered, what was countered and by whom, and when.
That is what makes the negotiation history evidence rather than commentary.

### A deal is only complete when the paperwork is done and the money has arrived

Accepting an offer opens a transaction; it does not complete it. Completion
requires three things:

- the agreement has been executed — every requested signature given;
- the final payment has been received;
- nothing else on the deal is still outstanding.

Until all three hold, the transaction stays in its current stage. The stage
field is the single answer to "how far along is this deal?", and it is
advanced by the thing that actually happened — a signature moves it to
`signing`, a paid final payment moves it to `awaiting-payment`.

### A commission is settled only by an authorised settlement

The commission engine has one rule above all the others. A commission is
`calculated` when the figures are worked out, `pending-approval` when
somebody has been asked to look at it, `approved` when they have, `payable`
when it has entered a settlement run, and `settled` when the money moved.

Only the last of those needs a document behind it. A settlement statement
lists the commissions it covers, and it has to be authorised by a person
before any of them can be marked paid. The backend refuses to settle a
commission that no authorised statement covers, and refuses to pay against a
statement that has not been authorised. There is no path into the ledger
that skips the check, because the check lives in the mutation rather than in
the caller.

### Every figure can be reproduced

A commission record points at the calculation that produced it, and the
calculation keeps the rule and the inputs exactly as they were. Change the
rule tomorrow and last month's figures still say how they were reached — the
snapshot is in the record, not in the rule.

A rule is therefore never edited in place: changing one writes the new
version and switches the old one off, so the figures calculated under it stay
explainable. A rule is never deleted either, for the same reason.

### The shares are shares of one pot

An arrangement names up to five beneficiaries — the platform, the agency, the
lead agent, a co-agent and a referral partner — and each of them takes a
share of the same commission. Percentage shares are percentages of the gross
and cannot add up to more than a hundred; fixed shares are amounts taken off
it. Whatever is left over is the agency's own, and the engine states it
rather than losing it.

A rule is written once and applies to every deal, so it cannot know which
agent will run it. An agent's share is therefore written without a name, and
the name is filled in from the people on the deal: the lead agent first, then
the co-agents. A share that cannot be bound to anybody is dropped rather than
left nameless, because money with no recipient is not money that can be paid.

### The dashboard is worked out, never stored

Every total on the commission dashboard — what has been earned, what is still
owed, what has been paid — is derived from the ledger records at the moment
it is asked for. Nothing stores a running total, so the figures cannot drift
away from the records they describe.

### Where each side of the platform sees it

The agency's side is on the web: `/dashboard/transactions` for the pipeline
and the deal itself, `/dashboard/commissions` for the ledger, the approvals
and the settlements, and `/dashboard/commissions/rules` for the rules the
agency works to.

The beneficiary's side is the statement in the same ledger: an agent, a
co-agent or a referral partner sees what they have earned, what is waiting
for approval and what has been settled.

---

## 16. The subscription and billing system

Independent property agencies subscribe to WEB INFO-NET and operate through it.
This section describes how that subscription is modelled, sold, enforced and
settled.

### A plan is configuration, not code

A plan is a row in the `plans` table. It carries:

- the **price**, monthly and annual;
- the **allowances** — how many properties, published listings, team members,
  branches, landlord records, viewings a month and report exports a month;
- the **capabilities** it unlocks — viewing management, landlord management,
  advanced reports, branding, multiple branches, advanced permissions, advanced
  analytics, priority support, advanced integrations, custom limits;
- the **trial length** and the **grace period**;
- its **rank** in the ladder.

Nothing in the enforcement code refers to a plan by name. The code reads the
allowances and the capabilities off the plan the agency bought, so an
administrator can change a price, raise an allowance, turn a capability on or
off, or add a plan the platform has never heard of, without a deployment.

The three plans the platform ships with — Starter, Professional and Enterprise
— are rows in that table, installed by `plans.seedDefaultPlans` and editable
from `/admin/plans`. The numbers in the seed are _starting values_, not rules.

The **rank** is what makes "upgrade" mean something. It is deliberately
separate from the price: an administrator may price a plan however they like,
but the ladder decides which plan is bigger. When two plans sit at the same
rank — which happens when an administrator prices a side-grade at the same
level — the price breaks the tie.

### A subscription is a state machine

```
                    ┌──────────► cancelled ──┐
                    │                        │ period ends
   register ──► trialing ──► active ──► grace ──► expired
                    │            │  ▲         │
                    │            │  └─────────┘ payment confirmed
                    │            │
                    └────────────┴────────► past-due
```

The stored status says what was _done_; the derived status says what is _true
now_. The derivation lives in
[`packages/business-logic/src/subscriptions.ts`](../packages/business-logic/src/subscriptions.ts)
and is applied on every read, so a subscription cannot quietly keep working
after its period ended even if no sweep has run.

| Status      | What it means                                                  |
| ----------- | -------------------------------------------------------------- |
| `trialing`  | On a trial that has not ended.                                 |
| `active`    | Paid up and inside its period.                                 |
| `grace`     | The period ended and nobody was billed yet. Read-only.         |
| `past-due`  | The period ended and an invoice is outstanding. Read-only.     |
| `cancelled` | The agency asked to stop. It runs until the end of the period. |
| `expired`   | Over. The plan's allowances are withdrawn; the data is not.    |

`grace` and `past-due` are both read-only, and the difference is whether the
platform knows money is owed — which it does when an invoice is outstanding.

### Expiry withdraws service, never data

This is the rule that shapes everything else.

**No code path in the platform deletes an agency's data because a payment
failed.** When a subscription lapses, the agency's listings, leases, tenants,
landlords, customers and team records stay exactly where they are, and stay
readable. What stops is the writing.

That is why the enforcement is a _write_ gate rather than a _read_ gate. The
backend refuses the mutation; the query still returns the data. The agency's
own subscription screen is where it finds out, and it leads with a renewal
rather than an apology.

The test that matters most is in
[`convex/test/subscriptionEnforcement.test.ts`](../convex/test/subscriptionEnforcement.test.ts):
an expired agency cannot add a listing, cannot hire, cannot record a landlord
and cannot change its branding — and every record it had is still there.

### Where the enforcement lives

| File                                           | What it does                                         |
| ---------------------------------------------- | ---------------------------------------------------- |
| `packages/business-logic/src/subscriptions.ts` | The rules. Pure, no database, no clock.              |
| `convex/lib/subscriptions.ts`                  | The bridge: loads records, measures usage, refuses.  |
| `convex/plans.ts`                              | The catalogue, and the administrator's editor.       |
| `convex/subscriptions.ts`                      | The lifecycle: register, change, cancel, renew, pay. |
| `convex/saas.ts`                               | The platform's own view of every subscription.       |

The checks the backend applies:

- `requireWriteAccess` — the agency may write at all. Refused in `grace`,
  `past-due`, `expired`, and after a cancellation has taken effect.
- `assertWithinLimit` — one more of something fits inside the allowance.
- `requireCapability` — the agency's plan includes this feature.

They are called by the mutations themselves — `properties.createProperty`,
`memberships.inviteMember`, `crm.createLandlord`,
`agencyAdmin.updateAgencyBranding`, `viewings.setViewingAvailability`,
`branches.createBranch` — not by the interface. Hiding a button is a courtesy;
refusing the mutation is the enforcement.

### Usage is measured, never counted

The allowance counters are worked out from the agency's own records at the
moment they are asked for: the listings it holds, the ones that are published,
the members who are active, its branches, its landlord records, the viewings
it booked this month.

Nothing stores a running total, because a counter that drifts is worse than no
counter at all. A change to the agency's records is reflected the next time
anybody asks, and the answer cannot disagree with the data it describes.

### Moving between plans

An **upgrade** takes effect at once. The agency gets the bigger allowances
immediately and is charged the difference for the days left on the period it
has already paid for. An upgrade during a trial starts the first paid period
in full, because a trial has not been paid for and so there is nothing to
credit against it.

A **downgrade** waits until the end of the period already paid for, so the
agency keeps what it bought. It is refused while the agency is using more than
the smaller plan allows — moving down would silently put the agency over its
new allowance. The agency must reduce its usage first, or a platform
administrator can force the change.

Which of the two it is comes from the two plans' ranks, worked out on the
server. The screen does not get to say "upgrade" and mean something the
backend disagrees with.

### Money is kept in three places, on purpose

- `subscriptionInvoices` — what is owed for a period.
- `subscriptionPayments` — the transaction that records money changing hands.
- `subscriptionEvents` — what happened to the subscription, and why.

They are kept apart for the same reason the rent invoices and rent payments
are: an invoice that has been paid is not the same record as the money that
moved, and an operator chasing an overdue invoice needs to see both.

A payment starts life as `pending`. It settles the invoice only when the
provider's own confirmation arrives, and the evidence is kept — the provider's
reference, the digest of the callback and whether the signature checked out —
so that an operator can prove a subscription was paid for without trusting the
row that says it was.

The **digest** is what makes the callback safe to receive twice. The same
callback arriving again settles nothing new; a digest already used against a
different payment is refused outright.

### The renewal experience

A lapsed agency is not locked out of its own account. It sees:

- a **read-only banner** that says what happened and what to do about it, and
  that says plainly that its data is safe;
- a **renewal button** that starts the next period and issues the invoice;
- its **plan catalogue**, so it can see what it would cost to carry on or to
  move up;
- its **invoices, payments and history**, so it can see exactly where it
  stands.

The banner is not confined to the billing screen. `subscriptions:getAccess`
answers "may my agency still write?" and is open to **every member of the
agency** — gated on a live membership rather than on `report:read`, because the
people who need the answer are the ones whose work is being refused, and the
plainest agent does not hold that permission. The agency dashboard reads it and
leads with the notice. A screen that stops accepting changes without saying
why reads as a broken screen.

The access answer deliberately says nothing about money. The price, the
invoices and the payments stay behind `subscription:manage`, which only the
owner holds; what every member gets is whether the agency may write and which
features the plan includes — which the refusal messages already name.

### The platform's own screens

`/admin` is the SaaS administrator's area: recurring revenue, the number of
agencies on each plan, the ones that need attention, and the housekeeping
actions — sweep the subscriptions, put the agencies that have no plan onto
one, install the starting catalogue.

`/admin/plans` is the plan editor: the price, the allowances and the
capabilities, all of it editable. `/admin/subscriptions` is every agency on a
plan, sorted so the ones that need attention come first. `/admin/billing` is
every invoice and every payment, with the button that confirms a pending
payment.

A change to a plan applies to **new subscriptions only**. The agencies already
on it keep the allowances they were sold, because a plan's terms are a promise
and rewriting them after the fact would be a lie.

### The sweep

The sweep is what turns the dates into facts: it expires the subscriptions
that have run out, applies the plan changes that were waiting for the end of a
period, and issues the invoices for the periods that are about to start.

It is a platform-staff action rather than a scheduled job, so that a deployment
without a cron can still be swept by hand — and so that the person who pressed
the button knows that they did.

It never deletes anything. An expired subscription keeps every record it had;
it loses the right to add to them.

---

## 17. The assistants and the automation

WEB INFO-NET has a customer assistant and an agency assistant, and a set of
workflows that keep an agency's records from being forgotten.

The rule they are all built around is one sentence: **the assistant never
states a price, a location or an availability that is not on a real record.**

That is not a guideline the model is asked to follow. It is a property of the
system, and it holds whether or not a language model is installed.

### Where the rules live

| Piece                            | Path                                                |
| -------------------------------- | --------------------------------------------------- |
| The intent parser                | `packages/business-logic/src/ai/searchIntent.ts`    |
| The grounding check              | `packages/business-logic/src/ai/grounding.ts`       |
| The composed answers             | `packages/business-logic/src/ai/assistant.ts`       |
| The provider interface and costs | `packages/business-logic/src/ai/provider.ts`        |
| The questions about figures      | `packages/business-logic/src/ai/analyticsIntent.ts` |
| The backend turns                | `convex/ai/assistant.ts`                            |
| The providers and the limits     | `convex/ai/provider.ts`                             |
| The approval queue               | `convex/ai/approvals.ts`                            |
| The workflows                    | `convex/automation.ts`                              |

### An answer is built in five steps

The question is read into structured filters, the published listings are
searched with those filters, and an answer is composed from the records that
matched. A model is then asked to write the same answer in better words, and
whatever it wrote is checked against the records before it is shown.

The check is the last step, and it is the one that matters. A generated answer
that mentions a price, a room count, a place or an availability the records do
not support is thrown away, and the composed answer stands. The failure is
recorded rather than quietly corrected, because a silent correction hides a
problem that somebody needs to see.

The turn is split across three calls so that a slow provider cannot hold a
database transaction open: prepare in the database, generate on the backend,
finish in the database.

### A budget carries its period

"UGX 800,000 a month" and "UGX 9,600,000 a year" are the same money, and only
the period tells you that. A listing is compared with the customer's budget
on a monthly equivalent, so a yearly listing somebody can plainly afford is
not hidden from them. A budget with no period is read as a monthly figure on
the rent side and as the asking price on the sale side, and the assistant says
which reading it used.

### The key never leaves the server

`AI_API_KEY` is read inside the backend action that makes the call. It is
never written to the database, never returned to a client and never accepted
as a request argument. A caller can ask for an answer; it cannot ask for a
call somewhere else with somebody else's credentials — which is what makes it
safe to expose the customer assistant to the public, where no account is
needed to search.

### The spending limits are checked before the call

The limits live in the database, so they can be changed without a redeployment.
The deployment's budget applies to everyone, and where an agency has set its
own the tighter of the two wins. A call that would take the spending past a
limit is refused rather than made and reconciled afterwards, because by then
the money has gone. Every call writes a row recording its tokens and its
cost, successful or not.

### A person signs off anything that binds

The assistant may draft anything. It may not commit anything that moves
money, says something binding, or speaks to a customer. Those proposals land
in the approval queue, where somebody with the approval permission decides.

What happens on approval depends on what it is. A price change is applied to
the listing, because a price is a field on a record and it can be changed
back. A message is cleared for the agent to send, because a sent message
cannot be unsent. A lease is recorded and handed over, because words put into
a contract bind two parties and the platform will not do that on the strength
of a draft.

### The workflows never speak to a customer on their own

Seven triggers — new enquiries, viewing reminders, payment confirmations, rent
reminders, lease expiry, follow-ups and subscription renewals — each read the
agency's own records. The ones that would write to a customer draft the
message and put it in the approval queue instead. Every run is recorded,
including the ones that did nothing, because a workflow that quietly stopped
running is the kind of thing nobody notices until a customer complains.

See [`docs/architecture/ai-assistants.md`](./docs/architecture/ai-assistants.md)
for the detail.

## 18. Where each role lands

The platform's promise is that a signed-in person opens their own dashboard
and nobody else's. That promise needs one answer, written down once and obeyed
everywhere, and that answer is
[`packages/shared/src/constants/dashboard.ts`](./packages/shared/src/constants/dashboard.ts).

| Role                     | Dashboard | Website             | Phone        |
| ------------------------ | --------- | ------------------- | ------------ |
| `platform-super-admin`   | Platform  | `/admin`            | `/profile`   |
| `platform-support-admin` | Platform  | `/admin`            | `/profile`   |
| `platform-admin`         | Platform  | `/admin`            | `/profile`   |
| `agency-owner`           | Agency    | `/dashboard`        | `/workspace` |
| `agency-admin`           | Agency    | `/dashboard`        | `/workspace` |
| `agency-manager`         | Agency    | `/dashboard`        | `/workspace` |
| `property-manager`       | Agency    | `/dashboard`        | `/workspace` |
| `agent`                  | Agency    | `/dashboard`        | `/workspace` |
| `landlord`               | Landlord  | `/account/landlord` | `/profile`   |
| `tenant`                 | Tenant    | `/account/tenancy`  | `/tenancy`   |
| `buyer`                  | Customer  | `/account`          | `/saved`     |
| `property-seeker`        | Customer  | `/account`          | `/saved`     |
| `customer`               | Customer  | `/account`          | `/saved`     |

**The destination is decided on the server.** `auth:signIn`, `auth:signUp`,
`auth:myAccount` and `auth:currentUser` all answer with the dashboard the
account belongs to, worked out from the role in the database and the live
memberships in it. The browser and the phone are told where to go; they never
decide for themselves, because a client that could pick its own destination
could pick somebody else's.

**Two rules sit behind the table.** A platform role goes to the platform's
area, because that is the work they came for. An agency role goes to the
agency workspace only when the account holds a live membership in an agency —
a person who registers as an agent and has not been invited yet lands on their
own account screen, which says so and says what to do about it.

**A deep link is a convenience, not a door.** A signed-out visitor who clicks
"save this property" is returned to the listing they were on, but only when
that path lies inside the signed-in person's own dashboard. The rule is
`mayLandOn()`, in the same table, and it refuses anything that is not a path
on this site.

The screens themselves are the ones the platform already had for each kind of
person: the agency workspace at `/dashboard`, the platform console at
`/admin`, and the customer's own area at `/account`, `/account/tenancy` and
`/account/landlord`.

---
