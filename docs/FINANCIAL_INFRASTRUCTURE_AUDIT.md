# WEB INFO-NET Financial Infrastructure Audit

Audit scope: repository source review and a fresh `pnpm test` run. No financial schema or historical records were changed for this audit. The gateway default was previously changed to sandbox in `convex/lib/payments/config.ts`; it remains uncommitted alongside user-owned changes.

## Executive summary

The platform already has a substantial collections stack: provider adapters, server-side initiation and settlement, signed callbacks, idempotency, receipts, refunds, subscription billing, viewing entitlements, reconciliation, agency commission records and financial reports. Keep and extend these systems. The highest-priority safety issue found is configuration: the gateway default now resolves to sandbox, but explicitly setting `PAYMENT_GATEWAY_MODE=auto` still permits credentials to select live mode. Thus an invalid or legacy configuration can enable production processing. Set invalid configuration to sandbox and remove or constrain `auto` before deployment. Do not use a code-level default sandbox secret in a production deployment.

No external beneficiary transfer API, scheduled payout executor, or payout action was found in the searched Convex backend. `payoutDays`, commission status and calculated landlord shares are accounting/workflow data; they are not proof of payment execution. Preserve these records. Add an explicit fail-closed payout guard before any future executor is introduced.

## Architecture

```mermaid
flowchart TD
  Web[Next.js / Expo] -->|authenticated request| Convex[Convex functions]
  Convex --> Pricing[Server-side price resolution]
  Pricing --> Tx[paymentTransactions]
  Tx --> Adapter[Provider adapter registry]
  Adapter --> Providers[MTN / Airtel / bank / card / Flutterwave]
  Providers -->|signed callback or server verification| Events[paymentEvents]
  Events --> Settlement[paymentSettlements]
  Settlement --> Grant[Pass / subscription settlement]
  Tx --> Refund[paymentRefunds]
  Tx --> Receipt[paymentReceipts]
  Tx --> Reconcile[Payment reconciliation]
  Convex --> Commission[commissions / commissionRules]
  Convex --> Reports[Platform and agency reports]
```

## Inventory and findings

