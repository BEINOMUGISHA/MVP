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
| `packages/design-tokens`  | `@webinfo-net/design-tokens`  | Design system tokens                       |
| `convex`                  | `@webinfo-net/convex`         | Backend source                             |

Packages are consumed as **compiled ESM** (`dist/`), not as raw TypeScript.
Turborepo builds them in dependency order (`dependsOn: ["^build"]`), so
`pnpm build` always produces fresh artifacts before the apps compile.

The dependency graph is acyclic and one-directional:

```
shared ──► validation ──► business-logic ──► apps
   └──────────────► design-tokens ──────────────► apps
```

`business-logic` depends on `shared` but not on `validation`, so domain rules
can be reused in contexts where no schema is needed.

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
