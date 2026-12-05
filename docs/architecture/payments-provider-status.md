# Payment provider status

Which payment providers are taking real money, and which are still in sandbox
mode.

**As of 4 December 2026 — no provider is taking real money.** Every provider
below runs in the sandbox, because the deployment has no provider credentials
configured. A sandbox payment never moves money, and it is labelled as one
everywhere it appears.

This is the honest position, and it is deliberate: the alternative — a
provider that silently pretends to work — is how a customer ends up told a
payment succeeded when it did not.

---

## The table

| Provider                | Method        | Status     | Takes real money? | What is missing                                                                                   |
| ----------------------- | ------------- | ---------- | ----------------- | ------------------------------------------------------------------------------------------------- |
| **MTN Mobile Money**    | Mobile money  | 🟡 Sandbox | No                | `MTN_MOMO_API_KEY`, `MTN_MOMO_API_SECRET`, `MTN_MOMO_SUBSCRIPTION_ID`, `MTN_MOMO_CALLBACK_SECRET` |
| **Airtel Money**        | Mobile money  | 🟡 Sandbox | No                | `AIRTEL_MONEY_CLIENT_ID`, `AIRTEL_MONEY_CLIENT_SECRET`                                            |
| **Bank transfer**       | Bank transfer | 🟡 Sandbox | No                | `BANK_PAYMENT_CALLBACK_SECRET` — and, for real money, the account details in `BANK_PAYMENT_*`     |
| **Debit / credit card** | Card          | 🟡 Sandbox | No                | `CARD_GATEWAY_SECRET_KEY`, `CARD_GATEWAY_CALLBACK_SECRET` and a card gateway to talk to           |

🟢 Live = configured and moving real money · 🟡 Sandbox = safe simulation, no money moves · 🔴 Disabled = refused outright

---

## What each provider can do

These are the capabilities of the code, not of the provider. They hold in both
live and sandbox mode.

| Provider            | Callbacks | Status checks | Refunds   | Reversals |
| ------------------- | --------- | ------------- | --------- | --------- |
| MTN Mobile Money    | ✅        | ✅            | ❌ manual | ✅        |
| Airtel Money        | ✅        | ✅            | ❌ manual | ✅        |
| Bank transfer       | ✅        | ❌            | ✅ manual | ❌        |
| Debit / credit card | ✅        | ✅            | ✅        | ✅        |

**"Manual"** means the provider cannot return the money through its own API.
The gateway records the refund as one an administrator has to complete, and
the reconciliation dashboard lists it under "Refunds to complete". The
customer is owed the money either way, so the refund is never silently
dropped.

---

## What has and has not been verified

This matters more than the table above, so it is stated plainly.

### Verified — by the test suite

`convex/test/payments.test.ts` drives every provider through the full
lifecycle in sandbox mode, and the sandbox speaks **that provider's own wire
format**, signed the way that provider signs. So the following are proven:

- MTN notifications are parsed, their `X-Signature` is verified against the
  secret, their `SUCCESSFUL` / `FAILED` / `CANCELED` / `PENDING` statuses are
  mapped, and their `payeeReference` is matched to the right payment.
- Airtel notifications are authenticated against the secret in the
  `Authorization` header, and their `SUCCESS` / `FAILURE` / `PENDING`
  statuses are mapped.
- Bank notifications and card notifications are parsed and their signatures
  verified.
- The amount check, the state machine, the idempotency of a repeated
  callback, the credit issuance, the refunds, the receipts and the
  reconciliation all behave as specified — for every provider, because they
  are provider-independent by construction.

### Implemented but never exercised against a real provider

The **live** code paths — the HTTP calls to MTN's collection API, to Airtel's
collection API and to the card gateway — are written against each provider's
published API shape, but they have never been run, because no credentials
exist. Until they are:

- **Do not point a production deployment at them.** Set
  `PAYMENT_GATEWAY_MODE=live` only after the provider has been tested end to
  end against its own sandbox with real credentials.
- **Expect the first live run to need adjustment.** Provider APIs move, and
  the sandbox proves the _parsing and the signature check_ rather than the
  _network conversation_.

### The card provider is a seam, not an integration

No card gateway was named for this platform, so the card adapter is written
against a documented seam: `POST {base}/sessions` to open a checkout, a
signed callback to settle it, `POST {base}/refunds` to return the money.
Whoever plugs in the actual gateway implements that one call. Everything
around it — the state machine, the idempotency, the reconciliation — is
already finished and tested.

---

## Turning a provider live

1. **Get the credentials** from the provider. Each provider issues a
   subscription and a callback secret of its own.
2. **Set them on the deployment.** Never in the repository:
   ```bash
   npx convex env set MTN_MOMO_API_KEY <value>          # dev
   npx convex env set MTN_MOMO_API_KEY <value> --prod   # production
   ```
3. **Set `PAYMENT_GATEWAY_MODE=live`.** This is the step that matters. In
   `live` mode a provider with missing credentials is **disabled** rather
   than downgraded to a simulation, so a half-configured deployment refuses
   payments instead of pretending to take them.
4. **Test against the provider's own sandbox first**, then its production.
5. **Check the dashboard.** The provider card turns green and the note
   disappears when the provider is live. The reconciliation dashboard is the
   place to confirm that the money that arrives is the money that was
   recorded.

### The bank transfer is different

A bank transfer has no API to call, so the "live" configuration for it is
about _receiving_ the money rather than requesting it:

- the account details in `BANK_PAYMENT_*` are what the payer is told;
- the settlement arrives either from a bank integration that posts a signed
  notification to `/api/payments/callback/bank`, or from an administrator
  recording it on the reconciliation dashboard.

Both routes end in the same place — a settlement against the payment — and
only then does the payment count as paid.

---

## The environment

| Variable                  | Where it goes                          |
| ------------------------- | -------------------------------------- |
| `PAYMENT_GATEWAY_MODE`    | The deployment (`npx convex env set`). |
| `PAYMENT_SANDBOX_SECRET`  | The deployment.                        |
| `MTN_MOMO_*`              | The deployment.                        |
| `AIRTEL_MONEY_*`          | The deployment.                        |
| `BANK_PAYMENT_*`          | The deployment.                        |
| `CARD_GATEWAY_*`          | The deployment.                        |
| `PAYMENT_CARD_RETURN_URL` | The deployment.                        |

None of them is ever written to the database, and none of them appears in a
query result, an audit row or the payment event log. The dashboard shows the
_names_ of the ones that are missing, so an operator knows what to configure —
never their values.

See [the payment gateway architecture](./payment-gateway.md) for how the
mode is decided and why `live` refuses rather than downgrades.
