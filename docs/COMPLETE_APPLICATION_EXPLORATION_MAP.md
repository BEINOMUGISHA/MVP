# Complete application exploration map

**Inventory date:** 20 December 2026
**Repository:** `codex/full-system-audit` at `4646aca`
**Evidence boundary:** this map combines current route source discovery with the 19 December audit. A route's presence in source or in a test list does not prove that a signed-in role can complete its actions.

## Current inventory

| Surface | Source inventory | Count | What the count means |
| --- | --- | ---: | --- |
| Next.js screens | `apps/web/src/app/**/page.tsx` | 97 | Static page route modules, including dynamic route templates. |
| Next.js handlers | `apps/web/src/app/api/**/route.ts` | 77 | HTTP handler modules; these are not UI screens. |
| Expo screens and layouts | `apps/mobile/app/**/*.tsx` | 65 | Expo Router modules, including layouts and grouped routes. |
| Roles | Canonical application roles | 13 | Three platform roles, five agency roles, landlord, tenant, buyer, property seeker and customer. |

The page and handler counts are source-file counts. The production Next.js build can emit a different number of route artifacts because API handlers and framework-generated routes are included. The current runtime check is an offline local build with `NEXT_PUBLIC_CONVEX_URL` forced empty.

## Route families and role/platform inventory

| Audience | Web route family | Native route family | Coverage detail |
| --- | --- | --- | --- |
| Platform Super Admin | `/admin/**` | `/admin/**` | Platform overview, agencies, agents, analytics, approvals, audit, billing, commissions, disputes, fraud, landlords, listings, payments, plans, refunds, revenue, security, settings, subscriptions, trust and users. |
| Platform Support Admin | `/admin/**` | `/admin/**` | Shared admin route family with support-scoped navigation/permissions. Each route and operation still needs signed-in scope verification. |
| Legacy Platform Admin | `/admin/**` | `/admin/**` | Compatibility role. Existing canonical mapping is read scoped; it must not inherit super-admin decision permissions. |
| Agency Owner | `/dashboard/**` | `/workspace/**` | Agency overview, workspace, properties/create/edit, customers, leads, enquiries/details, landlords, tenants, leases, viewings/details, passes, transactions/details, maintenance, agents/details, team, rent, financials, commissions/rules, reports, subscription, settings, AI, approvals and automation. |
| Agency Admin | `/dashboard/**` | `/workspace/**` | Shared agency route family, filtered by assigned permissions and agency membership. |
| Agency Manager | `/dashboard/**` | `/workspace/**` | Shared agency route family, filtered by team/lead and operational permissions. |
| Property Manager | `/dashboard/**` | `/workspace/**` | Shared agency route family, filtered by assigned property, tenancy and maintenance permissions. |
| Agent | `/dashboard/**` | `/workspace/**` | Shared agency route family, filtered by assigned listings, leads, customer and viewing permissions. |
| Landlord | `/landlord/**`, `/account/landlord` | `/landlord-dashboard`, `/landlord-tenants` | Portfolio and associated tenant entry points; details still require ownership/account validation. |
| Tenant | `/tenant`, `/account/tenancy` | `/tenancy` | Current tenancy and tenant account routes. |
| Buyer | Shared marketplace/account routes | `/(tabs)/**`, `(app)/viewings/**`, deals and account routes | Shared public search and customer account journeys; role-specific dashboard differentiation is not evidenced. |
| Property Seeker | Shared marketplace/account routes | `/(tabs)/**`, `(app)/viewings/**`, deals and account routes | Shared marketplace routes; recommendations/recently viewed parity needs signed-in verification. |
| Customer | Shared marketplace/account routes | `/(tabs)/**`, `(app)/viewings/**`, deals and account routes | Shared customer pages; internal access must remain denied. |
| Public and authentication | `/`, listings, agencies, agents, pricing, contact, login/register/reset-password, support and legal pages | public listing/agency/property, auth, support and account entry routes | Public navigation, forms, responsive states and account boundaries. |

The complete current screen-by-screen route inventory is maintained in [`MASTER_SCREEN_COMPLETENESS_MATRIX.md`](./MASTER_SCREEN_COMPLETENESS_MATRIX.md). The role's intended tabs and historical implementation findings are in [`ROLE_DASHBOARD_TAB_INVENTORY.md`](./ROLE_DASHBOARD_TAB_INVENTORY.md). The canonical role mapping is in [`ROLE_PERMISSION_MATRIX.md`](./ROLE_PERMISSION_MATRIX.md).

