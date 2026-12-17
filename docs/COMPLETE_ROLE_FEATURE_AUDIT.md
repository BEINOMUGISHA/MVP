# Role and feature coverage audit

This is a source-based launch audit, not a claim of legal compliance or successful production-device acceptance. Roles come from `packages/shared/src/types/domain.ts`; destinations are centralized in `packages/shared/src/constants/dashboard.ts`; backend authorization is defined in `packages/business-logic/src/permissions.ts` and enforced by Convex handlers.

## Roles and intended areas

| Role | Intended web area | Intended mobile area | Scope |
| --- | --- | --- | --- |
| `platform-super-admin` | `/admin` | `/profile` | Platform administration, subject to platform permissions |
| `platform-admin` | `/admin` | `/profile` | Platform administration, subject to platform permissions |
| `platform-support-admin` | `/admin` | `/profile` | Support operations; restricted from sensitive money/role decisions |
| `agency-owner` | `/dashboard` | `/workspace` | Own agency, membership and authorized territories |
| `agency-admin` | `/dashboard` | `/workspace` | Own agency within granted permissions |
| `agency-manager` | `/dashboard` | `/workspace` | Own agency within granted permissions |
| `property-manager` | `/dashboard` | `/workspace` | Assigned agency properties and granted operations |
| `agent` | `/dashboard` | `/workspace` | Assigned listings, customers and work |
| `landlord` | `/account/landlord` | `/profile` | Owned/managed property records |
| `tenant` | `/account/tenancy` | `/tenancy` | Own tenancy and related records |
| `buyer`, `property-seeker`, `customer` | `/account` | `/saved` | Own account, searches, viewings and purchases |

Agency roles without an active membership are routed to their own account until membership exists. Mobile has a reduced set of administration screens; administration remains available on web. This surface difference must be communicated in-product wherever mobile links to an unavailable operation.

## Implemented coverage and follow-up

- Shared role landing destinations are tested in `convex/test/dashboardRouting.test.ts` and `apps/mobile/test/dashboard-routing.test.ts`.
- Backend permission and tenant-isolation coverage exists in `convex/test/qa-role-matrix.test.ts` and `convex/test/tenantIsolation.test.ts`.
- Dashboard routes use `AgencyGate`; backend permission enforcement remains authoritative.
- Mobile screens have shared loading, empty and error components. A scan found utility-level null returns plus route-level guarded returns; each route-level case requires individual acceptance review.
- Missing public listing/agent/agency records show explicit empty states. Mobile root font loading now displays a loading state instead of rendering nothing.
- Jurisdiction-specific agency authorization and legal/compliance rules are not assumed by this audit. Verify deployment configuration and product policy before enabling a new country.

## Launch acceptance still required

Run signed-in journeys for each role on web and native iOS/Android, including empty data, revoked membership, expired session, offline mode, denied permission, and each supported territory. Check every visible button and deep link. These device/service acceptance checks are not represented by unit tests alone.