| Area                          | Files / records / interfaces                                                                                                                                                            | Current capabilities and tests                                                                                                                                                                            | Finding                                                                                                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gateway and providers         | `convex/payments.ts`; `convex/lib/payments/{config,registry,http,mtn,airtel,bank,card,flutterwave,sandbox}.ts`; `packages/payments/src/*`; `paymentTransactions`                        | Provider abstraction, pricing on server, sandbox adapters, initiation and provider status checks. `convex/test/payments.test.ts`, `paymentSignature.test.ts`, `paymentDigest.test.ts`                     | **KEEP / IMPROVE.** Default sandbox was changed; `auto` remains capable of live mode. Environment URLs should be validated against mode, and production must reject sandbox credentials/default secrets. |
| Creation and verification     | `convex/payments.ts`; `paymentTransactions`, `paymentEvents`, `paymentSettlements`                                                                                                      | References, server price resolution, status machine, amount/currency checks, provider query and callback settlement. Payment tests cover repeated requests, wrong amount, callback and state transitions. | **KEEP.** Audit service-purpose coverage and verify expected merchant/account identity per provider.                                                                                                     |
| Callbacks                     | provider adapter modules; `convex/payments.ts`; `paymentEvents`                                                                                                                         | Raw-body signature verification, event digest dedupe and settlement idempotency documented in `docs/architecture/payment-gateway.md`.                                                                     | **KEEP / IMPROVE.** Ensure all HTTP ingress routes pass raw bytes unchanged and enforce bounded payload/rate limits.                                                                                     |
| Reconciliation                | `convex/paymentReconciliation.ts`; `paymentSettlements`; admin payment/reconciliation screens                                                                                           | Compares platform transactions with provider statements; tracks discrepancies, manual settlement evidence and sign-off.                                                                                   | **KEEP.** Add environment/date filters and alerting/SLA on unresolved exceptions.                                                                                                                        |
| Refunds                       | `convex/payments.ts`, `convex/platform/finance.ts`; `paymentRefunds`; `/admin/refunds`                                                                                                  | Provider-capability-aware refunds; manual completion where provider cannot refund; tests in payment and platform-finance suites.                                                                          | **KEEP / IMPROVE.** Refund completion needs dual control and clear evidence/reference validation; do not report recorded manual refunds as provider-executed.                                            |
| Subscriptions                 | `convex/subscriptions.ts`, `convex/lib/subscriptions.ts`; `subscriptions`, `subscriptionInvoices`, `subscriptionPayments`, `subscriptionEvents`; admin and dashboard subscription pages | Invoices, activation/renewal, lifecycle and entitlement checks; `subscriptions.test.ts`, `subscriptionEnforcement.test.ts`.                                                                               | **KEEP / COMPLETE.** No assumed automatic recurring debit; ensure renewal reminders and customer-initiated payments are clearly surfaced.                                                                |
| Viewing-credit ledger         | `convex/viewingPasses.ts`, `convex/lib/passSettlement.ts`; pass purchase/entitlement and append-only `viewingCreditLedger`; pass/dashboard/admin screens                                | Credits issue only through settlement door; usage, reservation, expiry/refund movements. `viewingPasses.test.ts`, `viewingJourney.test.ts`.                                                               | **KEEP.** Confirm policy/package configuration enforces one pass unlocking multiple eligible properties and consistent expiry semantics.                                                                 |
| Commissions                   | `convex/commissions.ts`, transaction settlement in `convex/transactions.ts`; `commissions`, commission rules/ledger and audit records; `/admin/commissions`                             | Calculates beneficiary shares, statuses, approvals and reporting. `commissionCalculations.test.ts`, `transactionWorkflow.test.ts`.                                                                        | **KEEP / IMPROVE.** Names such as payable/approved represent obligations/workflow, not executed transfers. Make UI language explicit.                                                                    |
| Beneficiaries and payout data | Commission beneficiary fields and rule configuration in `convex/schema.ts`, `convex/commissions.ts`, `convex/agencyAdmin.ts`                                                            | Beneficiary type, label, user references and payout timing are recorded for calculation. No provider payout adapter/action or scheduled transfer found.                                                   | **KEEP / DISABLE FOR SAFETY.** No evidence of actual transfer capability in reviewed backend. Secure account-detail changes with verification and audit before future payout enablement.                 |
| Financial reporting           | `convex/platform/finance.ts`, `convex/financials.ts`, `apps/web/src/lib/data/platform-admin-repository.ts`, `/admin/revenue`, agency financial dashboard                                | Revenue/collections/refunds/reconciliation and agency income/expense statements.                                                                                                                          | **IMPROVE.** Platform reports are derived operational reports, not an accounting-grade double-entry ledger; explicitly separate sandbox/live and exclude pass-through funds from revenue.                |
| Permissions                   | `convex/lib/auth.ts`, `convex/lib/authorization.ts`, `convex/permissions.ts` and platform finance/reconciliation guards                                                                 | Backend role and agency access guards; tests across permissions, isolation, payments and reporting.                                                                                                       | **KEEP / IMPROVE.** Verify role matrix includes support-admin read/investigation without configuration/refund authority and legacy platform-admin normalization on every finance endpoint.               |

### Data relationships

`paymentTransactions` is the canonical payment lifecycle record. Provider callbacks and status checks generate events and settlement evidence. Successful payments then invoke a service-specific settlement (viewing entitlement or subscription invoice/payment). Refunds and receipts reference the transaction. Reconciliation compares transaction records with settlement evidence. Commission records are generated from completed deal/transaction workflows and reference beneficiaries; they do not automatically move funds.

## Payment security and sandbox configuration

