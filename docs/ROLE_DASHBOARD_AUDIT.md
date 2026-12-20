# Role dashboard audit

Repository-source audit, originally 15 December 2026; see the dated 19 December 2026 audit addendum below. “Implemented” in the historical inventory means source has a real page and data integration; it does not imply end-to-end acceptance. No role-wide signed-in mobile acceptance run is evidenced by this audit.

## Scope and counting

13 requested roles are covered below. The route inventory comprises 21 platform admin page routes and 34 agency dashboard page routes (including nested detail/create/edit routes), plus 2 landlord pages and 1 tenant page: **58 role dashboard page routes**. Public marketplace account pages are separately shared by buyer, property-seeker, and customer and are detailed in the tab inventory. These counts are route page files, not unique workflows. Complete/partial/missing counts cannot be responsibly inferred from file existence; status is page-by-page in `ROLE_DASHBOARD_TAB_INVENTORY.md`. Mobile behavior has **not been verified** by viewport acceptance testing.

## Role order and actual permission mapping

1. **Platform Super Admin** — `/admin` and platform admin routes; role grants all `PERMISSIONS`, including platform decisions.
2. **Platform Support Admin** — same `/admin` route family. `PLATFORM_ROLE_PERMISSIONS` removes agency write/admin and platform decision permissions enumerated by `SUPPORT_ADMIN_EXCEPTIONS` (agency delete/update, team, subscription, configure, moderate, approve, refund, reconcile, dispute, fraud). It retains platform read/report/audit read. Shared routes do not establish that every page is support-safe; inspect page/layout/action guards individually.
3. **Legacy Platform Admin** — compatibility role, destination `/admin`; the current permission matrix grants platform reads but denies platform decisions. It is not a super-admin alias. Web navigation now follows that restricted scope; server-side permissions remain authoritative.
4. **Agency Owner** — `/dashboard`; role grants owner agency permissions including subscription, team, financial/operational management and AI configuration. Data bounded by active agency membership.
5. **Agency Admin** — `/dashboard`; broad agency permissions, including agency/team management and operational controls, but no subscription management or AI configuration by default.
6. **Agency Manager** — `/dashboard`; broad operational permissions including listing, lease, commissions, reports, approvals and automation; lacks team/agency settings and subscription by default.
7. **Property Manager** — `/dashboard`; leasing, tenant, maintenance, rent/invoice, payment record, document, expense and report permissions; no team management.
8. **Agent** — `/dashboard`; lead/listing/customer/viewing/maintenance/offer/AI use permissions; assigned-property and ownership scoping applies at backend.
9. **Landlord** — `/landlord` and `/landlord/tenants`; own-property/landlord checks required in backend.
10. **Tenant** — `/tenant`; tenant/lease scoped backend checks required.
11. **Buyer** — marketplace entry `/listings`; authenticated customer pages are shared.
12. **Property Seeker** — marketplace entry `/listings`; shared customer experience.
13. **Customer** — marketplace entry `/listings`; legacy role value remains supported. Customer-level access must not cross user ownership.

## Navigation and implementation findings

- Agency nav is defined in `apps/web/src/components/layout/nav-config.ts`. It contains 28 links across Overview, Properties and listings, Staff and operations, Subscription and billing, Agency, Assistants. Required permissions hide many links. Viewing calendar, viewing passes, payments, workspace and help centre lack a `requires` filter; page/backend authorization must be checked independently.
- Admin route files: `/admin` plus agencies, agents, analytics, approvals, audit, billing, commissions, disputes, fraud, landlords, listings, payments, plans, refunds, revenue, security, settings, subscriptions, trust, users, viewing-passes (21 total). Admin navigation source and all individual guards need an explicit support-role visibility audit. Shared admin shell/page routing is not proof of role-appropriate access.
- Landlord has `/landlord` and `/landlord/tenants`; tenant has `/tenant`. No dedicated buyer/seeker/customer dashboard route exists; those roles fall back to `/listings` and use marketplace account routes.
- Desktop `AppShell` offers a permission-filtered sidebar and top bar. `MOBILE_TABS` is global Home/Search/Manage/Agencies and is not role-specific; it does not expose the same dashboard tabs as desktop. This is a confirmed navigation parity gap. Responsive page layout still requires per-page viewport review.
- Admin and agency pages use server-side data access patterns, so a client-hook regex is not a valid data integration test. Trace each page's imported query/action and corresponding Convex function before feature-level status is accepted.
- Route existence alone is not a completeness signal. There is no exhaustive 13-role tab-level acceptance suite or mobile matrix found.

## Shared building blocks to reuse

- `dashboardDestinationForRole` (`packages/shared/src/types/account.ts`) is shared web/mobile destination policy.
- `can`, `roleGrants`, `effectivePermissions`, `canManageProperty`, platform decision/read sets (`packages/business-logic/src/permissions.ts`) are the permission source of truth; backend enforcement remains mandatory.
- `DASHBOARD_NAV`, `visibleDashboardNav`, `MOBILE_TABS` and `AppShell` (`apps/web/src/components/layout`) are shared navigation/shell components.
- Dashboard context (`apps/web/src/lib/data/dashboard-context.ts`) supplies agency membership/permissions. Existing Convex domain modules for properties, inquiries, viewings, tenants, leases, rent, payments, transactions, subscriptions, commissions, reports, trust and admin should be reused rather than duplicate domain rules.
- Existing route-level loading/error components provide patterns, but must be checked for each nested route and empty/error recovery.

## Duplicates, dead-link candidates, and inconsistencies

