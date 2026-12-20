# Subscription migration and rollout plan

## Code migration included

`installDefaultPlans` migrates only untouched built-in Starter and Professional plan rows from 14 to 30 trial days. It detects an untouched row by matching its original `createdAt` and `updatedAt` timestamps. Plan rows edited by an administrator are preserved, and existing subscription records/trial expiry timestamps are never rewritten. The change is idempotent.

The migration runs when the existing plan installer/seed operation is run. This code change does not access or mutate production data. Before production rollout, take the standard Convex backup and run the plan installer in the approved environment, then inspect plan trial lengths and existing subscriptions.

## Rollout sequence

1. Deploy the schema and functions to a staging deployment and retain a backup.
2. Run the default plan installer; confirm Starter and Professional show 30 days unless an administrator had customized them.
3. Inventory agency subscriptions, periods, invoice/payment state and billing permissions. Preserve every valid paid period and valid trial date.
4. Identify commercial agencies with no subscription. The web and native billing screens now offer plan selection and initial trial registration; do not force an unexpected trial restart.
5. Test owner, delegated billing administrator, employee, multi-agency member and exempt customer/tenant roles in isolated accounts. Verify that a lapse in one agency does not globally lock a user.
6. Verify sandbox provider callback, invoice settlement and restoration on every supported provider. Do not use live funds for rollout tests.
7. Confirm reminder delivery and the public listing policy. The current app retains records and stops protected writes, but does not implement a configurable public listing visibility grace policy.
8. Notify affected users before enabling mandatory production route enforcement; set the effective rollout date only after the account inventory is reviewed.
9. Monitor failed/pending payments and support intake. Do not enable automatic recurring charges without explicit customer consent and provider support.

## Open migration gaps

- Independent landlords and independent agents need an approved commercial-account schema and verified identity/duplicate policy.
- Trial extensions, exemptions and suspension/restoration need audited platform-admin mutations and role authorization.
- Existing built-in plan rows customized by an admin are intentionally not overwritten. Review those terms before rollout.
- Email/push/SMS notification delivery, listing visibility grace and full subscription revenue reporting remain separate work.
- Production data and provider configuration were not accessed or changed by this implementation.