Earlier owner briefs and established requirements are consolidated in
[`MASTER_REQUIREMENTS_TRACEABILITY_MATRIX.md`](./MASTER_REQUIREMENTS_TRACEABILITY_MATRIX.md),
[`COMPLETE_ROLE_FEATURE_AUDIT.md`](./COMPLETE_ROLE_FEATURE_AUDIT.md),
[`CROSS_PLATFORM_FEATURE_MATRIX.md`](./CROSS_PLATFORM_FEATURE_MATRIX.md) and
the existing security, payments, image, localization and production reports.
This map keeps their unmet criteria visible rather than inferring that source
routes satisfy them.

## Interaction and workflow map

| Flow | Entry screens | Follow-on screens/API families | Runtime evidence required |
| --- | --- | --- | --- |
| Public discovery | Home, listings, map, search/filter controls | Listing detail, gallery, comparison, saved property, inquiry | Search and browse without login; save and inquiry with owned identity; loading, empty and error states. |
| Viewing access | Listing detail, viewing pass, booking | Payment start/status/callback, viewing access, directions, viewing history | UGX 5,000 single-property payment in sandbox, server verification, property-specific unlock and expiry. No live payment. |
| Agency onboarding | Register/provisioning, agency profile/verification | Staff/team, listing create/edit, publication | Isolated owner/admin accounts, invitations, role limits and publication state. |
| Agency operations | Dashboard/workspace, properties, leads, inquiries | Viewings, staff, reports, commissions, subscriptions | Per-role authorized writes, tenant/agency scoping and visible result feedback. |
| Property/tenancy | Landlord portfolio and agency property/tenant screens | Lease, rent, receipts, expenses, reports | Ownership and assigned-property scope on web and installed native app. |
| Maintenance | Tenant maintenance entry | Agency/manager maintenance queue and detail | Tenant submission, notification, assignment, status change and tenant update. |
| Support | Public/customer support, admin support queues | Ticket history/escalation/response | Correct recipient, access scope, state transition and notification. |
| Subscription | Agency subscription/plan screens | Payment, callback, entitlement and history | Sandbox payment and idempotent entitlement/expiry behavior. |
| Notifications | Notification center and settings | Deep-link destinations and role inboxes | Recipient correctness, read state, counts, privacy and device push behavior. |
| Authentication/onboarding | Register/login/forgot/reset/MFA | Session restore, role destination, guide/settings | Existing accounts, public role selection restrictions and logout on both platforms. |

## Screen states that are not routes

Source route discovery does not enumerate every stateful surface. During runtime review, inventory each page's loading, empty, error/retry, success, confirmation and permission-denied states, plus every tab, modal, dialog, drawer, dropdown, calendar, upload, download, toast and notification destination. Existing route-source maps and tests do not establish that every such control is complete.

## Current exploration status

- Static route discovery: complete for the current `apps/web/src/app` and `apps/mobile/app` trees.
- Public browser runtime exploration: the focused desktop route suite passed 99/99 checks across 86 static routes, populated listing/agency/agent detail routes and selected signed-out privacy checks. Earlier evidence covered 68 static routes and two dynamic route patterns in both desktop and mobile browser profiles, plus responsive checks on eight public routes. The full E2E run was 697/698; the single desktop search timeout passed on an isolated retry.
- Authenticated role journeys: blocked pending isolated accounts and a safe backend. Prior reports explicitly say no such accounts were available.
- Installed native exploration: blocked because this environment has no `adb`, Java or Gradle executable and no attached Android/iOS device.
- Payments, push delivery, staging, live integrations and production writes: not exercised.

See [`AUTONOMOUS_EXPLORATION_PROGRESS.md`](./AUTONOMOUS_EXPLORATION_PROGRESS.md) for the exact checkpoint and next action.

## HTTP API handler inventory

Source discovery found 77 Next.js API route modules. The current Playwright API inventory lists 48 route patterns; it checks malformed/empty requests and anonymous boundaries for selected handlers, not live Convex integration or signed-in per-role authorization.

