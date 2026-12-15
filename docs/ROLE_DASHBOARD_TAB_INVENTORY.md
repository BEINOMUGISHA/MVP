# Role dashboard tab inventory

Source-based route inventory, 15 December 2026. Status vocabulary: **Partial (source exists; not acceptance-tested)**, **Missing (role-specific dashboard/page absent)**, **Shared (public/account page shared by these roles)**. Backend tables below name domain families where the route's transitive query implementation must still be traced; avoid treating an inferred table family as verified query evidence. Page-level permission/action and mobile verification are marked pending unless specifically stated. This is a complete route enumeration from app page files plus shared navigation; it is not a claim of feature completeness.

## How to read this inventory

For all rows, buttons/actions are to be verified against the page and imported server actions; navigation links are identified from `nav-config.ts`. Admin server page code, agency pages, Convex functions and schemas form the trace path. Responsive shell is shared (`AppShell`, desktop sidebar, top bar, global mobile bottom bar); per-page mobile parity is **unverified**. Route existence is not acceptance. Existing automated domain tests are listed in the audit; a per-route UI/action/role/viewport test is missing.

## 1. Platform Super Admin

Shared `/admin` route family; all 21 pages are present. Role mapping grants all permissions. Page-level actions and data relationships must be cross-checked against corresponding `apps/web/src/app/admin/actions.ts`, admin data modules, Convex functions and `convex/schema.ts`. All rows currently **Partial / unverified** pending action-by-action acceptance.

| Page / route | Purpose, content / components | Features and visible actions to verify | Data / permission | Status, gaps, layout, tests |
|---|---|---|---|---|
| Admin overview `/admin` | Platform summary and operational entry points | Open linked queues and overview destinations | Platform aggregates, agencies/users/listings/payments; platform read | Partial; verify metric provenance/links; responsive shell, page mobile unverified; no role-page test |
| Agencies `/admin/agencies` | Agency registry and operational status | Search/filter/details and any status action | agencies, memberships; platform read, decisions guarded | Partial; verify pagination and mutations |
| Agents `/admin/agents` | Agent directory/oversight | Search/detail/status actions | users, agency memberships | Partial; verify actor scope and action feedback |
| Analytics `/admin/analytics` | Platform performance | Metrics, date/filter/export if present | reports/events/domain aggregates; report:read | Partial; verify accurate source and date behavior |
| Approvals `/admin/approvals` | Pending agency/identity approvals and documents | Inspect documents; approve/reject | agencies, users, documents; platform:approve | Partial; verify document access and decisions |
| Audit `/admin/audit` | Review platform activity | Filter/search/detail/export if present | audit events; audit:read | Partial; verify pagination and sensitive data |
| Billing `/admin/billing` | Billing operations overview | Navigate billing tasks | subscriptions, invoices, payments | Partial; inspect actual actions and source |
| Commissions `/admin/commissions` | Platform commission oversight | Review/filter/settle as implemented | commissions, transactions, partners; platform read/decision as applicable | Partial; verify financial guards/reconciliation |
| Disputes `/admin/disputes` | Resolve disputes | Inspect evidence, decide/close | disputes, transactions, users; platform:dispute | Partial; verify decision confirmation/audit |
| Fraud `/admin/fraud` | Review risk signals/cases | Inspect/resolve/escalate | trust/fraud signals, users/listings/payments; platform:fraud | Partial; verify false-positive and audit workflow |
| Landlords `/admin/landlords` | Landlord oversight | Search/view/status actions | landlords/users/properties | Partial; verify personal data access |
| Listings `/admin/listings` | Listing moderation | Inspect/approve/reject/status | properties/media/agencies; platform:moderate | Partial; verify image/document handling |
| Payments `/admin/payments` | Platform payment ledger/operations | Search/filter/detail/reconcile links | payments/transactions; platform:read, reconcile guarded | Partial; verify payment data/exports |
| Plans `/admin/plans` | Subscription plan catalog | Inspect/manage plan records | plans/subscriptions; platform:configure | Partial; page is only 35 lines, investigate whether functional or stub |
| Refunds `/admin/refunds` | Refund queue | Review/approve/deny/refund actions | payments/refunds/transactions; platform:refund | Partial; verify idempotency, confirmation, audit |
| Revenue `/admin/revenue` | Platform revenue reporting | Period/filter/export if present | payments/subscriptions/commissions | Partial; verify calculations/currency/date ranges |
| Security `/admin/security` | Security operations overview | Review indicators and links | audit/security events/users; platform:read/configure as applicable | Partial; verify real data and response actions |
| Settings `/admin/settings` | Platform configuration | Edit/save settings | platform settings; platform:configure | Partial; verify validation, audit, confirmation |
| Subscriptions `/admin/subscriptions` | Subscription management | Search/status/detail/manage | subscriptions, plans, agencies/payments | Partial; verify mutations and tenant scope |
| Trust `/admin/trust` | Trust reports, verification, review queues | Resolve reports; approve/reject verification/reviews | reports, verification, reviews/listings; platform decisions | Partial; multiple forms/buttons; verify all status paths |
| Users `/admin/users` | Account administration | Search/filter/detail/status/role action | users, auth/KYC records; platform read/configure | Partial; verify role escalation safeguards |
| Viewing passes `/admin/viewing-passes` | Pass products/usage oversight | Inspect/manage | viewing packages/passes/payments | Partial; verify financial and privacy access |

