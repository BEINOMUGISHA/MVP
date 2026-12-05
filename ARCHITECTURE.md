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
  types, amenities, payment periods, currency, phone prefixes.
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

| Place                                        | Job                                                                                                                        |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `packages/business-logic/src/viewings.ts`     | The rules, as pure functions: the status machine, the slot arithmetic, the conflict check, the address gate. No database.     |
| `packages/validation/src/viewing.ts`          | The shapes every input must have, shared by the apps and the backend so the two cannot disagree.                            |
| `convex/viewings.ts`                          | The module: booking, confirming, moving, cancelling, attendance, feedback, follow-up, schedules and reminders.               |
| `convex/maps.ts`                              | Google Maps Platform, and the decision about who may be told exactly where a listing is.                                     |
| `convex/lib/viewingBookings.ts`               | The parts both booking flows share: the presenter, the actor check, the transition guard and the occupied window.             |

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

| Key                            | Where it lives | What it may do                                                             |
| ------------------------------ | -------------- | -------------------------------------------------------------------------- |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | The browser   | Draw the map, put the pins on it, show the route it was already given      |
| `GOOGLE_MAPS_SERVER_KEY`      | The server     | Work out the route to a listing — only for a caller the gate has cleared    |

Without the browser key the map is replaced by a link to Google Maps. Without
the server key the address is still shown to a confirmed viewing, but the
turn-by-turn route is not worked out.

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
