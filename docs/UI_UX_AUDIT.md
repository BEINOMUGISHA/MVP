# UI/UX audit — current repository

**Reviewed:** 15 December 2026  
**Scope:** existing web and Expo clients, shared design tokens, route map, and interaction patterns.

## Summary

This repository already contains a substantial marketplace and property-management product. It is a
Next.js 16 / React 19 web app, an Expo 58 / React Native app, a Convex backend, and shared packages
for validation, business logic, Uganda-specific data, payments, and design tokens. The previous
CODEBASE_AUDIT.md and BASELINE_REPORT.md are historical reports from 6 December; their findings must
not be treated as current without rechecking.

The route map covers the public marketplace and agency directory, authentication and profile, buyer
and viewing flows, agency workspaces, platform-admin operations, and corresponding native app
screens. Public pages read from the data repository; agency pages are permission-gated; Convex
remains the authority for business rules and persistence. This pass preserves those boundaries. The web app currently exposes 88 page routes; a static scan found no broken literal internal route targets.

## Audit matrix

| Surface                                                            | Existing experience                                                                                                 | Classification | UX issue / recommended improvement                                                                                                                                                                                                     | Priority                | Files to review                                                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| Public marketplace: home, listings, map, compare, property details | Search-led homepage, data-backed listing cards, filters, detail gallery, location and viewing actions               | KEEP / IMPROVE | Preserve discovery and viewing behavior. Continue checking small-screen filter and detail states; avoid introducing sample production data.                                                                                            | P1                      | apps/web/src/app/page.tsx, apps/web/src/app/listings/, apps/web/src/components/property/                      |
| Public navigation                                                  | Responsive drawer, active route styling, support and sign-in links                                                  | IMPROVE        | The drawer did not move focus, constrain keyboard focus, respond to Escape, or remove closed controls from keyboard navigation. Added dialog semantics, focus handling, inert closed state, reduced-motion behavior, and active state. | P1 — implemented        | apps/web/src/components/layout/site-header.tsx                                                                |
| Keyboard page access                                               | Shared app layout wraps public and signed-in routes                                                                 | IMPROVE        | No skip link existed. Added a visible-on-focus skip link to the shared main landmark.                                                                                                                                                  | P1 — implemented        | apps/web/src/app/layout.tsx                                                                                   |
| Agency dashboards and workflows                                    | Permission-gated workspace with properties, teams, enquiries, viewings, leases, finance, reporting, and settings    | KEEP / IMPROVE | Keep backend queries, role checks, and business rules. Review empty, loading, read-only, and error states for each role in a dedicated workflow pass.                                                                                  | P1                      | apps/web/src/app/dashboard/, apps/web/src/components/dashboard/, apps/web/src/components/layout/app-shell.tsx |
| Platform administration and verification                           | Moderation, trust, finance, users, agencies, subscriptions, and platform reports                                    | KEEP / IMPROVE | Preserve platform permissions and audit history. Validate every action against its authorization and confirmation state during the admin workflow pass.                                                                                | P1                      | apps/web/src/app/admin/, convex/platform/, apps/web/src/components/platform/                                  |
| Authentication and onboarding                                      | Login, registration, recovery, role-aware routing and forms                                                         | KEEP / IMPROVE | Preserve identity/session operations. Check validation feedback, password visibility, and small-screen form navigation.                                                                                                                | P1                      | apps/web/src/app/login/, apps/web/src/app/register/, apps/web/src/components/forms/                           |
| Expo mobile marketplace and workspace                              | Native tab navigation, property discovery, saved listings, property details, viewings, tenancy and agency workspace | IMPROVE        | Tab bar colors were hard-coded and differed from the shared brand. They now use shared brand, neutral, card and border tokens with a larger touch area. Review remaining mobile screens for parity and poor-network states.            | P1 — partly implemented | apps/mobile/app/, apps/mobile/lib/colors.ts                                                                   |
| Design system                                                      | Shared token package, web primitives, gallery, mobile NativeWind preset and design-system documentation             | KEEP           | Continue using packages/design-tokens as the source of truth. Avoid a second component system or replacing established UI primitives.                                                                                                  | P1                      | packages/design-tokens/src/tokens.ts, apps/web/src/components/ui/, docs/design-system.md                      |
| Dark theme                                                         | Semantic dark CSS variables exist in the web stylesheet                                                             | IMPROVE        | A full user-selectable theme is not yet established across explicit utility colors and both clients. Treat this as a coherent feature; partial token switching would leave mixed surfaces.                                             | P2                      | apps/web/src/app/globals.css, apps/web/src/components/layout/, apps/mobile/global.css                         |
| Property discovery performance and low bandwidth                   | Local hero imagery, Next image components, loading and empty states, offline retry UI                               | KEEP / IMPROVE | Measure actual image payloads and route behavior. Keep loading feedback and avoid large animation or UI dependencies.                                                                                                                  | P2                      | apps/web/src/components/property/progressive-image.tsx, apps/mobile/components/, docs/PERFORMANCE_REPORT.md   |

## Implemented in this pass

- Added a keyboard-visible skip link to the global main content landmark.
- Made the public mobile navigation an accessible modal drawer: focus enters on open, Tab wraps,
  Escape closes, focus returns to the trigger, and closed content is inert.
- Marked the active route in the mobile drawer and added visible focus styling.
- Disabled drawer motion when the system requests reduced motion.
- Replaced hard-coded Expo tab bar colors with shared design tokens and increased its minimum
  height.
- Added browser coverage for the drawer keyboard flow and the skip link.

## Verification

The web and Expo TypeScript checks pass with their project configurations.
Prettier checks passed for the changed source files checked during this pass; the
final landmark edits only replace nested main wrappers with div wrappers.

Lint commands exceeded their command windows without diagnostics. The new browser
tests have not been executed. A full pnpm test baseline exceeded the 180-second
command window; passing suites appeared before termination, so the full-suite
result remains incomplete.

## Classification guide

- KEEP: preserve behavior, backend integration, permission boundary, or established shared
  primitive.
- IMPROVE: retain the flow and address usability, accessibility, responsive behavior, or
  presentation.
- REDESIGN: materially revise the surface after preserving its business rules.
- MERGE: consolidate duplicated UI where the existing architecture supports it.
- INTRODUCE: add a missing capability only when backend and permission behavior are defined.
