# Subscription architecture

## Current model

WEB INFO-NET uses the existing Convex agency subscription system. One `subscriptions` record belongs to one agency and copies its plan, price, limits, capabilities and current period. `agencyMemberships` define who belongs to the agency; staff inherit its access and do not buy individual subscriptions. The unique agency lookup prevents a second subscription from being registered for the same agency.

`convex/lib/subscriptions.ts` derives entitlement from trusted server time whenever access is read. Protected mutations call `requireWriteAccess` or `requireAgencyWriteAccess`; the latter checks the caller's role permission and then the agency's subscription. Plan usage checks remain separate from the subscription check. A client supplied role, trial flag, device time or cached value cannot grant backend access.

## Lifecycle

An eligible agency starts on the lowest ranked active plan. The plan's configured trial length is applied on the backend, with 30 days as the Starter and Professional default. A new agency is provisioned in `convex/agencies.ts`; manual registration also starts the configured trial even if an older client sends `startTrial: false`. The existing `by_agency` record prevents reinstall, login or repeat registration from starting another trial.

The backend computes access for reads and protected writes from trial and billing dates, invoice state and plan grace period. The scheduled sweep updates status history, prepares the next invoice and writes deduplicated in-app reminders. Failure to run the sweep does not leave an expired period writable: access derives from dates at the point of use.

Subscription payments reuse the in-app payment pipeline, purpose `agency-subscription`, provider callback verification and invoice settlement. A pending or client-reported success does not activate paid entitlement. Automatic recurring charges are not implemented; renewal is user initiated.
Viewing package management and viewing pass purchases remain outside the agency subscription gate.

## Application surfaces

- Web dashboard context reads `subscriptions:getAccess`. Restricted routes display the shared billing gate and fail closed if entitlement cannot be verified. Billing remains available to members with `subscription:manage`.
- Native workspace layout reads the same query and checks entitlement on restricted route entry and app resume. Both clients display a trial countdown from backend dates.
- Server enforcement is applied to listing creation/edit/publication, team growth and role changes, agency/branch settings, selected CRM creation/assignment, workflow configuration, new agreement/offer creation and commission configuration.
- Reads, account security, billing, tenant and rent servicing, urgent maintenance, existing viewing and transaction commitments, payment reconciliation and record withdrawal remain available according to their role permissions.

## Known model boundaries

Independent landlord subscriptions and independent agent subscriptions are not represented in the schema. The commercial billing boundary today is an agency. User roles such as tenant, buyer, property seeker and customer have no agency subscription dependency; platform staff retain existing role restrictions. Admin trial extensions and explicit subscription exemptions are not implemented. In-app notifications are supported; outbound email, push and SMS delivery are not connected by the notification writer.

See [the role matrix](./SUBSCRIPTION_ROLE_MATRIX.md), [the entitlement matrix](./SUBSCRIPTION_ENTITLEMENT_MATRIX.md), and [the migration plan](./SUBSCRIPTION_MIGRATION_PLAN.md).