- Secondary navigation contains duplicate destinations: “Viewing requests” and “My viewings” both `/viewings`; “Payments and receipts” and “My deals” both `/deals`; “Viewing passes” appears twice at `/viewing-pass` (and `/passes` for multi-property passes). They may be audience variants, but currently share route targets.
- `/dashboard/viewing-passes` links to public `/passes`; verify intended agency workflow vs public product purchase.
- Global mobile “Manage” always links `/dashboard`, including marketplace users who route to `/listings`, and does not adapt for admin/landlord/tenant roles. Potentially misleading/dead route for those roles.
- Agency sidebar link to `/support` is present; verify route availability and role handling. Navigation links require automated route existence checks.
- `dashboardDestinationForRole` groups platform aliases, agency roles, landlord and tenant; all remaining values silently fall through to `/listings`. Buyer/seeker/customer are therefore not differentiated.
- Historical note corrected 19 December 2026: `platform-admin` is a routing compatibility role and is read-only in the current permission matrix. `canDecidePlatform` denies it. See `convex/test/qa-role-matrix.test.ts` and `apps/web/test/platform-navigation.test.ts`.
- Support admin shares the super-admin route family, but sidebar/page-level filtering and every server action must respect exclusions. Treat this as a high-priority security review item.
- Agency nav gates “Properties” and “Leads” on `report:read`, not property permission; this can hide property capability from a user with property permissions but no reports, or expose listing read links to report readers without property write authority. Review intent and read-vs-write semantics.
- Shell comments describe permissions as optional and show all nav if not supplied. Confirm every protected route supplies effective permissions and backend guard regardless.

## Security and quality risks

Tenant ownership, agency membership, assigned scope, platform support exclusions, and financial visibility must be tested at server query/action boundaries. UI hiding is not authorization. Review IDOR paths for dynamic `[id]` routes, user-supplied agency/property IDs, export/download URLs, and platform admin server actions. Never expose financial amounts, contact details, or documents based on route access alone.

## Implementation priority

1. Platform Super Admin: audit every admin page/action/query, role guards, financial/fraud/refund decisions and export paths.
2. Platform Support Admin: prove denied decisions are impossible server-side; limit visible navigation and test safe read workflows.
3. Legacy Platform Admin: preserve and test full super-admin compatibility behavior.
   4–8. Agency Owner → Admin → Manager → Property Manager → Agent: audit shared pages against each permission set and data scope; resolve nav gates and role-aware overview.
   9–10. Landlord → Tenant: verify ownership/lease boundary and tenancy/payment/maintenance flows.
   11–13. Buyer → Property Seeker → Customer: map shared marketplace account tabs, ownership scoping, and distinct role expectations.

## Tests and limits

Existing repo evidence includes `apps/web/test/account-routing.test.ts`, Convex tests for auth, platform rules/admin, tenant isolation, agency management, rental, payments, properties, viewings, subscriptions and other domain workflows. These are useful safeguards but do not constitute a page-by-page 13-role UI, action, or mobile acceptance matrix. No browser/device test was run in this documentation-only milestone.

## 19 December 2026 audit addendum

- Baseline before the dashboard customization sequence: `822f253`; branch HEAD at audit start: `7651c6a`. The working tree also contained UI changes from the preceding request. No schema, dependency manifest or lockfile changes are present in that sequence.
- Verified the legacy platform-admin permission rule in source and with the focused role matrix test: read-only platform scope; no refund, moderation, configuration, reconciliation or user-management decision grants. Corrected the two historical assertions above.
- Corrected web admin navigation so `platform-super-admin` receives full navigation, `platform-support-admin` and legacy `platform-admin` receive only the support investigation subset, and unknown/non-platform roles receive no platform navigation. Added a focused regression test for these scopes.
- The 13 roles have route/destination mappings, but a full signed-in browser/device workflow was not run for every role. Individual tabs, actions, ownership boundaries, empty/error/loading states and cross-device parity remain partly or wholly unverified; see `ROLE_DASHBOARD_TAB_INVENTORY.md` and `MOBILE_DESKTOP_PARITY.md`.
- This addendum supersedes the legacy-role statements in the 15 December source snapshot. The prior snapshot’s route counts are source inventories, not evidence of usable or complete workflows.
- The final offline browser suite exercised route responses, API refusals for anonymous callers and public responsive journeys. It did not use a signed-in role account, so it does not upgrade any of the 13 role rows to fully verified.
- Current responsive evidence covers ten widths from 320px to 1920px across eight public pages. The two 320px agency-card overflow cases from the full run were fixed and passed on the rebuilt application. See [`UI_UX_TEST_REPORT.md`](./UI_UX_TEST_REPORT.md).
- `pnpm test` passed 1,066 tests across 218 suites; `pnpm typecheck` and `pnpm lint` passed all 13 workspace tasks. The lint run has one non-fatal dependency warning in the mobile tenancy retry hook.
- Role-specific dashboard screenshots and direct UI workflow tests remain blocked until isolated accounts and native test devices are available. The exhaustive status is in [`MASTER_REQUIREMENTS_TRACEABILITY_MATRIX.md`](./MASTER_REQUIREMENTS_TRACEABILITY_MATRIX.md).

## 20 December 2026 source/runtime addendum

HEAD `4646aca` adds a more role-oriented web dashboard overview and Expo
workspace screens, plus property-media handling and lower-data image paths.
The current production web route suite opened its listed admin and dashboard
route families in desktop and mobile browser profiles. Those requests were
signed out and disconnected from Convex; they establish route rendering, not
role-specific dashboard data, tabs/actions or permissions. No isolated account
or installed native screen was exercised. All 13 role statuses remain partial
until those journeys are verified.