| Control               | Assessment                                                                                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Environment selection | Default now resolves to `sandbox`; explicit `live` is required. **Gap:** `auto` still allows credentials to select live. Unknown values fall back to sandbox, which is good.                                                         |
| Endpoint selection    | Adapters have sandbox defaults in provider config, but endpoint overrides are environment-driven. Validate HTTPS and sandbox/live host allowlists; reject a live host in sandbox mode and vice versa.                                |
| Credential separation | Credentials are server-side and not returned in provider descriptors. **Gap:** no strict credential namespace separation for sandbox versus production values is evident across all providers.                                       |
| Webhook validation    | Adapter signature/auth checks and raw-body digest idempotency are implemented. Require provider-side transaction verification for any callback that lacks cryptographic authenticity.                                                |
| Payment verification  | Server performs provider status queries; frontend redirects do not settle payment. Amount, currency, reference and service record are validated. Merchant/beneficiary identity validation should be explicitly checked per provider. |
| References and replay | Internal reference/idempotency, callback digest, and settlement keys are used. Keep indexes unique by application-level checks and test concurrency behavior under Convex mutation retries.                                          |
| Production controls   | `PAYMENT_GATEWAY_MODE=live` can enable live if credentials are present. Add deployment-level approval marker, strict validation, and explicit separate prod credentials before accepting live collection.                            |
| Sandbox secret        | `DEFAULT_SANDBOX_SECRET` is a known fallback. Safe only for isolated local test fixtures. Production sandbox deployments should require a strong configured secret and fail closed if absent.                                        |

## Payout safety review

Searched commission, transaction, payment adapter, schema and scheduled/backend code for payout/transfer execution. Found: payout timing configuration (`payoutDays`), commission beneficiary amounts/statuses, calculated landlord payout summaries, and sandbox payment-transfer instructions for payer bank transfer. Did **not** find an outbound beneficiary transfer adapter, provider disbursement endpoint, payout scheduler, or admin execution mutation in the reviewed source. The inbound bank adapter explicitly describes a payer-initiated transfer.

Conclusion: reviewed records appear to calculate and track obligations; they do not demonstrate a real beneficiary payout path. This is a code search conclusion, not a production deployment/network audit. Do not delete historical commission records. Before any payout feature: add a server-side `PAYOUTS_ENABLED=false` hard stop; require separate live approval and provider disbursement credentials; verify beneficiary ownership and account changes; enforce sanctions/fraud/limits and available cleared balance; require maker-checker approval; use idempotency and provider status verification; record immutable payout instructions, events and reconciliation; test sandbox disbursement; obtain legal/compliance and provider approval. Never interpret commission `approved` as money sent.

## Test execution

Command run independently: `pnpm test` (which runs package build then Node test runner over `convex/test/*.test.ts`, `apps/web/test/*.test.ts`, and backup tests). Package build completed successfully for all five packages. The test process was still running when execution output was collected; no final exit code or TAP summary was obtained. Therefore unit/integration/Convex/payment/refund/reconciliation/subscription/viewing-credit/payout-safety results are **inconclusive**, not passing. Payout safety currently has no dedicated test suite identified. Rerun and capture the final exit code before release. No failures can be attributed to the gateway default change from the available output.

## Promotions marketplace design (no implementation in this audit)

Reuse `paymentTransactions` and payment provider adapters. Add a promotion product catalogue/config record and a property promotion purchase/entitlement record only after confirming no existing equivalent in schema and listing moderation flow. Checkout references a server-priced product and property; only verified payment activates the purchase. Eligibility checks require published/moderated property and authorized owner/agency. Store placement, duration, purchased price/version, start/end, buyer, property and payment reference. Expiry uses Convex scheduler or indexed expiry sweep; renewal creates a new purchase. Impressions/click metrics are reported only if actual analytics events exist. Deduplicate activation by payment reference; refunds reverse entitlement according to policy. Do not expose guarantees of traffic or leads.

## Double-entry ledger gap analysis and design

The current payment, refund, settlement, commission and viewing-credit records provide source evidence but are not a single accounting-grade journal. Do not backfill historical records until reconciliation and migration are approved.

Proposed chart (UGX accounts; environment dimension required):

| Account                            | Type                   | Posting examples                                     |
| ---------------------------------- | ---------------------- | ---------------------------------------------------- |
| Provider clearing receivable       | Asset                  | Debit gross provider-confirmed settlement            |
| Cash/settlement bank (future only) | Asset                  | Debit confirmed statement settlement                 |
| Subscription revenue               | Revenue                | Credit earned subscription amount                    |
| Viewing service revenue            | Revenue                | Credit recognized pass revenue                       |
| Promotion revenue                  | Revenue                | Credit recognized promotion revenue                  |
| Platform fee/commission revenue    | Revenue                | Credit only platform-retained contractual fee        |
| Provider processing expense        | Expense                | Debit confirmed provider fee                         |
| Refund payable                     | Liability              | Credit approved refund obligation                    |
| Refund expense/contra-revenue      | Contra revenue/expense | Debit per accounting policy on completed refund      |
| Tax payable                        | Liability              | Credit tax collected, excluded from revenue          |
| Customer/beneficiary funds payable | Liability              | Credit funds held for others; never platform revenue |
| Unapplied/exception clearing       | Liability/asset        | Temporary, aged and reconciled exception only        |

