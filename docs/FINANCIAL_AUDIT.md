# Subscription financial audit

## Existing controls reused

- Subscription prices, currency, billing cycle, limits and capabilities come from an administrator-managed plan and are copied to the subscription.
- Subscription invoices and payments are separate records from property viewing payments.
- Subscription checkout uses the existing in-app payment gateway and the `agency-subscription` purpose. The provider callback is verified server side before settlement; duplicate payment references/callbacks are covered by existing tests.
- A pending or frontend success response does not grant a paid period. Renewal issues an invoice and access changes when a valid payment is settled.
- Cancellation, plan changes, renewal and payment events are recorded in subscription history and the audit log.
- No automatic recurring charge is introduced.

## Reporting limits

Current data supports subscription invoices, payments, plan status and event history. The implementation does not establish complete revenue recognition, processor fee allocation, refund accounting, trial conversion rates, churn/renewal cohorts or verified MRR/ARR reporting. Projected plan value must not be reported as collected cash. No finance totals were computed from production records in this work.

Viewing pass purchases remain independent: a subscription does not grant unlimited views, and a viewing pass payment cannot activate an agency subscription. Existing payment purpose, entitlement and callback rules remain separate.

## Rollout checks

Keep gateway sandbox mode for tests. Before live activation, reconcile provider transaction references, invoice amounts, UGX currency, account ownership, callback signatures, idempotency, refund paths and ledger entries in staging. Compare paid subscription invoices to verified collected payments before reporting revenue. A production payment was not initiated for this audit.
