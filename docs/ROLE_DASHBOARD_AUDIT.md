# Role to route and dashboard audit

Audit based on repository source. This is an implementation baseline, not a claim that every listed workflow is complete on every device.

## Current role-to-route mapping

| Role | Existing route | Dashboard exists? | Permissions exist? | Mobile ready? | Missing functionality / caveat |
|---|---|---:|---:|---:|---|
| platform-super-admin | `/admin` | Yes | Yes, platform permission guards | Responsive admin components; verify screen by screen | Distinct super-admin entry and stronger-auth gating need confirmation |
| platform-support-admin | `/admin` | Shared admin area | Yes, restricted permission set | Responsive shell where used | Needs dedicated limited support dashboard/navigation; ensure write/admin actions hidden and denied |
| platform-admin | `/admin` | Legacy alias | Yes, backend treats as super-admin | Same as admin | Compatibility exists; retain and regression-test |
| agency-owner | `/dashboard` | Yes, agency overview | Yes, membership role | Responsive AppShell | Owner-specific subscription/profile/financial shortcuts can be clearer |
| agency-admin | `/dashboard` | Shared agency dashboard | Yes | Responsive AppShell | Render links/actions from effective permissions, not route alone |
| agency-manager | `/dashboard` | Shared agency dashboard | Yes | Responsive AppShell | Team/lead operational view should reflect manager grants and scope |
| property-manager | `/dashboard` | Shared agency dashboard | Yes | Responsive AppShell | Assigned-property and tenancy-first overview needed |
| agent | `/dashboard` | Shared agency dashboard | Yes | Responsive shell; mobile-first workflows partly exist | Prioritize lead, listing, viewing and follow-up tasks; avoid broad agency data |
| landlord | `/listings` after login; landlord routes exist | Partial | User/ownership guards exist in backend modules | Mixed responsive pages | Dedicated owned-property overview and authorized financial/lease summary |
| tenant | `/listings` after login; tenant routes exist | Partial | Lease/tenant-specific backend checks exist | Mixed responsive pages | Dedicated tenancy home and reminders/document/service shortcuts |
| buyer | `/listings` | Marketplace, not personalized dashboard | Customer-level restrictions exist | Marketplace responsive | Saved/viewings/pass/payment personalized home could be unified |
| property-seeker | `/listings` | Marketplace, not personalized dashboard | Customer-level restrictions exist | Marketplace responsive | Same authenticated seeker home; recent/saved/recommendation capability varies |
| customer | `/listings` | Marketplace, not personalized dashboard | Customer-level restrictions exist | Marketplace responsive | Dedicated inquiries, appointments, passes and support summary |

## Existing architecture to reuse

- Role destination: `packages/shared/src/types/account.ts` (`dashboardDestinationForRole`). It currently groups platform roles at `/admin`, agency roles at `/dashboard`, and marketplace roles at `/listings`.
- Authentication: shared session/account flow; role comes from backend account data.
- Agency context: `apps/web/src/lib/data/dashboard-context.ts` resolves current membership and derives display permissions; backend must continue rechecking each operation.
- Permission matrix: `packages/business-logic/src/permissions.ts`; platform and agency permissions are distinct, with agency membership scope.
- Responsive workspace shell: `apps/web/src/components/layout/app-shell.tsx`; desktop sidebar, sticky header and mobile bottom tabs.
- Navigation: `apps/web/src/components/layout/nav-config.ts`; filters agency links by permissions.
- Existing dashboard routes: `/admin`, `/dashboard`, `/dashboard/{properties,team,leads,enquiries,viewings,subscription,financials,maintenance,rent,leases,...}`, `/landlord/tenants`, marketplace `/listings`, `/passes`, `/viewings`, and `/support`.
- Existing route test: `apps/web/test/account-routing.test.ts`; tests platform aliases, shared agency route, buyer/tenant marketplace fallback.

## Security and access observations

Route grouping does not grant access by itself. Convex queries and mutations enforce authorization; keep that as the boundary. Agency context currently models one current agency membership for the dashboard. Where users hold multiple memberships, selection must be explicit and verified by backend membership lookup. Do not infer membership from a client-provided agency ID. Support staff share `/admin`, so the admin layout/page guards and every mutation must enforce narrow support permissions. Landlord and tenant entry routes require ownership/lease checks in each backend data operation; a dashboard route alone is insufficient.

## Dashboard experience by role

1. Super-admin: existing platform overview and admin navigation; preserve queues, analytics, audit, billing and configuration, with backend authorization and stronger-auth policy.
2. Support-admin: create a limited support landing view using existing lookup/read functions and escalation paths; no configuration, financial approval or moderation decisions unless an explicit permission grants it.
3. Legacy platform-admin: preserve alias normalization to the same super-admin experience.
4–7. Agency owner/admin/manager/property-manager: retain `/dashboard`, specialize overview cards and navigation by membership role, effective grants and scope. Reuse agency widgets and pages.
8. Agent: same `/dashboard` entry can show agent task summary; use assigned listings, leads, inquiries and viewings. Validate assignment scope in backend.
9. Landlord: consolidate existing landlord/property/tenant financial pages into a role-aware home based on owned/authorized properties.
10. Tenant: role-aware tenancy home from existing lease, payment, maintenance and document functions; scope strictly to active tenant records.
11–13. Buyer/seeker/customer: retain marketplace fallback and add authenticated customer home only when backed by existing saved-property, inquiry, viewing-pass and payment queries.

## Device readiness

AppShell already provides mobile bottom tabs and a desktop sidebar; dashboard pages use responsive grids and shared table components. This confirms a responsive foundation, not verified responsive behavior of every screen. The test inventory found the account routing test but no dedicated 13-role visual/device matrix. Add Playwright viewport coverage for representative pages and inspect tables/forms on small widths before acceptance.

## Recommended staged implementation

1. Add an exhaustive role mapping test for all 13 identifiers and explicit role distinctions; preserve aliases/routes.
2. Add a backend-derived role/membership dashboard context and role-specific navigation filters. Avoid a second permission system.
3. Improve super-admin/support-admin dashboard differentiation first; verify guards and tests.
4. Specialize agency dashboard entry by membership role/scope, using existing real queries.
5. Add landlord and tenant dashboard landing pages using existing authorized queries.
6. Add buyer/seeker/customer landing experience using current user-owned queries only.
7. Run backend isolation tests and responsive browser tests at mobile/tablet/desktop widths; capture representative previews.

No routes, schemas, or backend workflows were changed for this audit. Existing uncommitted user changes were preserved.