Journal headers should hold immutable reference, environment, currency, source type/id, payment/provider reference, posting/reversal status, timestamps and actor. Lines hold account, debit/credit integer minor units, currency, optional agency/customer dimensions. Enforce balanced debit/credit totals in one Convex mutation, append-only postings, idempotent source key, and correction by reversal plus replacement.

Source mappings: verified payment/settlement; subscription invoices (recognize over service period, not necessarily on cash receipt); pass purchase and redemption/expiry policy (deferred revenue until earned if applicable); promotions over campaign duration; provider fee evidence; refund request versus completed refund; commission obligation as payable; taxes as liability. Provider clearing remains distinct from funds owed to beneficiaries. Refunds reverse the original revenue/receivable and record provider fee treatment separately. Reconciliation should compare each journal source to payment/settlement/refund evidence and provider statements, separated by sandbox/live.

Migration plan: (1) freeze account mapping and accounting policy; (2) export and reconcile source records by environment/provider/currency; (3) resolve duplicates, missing settlements and refunds; (4) create opening balance only from independently validated statements and signed trial balance; (5) dry-run journal generation and prove balanced totals and traceability; (6) independent finance sign-off; (7) start prospective postings at a cutover timestamp; (8) migrate historical items only in a separately approved, reversible batch with immutable source links and reconciliation report. No migration performed.

## Classification and roadmap

| Priority | Classification         | Action                                                                                                                                                                     |
| -------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0       | **IMPROVE**            | Make `sandbox` the only implicit mode; constrain `auto`; reject invalid mode, incompatible endpoints, missing sandbox secrets and live credentials in sandbox deployments. |
| P0       | **DISABLE FOR SAFETY** | Keep beneficiary payout execution unavailable; add explicit feature guard before any new executor. Current reviewed source has no outbound executor to disable.            |
| P1       | **KEEP**               | Preserve payment gateway, service settlement, viewing credit ledger, invoices, refunds and reconciliation as sources of operational truth.                                 |
| P1       | **IMPROVE**            | Add role matrix/security tests, environment-scoped admin reporting, unresolved exception alerts, and dual-control refund completion.                                       |
| P2       | **INTRODUCE**          | Build promotions as a priced entitlement tied to existing verified payment flow and listing moderation.                                                                    |
| P2       | **INTRODUCE**          | Add accounting policy and append-only double-entry journal prospectively after source reconciliation and design review.                                                    |
| P3       | **COMPLETE**           | Add audited sandbox acceptance scenarios, payout-block tests, runbook and production readiness checklist.                                                                  |

Risks/dependencies: provider sandbox behavior and statement access; accounting/tax policy and Uganda compliance advice; Convex scheduled-workflow limits; property moderation/ownership rules; provider live credential and merchant-account separation; final full-suite exit status. No database tables were added or modified.

## 19 December 2026 verification addendum

The prior report's P0 finding that `auto` could silently use a simulation is
historical and is corrected by the current source. In
`convex/lib/payments/config.ts`, `auto` is the default; a provider with all
required credentials may resolve to live, and a provider missing credentials is
disabled. Sandbox is selected explicitly and is disabled without a callback
secret. A live provider is also disabled when its declared environment or base
URL is a sandbox/test endpoint. `convex/test/paymentGatewayMode.test.ts` covers
mode resolution; it passed in the full root suite. The historical classification
table above should be read with this correction.

The final `pnpm test` run passed 1,066 tests across 218 suites, including the
repository's payment, viewing-pass, refund, subscription, settlement and
commission tests. No financial schema or records were changed, no provider
sandbox journey was initiated, and no live money was moved. The offline web
build forced the Convex URL blank. These results verify repository behavior
under tests; they do not prove provider credentials, statements, merchant
identity, production callback configuration, reconciliation or payout
execution. A dedicated provider sandbox journey and current production
configuration review remain required before launch.