## 2. Platform Support Admin

Same 21 route files above. This role has read-oriented platform permissions but cannot use listed platform decisions or agency/subscription configuration. Every page must be evaluated against that permission map; the fact it renders is not proof the support role can safely use it. In particular audit, approvals, disputes, fraud, refunds, settings, plans, payments and trust require per-action server checks. Page-specific desktop/mobile and tests: same as super-admin, all unverified. No distinct support landing/navigation is evidenced.

## 3. Legacy Platform Admin

Same 21 routes above. `roleGrants` treats `platform-admin` as equivalent to `platform-super-admin`; `dashboardDestinationForRole` routes it to `/admin`. Thus it has full decision authority by code, despite `PLATFORM_ROLES` omitting this compatibility alias. Same page status/actions/data/mobile/test gaps as super-admin. Add explicit regression tests to prevent accidental downgrade or inconsistent type handling.

## 4–8. Agency roles

Agency navigation labels are the tab names; nested routes listed below are additional pages. For each row, purpose/actions correspond to the route/domain and must be confirmed against its actual server query and mutation. Domain families: agency, property/media, inquiry/customer, landlord/tenant/lease, viewing/pass, transaction/offer, maintenance, payment/rent, commission, subscription, reports, AI/automation. Scope must be tied to active agency membership and assigned property where applicable. All 34 routes are **Partial / unverified** until their actions, empty/error/loading behavior and mobile parity are tested.

