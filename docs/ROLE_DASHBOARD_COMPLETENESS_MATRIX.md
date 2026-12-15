# 13-role dashboard completeness matrix

Read alongside `ROLE_DASHBOARD_TAB_INVENTORY.md`. `P` = page source exists but end-to-end content/data/actions/permission/responsive behavior not fully verified; `M` = role-specific landing missing; `S` = shared marketplace page, not differentiated by role. No `C` (verified complete) is assigned because the requested acceptance checks were not run. “Mobile unverified” applies to every row.

| # | Role | Landing | Accessible route families (source inventory) | Page status | Feature status | Mobile | Main missing evidence |
|---:|---|---|---|---|---|---|---|
| 1 | Platform Super Admin | `/admin` | overview, agencies, agents, analytics, approvals, audit, billing, commissions, disputes, fraud, landlords, listings, payments, plans, refunds, revenue, security, settings, subscriptions, trust, users, viewing-passes | P (21 routes) | P | Unverified | Page/action query mapping, decision safeguards, exports, UI acceptance |
| 2 | Platform Support Admin | `/admin` shared | Same 21 admin routes; effective permission exclusions | P (21 routes) | P | Unverified | Navigation and every action proven support-safe; denial tests |
| 3 | Legacy Platform Admin | `/admin` | Same 21 admin routes | P (21 routes) | P | Unverified | Alias tests and parity with super-admin decisions |
| 4 | Agency Owner | `/dashboard` | 28 nav destinations; 34 route pages incl nested | P (34 routes) | P | Unverified | Owner role-specific overview and full workflow coverage |
| 5 | Agency Admin | `/dashboard` shared | Same; filtered by permissions | P (34 routes) | P | Unverified | Verify no subscription/configure escalation; scope tests |
| 6 | Agency Manager | `/dashboard` shared | Same; filtered by permissions | P (34 routes) | P | Unverified | Team/settings denial; operational workflows and scope |
| 7 | Property Manager | `/dashboard` shared | Same; filtered by permissions | P (34 routes) | P | Unverified | Accurate tenancy/rent emphasis; reporting/financial scope |
| 8 | Agent | `/dashboard` shared | Same; filtered by permissions and property scope | P (34 routes) | P | Unverified | Assigned-property limitations, no broad agency data |
| 9 | Landlord | `/landlord` | home, tenants | P (2 routes) | P | Unverified | Ownership-based property/lease/financial flows |
| 10 | Tenant | `/tenant` | tenancy home | P (1 route) | P | Unverified | Lease, payments, maintenance, documents and isolation |
| 11 | Buyer | `/listings` | shared customer routes: listings, profile, saved, compare, viewings, deals, notifications, support, passes, wallet, assistant | S (11 families) | P | Unverified | No personalized home; owner scope and actions |
| 12 | Property Seeker | `/listings` | Same shared customer routes | S (11 families) | P | Unverified | Role distinction absent; personalized home/tests |
| 13 | Customer | `/listings` | Same shared customer routes | S (11 families) | P | Unverified | Role distinction absent; legacy customer access tests |

## Route-count summary

- Roles covered: **13 of 13**.
- Platform admin page routes: **21**.
- Agency dashboard route pages, including nested details/create/edit: **34**.
- Landlord page routes: **2**; tenant page routes: **1**.
- Role dashboard route page files total: **58**. Shared marketplace customer route families: **11**, reused by roles 11–13 (not included in 58 role dashboard route count).
- Verified complete features: **0** (none were subjected to exhaustive acceptance testing in this read-only inventory phase).
- Partial/unverified: **58 dashboard page routes**, plus shared marketplace families and individual workflow features.
- Missing role-specific dashboard: buyer, property-seeker and customer personalized landing (3 roles); distinct support landing/navigation is also not evidenced.
- Unverified mobile experiences: **all 13 roles**, including every route family.

These are evidence counts, not judgments that every route is broken. The audit was deliberately limited to source inspection and documentation; it did not run UI tests or alter application behavior.