| Handler ID | Route | Audience / domain | Current black-box scope | Source |
| --- | --- | --- | --- | --- |
| API-001 | `/api/admin/payments/verify-receipt` | Platform staff; action guard is role-specific | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/admin/payments/verify-receipt/route.ts |
| API-002 | `/api/admin/subscriptions` | Platform staff; action guard is role-specific | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/admin/subscriptions/route.ts |
| API-003 | `/api/agency/branding` | Agency members; agency scope | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/agency/branding/route.ts |
| API-004 | `/api/agency/commission-settings` | Agency members; agency scope | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/agency/commission-settings/route.ts |
| API-005 | `/api/agency/profile` | Agency members; agency scope | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/agency/profile/route.ts |
| API-006 | `/api/agency/verification` | Agency members; agency scope | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/agency/verification/route.ts |
| API-007 | `/api/ai/agency` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/ai/agency/route.ts |
| API-008 | `/api/ai/approvals/[id]` | Public or signed-in service; inspect route guard | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/ai/approvals/[id]/route.ts |
| API-009 | `/api/ai/approvals` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/ai/approvals/route.ts |
| API-010 | `/api/ai/compare` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/ai/compare/route.ts |
| API-011 | `/api/ai/search` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/ai/search/route.ts |
| API-012 | `/api/ai/viewing` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/ai/viewing/route.ts |
| API-013 | `/api/auth/mfa/verify` | Public authentication / account lifecycle | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/auth/mfa/verify/route.ts |
| API-014 | `/api/auth/password-reset/complete` | Public authentication / account lifecycle | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/auth/password-reset/complete/route.ts |
| API-015 | `/api/auth/password-reset/request` | Public authentication / account lifecycle | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/auth/password-reset/request/route.ts |
| API-016 | `/api/auth/sign-in` | Public authentication / account lifecycle | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/auth/sign-in/route.ts |
| API-017 | `/api/auth/sign-out` | Public authentication / account lifecycle | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/auth/sign-out/route.ts |
| API-018 | `/api/auth/sign-up` | Public authentication / account lifecycle | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/auth/sign-up/route.ts |
| API-019 | `/api/automation/run` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/automation/run/route.ts |
| API-020 | `/api/automation/workflows` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/automation/workflows/route.ts |
| API-021 | `/api/commissions/partners` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/commissions/partners/route.ts |
| API-022 | `/api/commissions` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/commissions/route.ts |
| API-023 | `/api/commissions/rules` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/commissions/rules/route.ts |
| API-024 | `/api/commissions/settlements` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/commissions/settlements/route.ts |
| API-025 | `/api/comparisons` | Signed-in account / owned records | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/comparisons/route.ts |
| API-026 | `/api/contact` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/contact/route.ts |
| API-027 | `/api/cron/reminders` | Scheduled server operation; secret-gated | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/cron/reminders/route.ts |
| API-028 | `/api/cron/sweeps` | Scheduled server operation; secret-gated | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/cron/sweeps/route.ts |
| API-029 | `/api/dashboard/enquiries/[id]` | Agency workspace; assigned permission/scope | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/dashboard/enquiries/[id]/route.ts |
| API-030 | `/api/dashboard/viewings/[id]` | Agency workspace; assigned permission/scope | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/dashboard/viewings/[id]/route.ts |
| API-031 | `/api/favorites` | Signed-in account / owned records | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/favorites/route.ts |
| API-032 | `/api/health` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/health/route.ts |
| API-033 | `/api/inquiries` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/inquiries/route.ts |
| API-034 | `/api/listings` | Public discovery plus authorized property owner/staff actions | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/listings/route.ts |
| API-035 | `/api/payments/callback/[provider]` | Payments, viewing access or platform finance | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/payments/callback/[provider]/route.ts |
| API-036 | `/api/payments/providers` | Payments, viewing access or platform finance | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/payments/providers/route.ts |
| API-037 | `/api/payments/receipt` | Payments, viewing access or platform finance | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/payments/receipt/route.ts |
| API-038 | `/api/payments/reconcile` | Payments, viewing access or platform finance | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/payments/reconcile/route.ts |
| API-039 | `/api/payments/sandbox-pass` | Payments, viewing access or platform finance | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/payments/sandbox-pass/route.ts |
| API-040 | `/api/payments/settlements` | Payments, viewing access or platform finance | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/payments/settlements/route.ts |
| API-041 | `/api/payments/simulate` | Payments, viewing access or platform finance | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/payments/simulate/route.ts |
| API-042 | `/api/payments/start` | Payments, viewing access or platform finance | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/payments/start/route.ts |
| API-043 | `/api/payments/status` | Payments, viewing access or platform finance | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/payments/status/route.ts |
| API-044 | `/api/profile/avatar` | Signed-in account / owned records | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/profile/avatar/route.ts |
| API-045 | `/api/profile/avatar/upload-url` | Signed-in account / owned records | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/profile/avatar/upload-url/route.ts |
| API-046 | `/api/profile/preferences` | Signed-in account / owned records | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/profile/preferences/route.ts |
| API-047 | `/api/properties/[id]/media/register` | Public discovery plus authorized property owner/staff actions | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/properties/[id]/media/register/route.ts |
| API-048 | `/api/properties/[id]/media` | Public discovery plus authorized property owner/staff actions | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/properties/[id]/media/route.ts |
| API-049 | `/api/properties/[id]` | Public discovery plus authorized property owner/staff actions | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/properties/[id]/route.ts |
| API-050 | `/api/properties/[id]/view` | Public discovery plus authorized property owner/staff actions | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/properties/[id]/view/route.ts |
| API-051 | `/api/properties` | Public discovery plus authorized property owner/staff actions | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/properties/route.ts |
| API-052 | `/api/saved-searches/[id]` | Signed-in account / owned records | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/saved-searches/[id]/route.ts |
| API-053 | `/api/saved-searches` | Signed-in account / owned records | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/saved-searches/route.ts |
| API-054 | `/api/subscription/cancel` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/subscription/cancel/route.ts |
| API-055 | `/api/subscription/change-plan` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/subscription/change-plan/route.ts |
| API-056 | `/api/subscription/register` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/subscription/register/route.ts |
| API-057 | `/api/subscription/renew` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/subscription/renew/route.ts |
| API-058 | `/api/subscription/resume` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/subscription/resume/route.ts |
| API-059 | `/api/transactions/[id]` | Signed-in account / owned records | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/transactions/[id]/route.ts |
| API-060 | `/api/transactions` | Signed-in account / owned records | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/transactions/route.ts |
| API-061 | `/api/trust/report` | Public or signed-in service; inspect route guard | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/trust/report/route.ts |
| API-062 | `/api/trust/review` | Public or signed-in service; inspect route guard | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/trust/review/route.ts |
| API-063 | `/api/trust/verification` | Public or signed-in service; inspect route guard | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/trust/verification/route.ts |
| API-064 | `/api/viewing-passes/packages/[id]` | Public or signed-in service; inspect route guard | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/viewing-passes/packages/[id]/route.ts |
| API-065 | `/api/viewing-passes/packages` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewing-passes/packages/route.ts |
| API-066 | `/api/viewing-passes` | Public or signed-in service; inspect route guard | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewing-passes/route.ts |
| API-067 | `/api/viewings/[id]/decision` | Customer and authorized agency viewing workflow | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/viewings/[id]/decision/route.ts |
| API-068 | `/api/viewings/[id]/feedback` | Customer and authorized agency viewing workflow | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/viewings/[id]/feedback/route.ts |
| API-069 | `/api/viewings/[id]` | Customer and authorized agency viewing workflow | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/viewings/[id]/route.ts |
| API-070 | `/api/viewings/access` | Customer and authorized agency viewing workflow | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewings/access/route.ts |
| API-071 | `/api/viewings/book` | Customer and authorized agency viewing workflow | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewings/book/route.ts |
| API-072 | `/api/viewings/directions` | Customer and authorized agency viewing workflow | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewings/directions/route.ts |
| API-073 | `/api/viewings/journey` | Customer and authorized agency viewing workflow | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewings/journey/route.ts |
| API-074 | `/api/viewings/map` | Customer and authorized agency viewing workflow | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewings/map/route.ts |
| API-075 | `/api/viewings/navigation` | Customer and authorized agency viewing workflow | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewings/navigation/route.ts |
| API-076 | `/api/viewings/sandbox-payment` | Customer and authorized agency viewing workflow | No current QA_API_ROUTES entry; source-discovered only | apps/web/src/app/api/viewings/sandbox-payment/route.ts |
| API-077 | `/api/viewings/slots` | Customer and authorized agency viewing workflow | QA API route list; malformed/empty request tests, anonymous tests for selected handlers | apps/web/src/app/api/viewings/slots/route.ts |