| Tab / page routes | Intended purpose and content | Feature/action coverage to verify | Permission/data families | Desktop/mobile/tests |
|---|---|---|---|---|
| Overview `/dashboard` | Agency KPIs, listings, team/performance, inquiry/viewing activity and shortcuts | Open enquiries/viewings/listings, add listing, verification/settings, view all/detail | scoped reports/properties/inquiries/viewings/agents; varies by role | Partial; inspect all metrics/links and scope |
| Agency workspace `/dashboard/workspace` | Agency operational workspace/context | Workspace navigation and management actions | agency/membership | Partial; role-specific purpose/permission unclear |
| Properties `/dashboard/properties`; create `/new`; edit `/[id]/edit` | Portfolio/listing list and property details/forms | Search/filter/paginate, create/edit/publish/archive/media upload as present | properties/media; property:create/update/publish/delete and report link discrepancy | Partial; verify role-gated creation and validation |
| Customers `/dashboard/customers` | Agency customers and relationship records | Search/view/manage/contact | customers/inquiries; customer:manage | Partial |
| Leads `/dashboard/leads` | Lead pipeline/performance | Search/filter/status/assignment/follow-up | inquiries/customers; report:read nav gate | Partial; lead mutations/source need tracing |
| Enquiries `/dashboard/enquiries`; detail `/[id]` | Inquiry list and individual customer/property inquiry | Search/open/contact/respond/assign/status/follow-up | inquiries, properties, users; inquiry:respond | Partial; verify contact permission and detail actions |
| Landlords `/dashboard/landlords` | Landlord relationships | Search/profile/associate property | landlords/properties; landlord:manage | Partial |
| Tenants `/dashboard/tenants` | Agency tenancy directory | Search/view/management | tenants/leases/properties; tenant:manage | Partial |
| Leases `/dashboard/leases` | Lease records and status | View/create/update/renew/terminate/documents as present | leases/tenants/properties/documents; lease:manage | Partial |
| Viewings `/dashboard/viewings`; detail `/[id]` | Calendar/list and viewing details | View schedule, contact, status/reschedule/cancel/pass verification as present | viewings/properties/customers/passes; viewing:manage | Partial; calendar mobile is high risk |
| Viewing passes `/dashboard/viewing-passes` | Agency pass operations / link to passes | Inspect pass and navigate `/passes`; verify actual create/verify actions | passes/packages/payments | Partial; target semantics unclear |
| Transactions `/dashboard/transactions`; detail `/[id]` | Offers/deal workflow | Inspect, update status, negotiate/approve as supported | offers/transactions/properties/users; offer:manage | Partial |
| Maintenance `/dashboard/maintenance` | Maintenance requests/work orders | View, assign, update/close | maintenance/properties/tenants; maintenance:manage | Partial |
| Agents and staff `/dashboard/agents`; detail `/[id]` | Staff performance/directory | View agent detail/performance | users/memberships/listings/inquiries; report:read | Partial; check customer data scope |
| Team `/dashboard/team` | Agency membership management | Invite/assign/change role/deactivate | memberships/users; team:manage | Partial; high-risk role escalation tests missing |
| Rent `/dashboard/rent` | Rent invoices/collections | Create/record payments/status/reminders | rent/invoices/payments/leases; invoice:manage/payment:record | Partial; financial permissions differ by role |
| Performance analytics `/dashboard/financials` | Financial/performance summaries | Filter/date/export/drill-down | reports/payments/commissions; report:read | Partial; verify amounts/currency/privacy |
| Commissions `/dashboard/commissions`; rules `/rules` | Commission records and policy rules | Filter/settlement/rule edit/save | commissions/transactions/agents; commission:manage | Partial; verify calculations and approval |
| Payment reports `/dashboard/reports` | Agency reporting | Date filters/report/export | payments/reports; report:read | Partial; export action/tests missing |
| Subscription `/dashboard/subscription` | Agency plan, billing and subscription | Change/renew/cancel/payment actions | subscriptions/plans/payments; subscription:manage | Partial; owner-only by default |
| Payments `/dashboard/payments` | Agency payment ledger/status | Search/filter/details/receipts/reconcile as present | payments/transactions; requires backend financial guard | Partial; nav has no explicit permission gate |
| Profile & branding `/dashboard/settings` | Agency profile/verification/branding | Edit/save/upload/verification | agencies/branding/documents; agency:update | Partial |
| Assistant `/dashboard/ai` | AI-assisted agency tasks | Prompt/request actions | AI usage/domain context; ai:use | Partial; verify real backend and scope |
| Approvals `/dashboard/approvals` | Human approval queue for AI/operations | Approve/reject/detail | approvals; ai:approve | Partial |
| Automation `/dashboard/automation` | Workflow configuration/runs | Configure/enable/run/pause | automation; automation:manage | Partial; verify duplicate submissions and audit |
| Help centre `/support` | Support access | Navigate/contact/create support request | support system | Partial; confirm route and agency role permissions |

Role permission visibility differs: Owner broadest agency grants including subscription/configure; Admin has team/settings but no default subscription; Manager has operational/commission/report/AI approval/automation, not team/settings/subscription; Property Manager has tenancy/maintenance/finance/report but not team; Agent has customer/inquiry/viewing/maintenance/offer/AI use but not report/team/lease by default. Backend membership scope and explicit grants/denials override UI hints. No role-specific route test matrix found.

