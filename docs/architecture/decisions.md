# Architecture decision records

Decisions that are expensive to reverse, with the reasoning behind them.

---

## ADR-001 — pnpm workspaces with Turborepo

**Status:** accepted

**Context.** The product needs a web app, a mobile app, a backend and four
shared packages, all released together and always in sync.

**Decision.** pnpm workspaces with strict, isolated `node_modules`, orchestrated
by Turborepo.

**Rationale.**

- pnpm's isolated layout guarantees a single copy of React and React Native in
  the tree, which is the most common source of "invalid hook call" bugs in
  React Native monorepos.
- Turborepo caches task output by input hash, so a change in
  `@webinfo-net/shared` invalidates only the builds that depend on it.
- The task graph expresses the build order explicitly instead of relying on
  install order.

**Consequences.** Workspace packages must be built before the apps compile.
Turborepo's `dependsOn: ["^build"]` handles this.

---

## ADR-002 — Shared packages ship compiled ESM

**Status:** accepted

**Context.** The same code runs in Next.js (webpack/turbopack), in React
Native (Metro) and in Convex functions (esbuild). Each has different
module-resolution rules.

**Decision.** Each shared package compiles to `dist/` with `tsc` and is consumed
through an `exports` map. No consumer imports the package's TypeScript source.

**Rationale.**

- A compiled artifact behaves identically in every bundler.
- `transpilePackages` in Next.js and Metro's extra source configuration in
  NativeWind — the two common alternatives — both add bundler-specific
  complexity and have sharp edges.
- Type declarations ship with the package, so consumers get full type
  information.

**Consequences.** A package change requires a rebuild. Turborepo handles this
in the pipeline; in an editor, `pnpm --filter <pkg> build` is enough.

---

## ADR-003 — Tailwind 3 on mobile, Tailwind 4 on web

**Status:** accepted

**Context.** Tailwind CSS 4 is the current major and is the default for new
Next.js projects. NativeWind — the standard React Native Tailwind
implementation — is the styling layer for the mobile app.

**Decision.** The web app uses Tailwind 4 with a CSS-first `@theme`. The mobile
app uses Tailwind 3.4 through NativeWind 4. The shared design tokens bridge
the two.

**Rationale.**

- `react-native-css-interop`, the engine behind NativeWind 4, declares
  `tailwindcss: "~3"` as a peer dependency. Tailwind 4 is not supported by
  the stable NativeWind release.
- NativeWind 5 supports Tailwind 4 but is still an RC. This foundation
  targets stable releases only, so it is not an option yet.
- Pinning the whole repository to Tailwind 3 would put the web app — the
  larger surface — on an older major than it needs.

**Consequences.**

- Two Tailwind majors exist in the tree. pnpm's isolated layout keeps them
  from colliding.
- `@webinfo-net/design-tokens` emits both artifacts from one source:
  `tokens.css` (v4) and `tailwind-preset.json` (v3).
- Revisit when NativeWind 5 reaches stable.

---

## ADR-004 — Zod schemas shared between client and server

**Status:** accepted

**Context.** The same inputs arrive at the web form, the mobile form and the
Convex mutation.

**Decision.** One schema per input, in `@webinfo-net/validation`, used in all
three places.

**Rationale.**

- A validation rule cannot drift between what a user sees and what the server
  accepts.
- The schemas are the documentation: a reviewer reads one file to learn the
  shape of every input.

**Consequences.** The backend re-validates work the client already did. That is
intentional — the client is untrusted, and the cost is negligible next to the
risk of accepting invalid data.

---

## ADR-005 — `agencyId` on every owned table

**Status:** accepted

**Context.** The product is multi-agency from day one. A later retrofit of
tenancy would touch every table and every query.

**Decision.** Every table holding agency-owned data carries `agencyId`, is
indexed by it, and every query that touches it filters on it. Agency ownership
is derived from the resource, never from a client-supplied argument.

**Rationale.**

- Tenancy becomes structural rather than a rule developers must remember.
- `requireAgencyAccess` gives one place to change the check.
- The composite indexes (`by_agency_status`, `by_agency_user`) let the filter
  and the lookup be the same scan.

**Consequences.** Every new table and query must be scoped. The rule is
enforced by code review and by the checklist in
[../../SECURITY.md](../../SECURITY.md).

---

## ADR-006 — Listings are created as drafts

**Status:** accepted

**Context.** A marketplace with paid listings and paid featured placement
needs a way to stop abuse before it spreads.

**Decision.** `createProperty` always writes `status: 'draft'`. Reaching
`published` is a separate mutation requiring the `property:publish`
permission.

**Rationale.**

- Moderation has a single choke point.
- A compromised or careless agent account cannot flood the marketplace.
- Draft listings give agents a working space before they are live.

**Consequences.** Publishing is a second step in the UI.

---

## ADR-007 — `queryGeneric` instead of the generated function builders

**Status:** accepted

**Context.** Convex normally generates `_generated/server.ts`, which exports
builders typed against the generated API map. That file only exists after
`convex dev` has run against a real deployment.

**Decision.** Declare functions with `queryGeneric` and `mutationGeneric` from
`convex/server`.

**Rationale.**

- The backend type-checks on a fresh clone, with no deployment and no
  credentials. `pnpm typecheck` works immediately.
- No generated code sits in the repository, so it cannot drift.
- The generated module is a thin wrapper over exactly these functions, so
  switching later is a one-line import change per file.

**Consequences.** Function signatures are not automatically checked against the
API map, so an argument mismatch is caught at runtime rather than at compile
time. Accepted because the alternative blocks CI before a deployment exists.

---

## ADR-008 — No font CDN

**Status:** accepted

**Context.** `next/font/google` downloads fonts at build time.

**Decision.** Use a system font stack, with a clearly marked place to add a
self-hosted font later.

**Rationale.**

- Builds must work offline and on CI without reaching a font CDN.
- No third-party request is made on behalf of a user, which is better for
  privacy and for users on metered connections common in the target market.

**Consequences.** Typography is less distinctive until self-hosted assets are
added. The token file already declares the font stacks, so adding one is a
single change.

---

## ADR-009 — Arrears are derived, not stored

**Status:** accepted

**Context.** An agency's dashboard needs to show how much rent is outstanding.

**Decision.** Compute arrears from the lease's billing periods and its
completed payments. Store neither an arrears field nor a balance field.

**Rationale.**

- A stored balance can disagree with the payments that produced it.
- A reversed or failed payment changes the answer immediately, with no repair
  job to reconcile the stored value.
- The computation is cheap: one lease's periods plus one lease's payments.

**Consequences.** The dashboard reads two small indexed tables instead of one
denormalised field. The logic lives once, in
`@webinfo-net/business-logic`, and is unit-testable.

---

## ADR-010 — UGX amounts are whole numbers

**Status:** accepted

**Context.** The Ugandan shilling has no minor unit. Shillings are not
divisible into a hundred in practice.

**Decision.** Store and validate every monetary amount as a non-negative
integer of shillings. No decimal money type is introduced.

**Rationale.**

- It matches how the currency actually works in Uganda.
- Floating-point arithmetic on money accumulates error; integers do not.
- Rounding rules are explicit in `@webinfo-net/business-logic/src/pricing.ts`.

**Consequences.** Any future multi-currency support needs a currency-aware
money type, which would be a separate, deliberate change.