## 9. Landlord

| Page | Purpose/content | Features/actions | Backend/data/permission | Status and responsive/tests |
|---|---|---|---|---|
| Landlord home `/landlord` | Owned/authorized property overview and landlord summary | Property list, tenancy/financial shortcuts; inspect visible actions | landlords, properties, leases, rent/payments; ownership/landlord checks | Partial; verify real data, all action controls, mobile |
| Tenants `/landlord/tenants` | Tenants associated with landlord properties | Tenant detail/contact/status actions (two button instances in source) | tenants, leases, properties; ownership checks | Partial; test every action and PII permissions |

## 10. Tenant

| Page | Purpose/content | Features/actions | Backend/data/permission | Status and responsive/tests |
|---|---|---|---|---|
| Tenant home `/tenant` | Tenant-specific tenancy overview, lease/rent/service context | Review active tenancy, payment/maintenance/document/support actions as present | tenants, leases, rent/payments, maintenance/documents; active tenant identity check | Partial; verify no other tenant records exposed; mobile unverified |

## 11–13. Buyer, Property Seeker, Customer

These roles share `/listings` as post-auth destination; there is no role-specific dashboard home evidenced. Shared account pages in `SECONDARY_NAV` and app routes apply where signed-in access allows. Inventory includes routes reached from that navigation, not every public marketing page.

| Shared tab/page | Purpose/content | Features/actions | Backend/data/permission | Status and responsive/tests |
|---|---|---|---|---|
| Listings `/listings` | Search properties by sale/rent/type/verification | Search/filter/sort/paginate, listing details/contact/save | properties/search; public read and authenticated ownership for save | Shared, partial; role-personalized dashboard missing |
| Profile `/profile` | Account identity/contact | View/edit/save, verification as available | users/KYC; self-only | Shared, partial; verify validation/mobile |
| Saved properties `/saved` | User's saved listings | View/remove/open | favorites/properties; owner-only | Shared, partial |
| Comparisons `/compare` | Compare selected listings | Add/remove/compare | properties/comparisons; self-owned comparison | Shared, partial |
| Viewings `/viewings` | Customer viewing requests/bookings | Request/reschedule/cancel/status/pass | viewings/properties/users/passes; self-only | Shared, partial |
| Deals/payments `/deals` | Customer deal/payment history and receipts | View details/pay/download receipt | deals/transactions/payments; self-only; financial visibility | Shared, partial |
| Notifications `/notifications` | Messages and alerts | Read/mark action/settings | notifications/messages; self-only | Shared, partial |
| Support `/support` | Customer assistance | Contact/create/track request | support records; self-only | Shared, partial |
| Viewing pass `/viewing-pass`; multi-property `/passes` | Buy/use viewing passes | Select package, purchase, view/verify pass | viewing packages/passes/payments; self-only | Shared, partial |
| Wallet `/wallet` | Customer wallet/balance | Review balance/transactions/top-up as present | wallet/payments; self-only; strict financial guard | Shared, partial |
| Assistant `/assistant` | Property search/conversation assistance | Query/refine/compare/contact | AI search and listing data; customer ownership/privacy | Shared, partial |

Buyer, Property Seeker and Customer currently have identical route destination fallback and shared page inventory. Distinct intended differences are not encoded in dashboard route or nav. Existing account routing test explicitly covers buyer/tenant fallback according to audit; no complete customer-role page/action tests found.

## Cross-role data-source and test trace checklist

Before acceptance, map every row to exact `useQuery`/server data function, mutation/action, Convex table/index and relationship in `convex/schema.ts`, and permission assertion. Domain families are intentionally not asserted as exact tables without tracing. Required missing tests: all 13 role × route authorization matrix; all visible actions success/failure/confirmation; empty/loading/error/retry; pagination/search/filter; ownership/agency/assigned-scope IDOR; financial redaction; desktop/tablet/mobile viewport parity; navigation destination/active states; every linked route existence. The repository has domain-level Convex tests but not this exhaustive UI matrix.
