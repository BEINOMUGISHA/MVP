# The payment gateway

WEB INFO-NET takes money through four kinds of provider — MTN Mobile Money,
Airtel Money, a bank transfer and a card — for five kinds of thing: a viewing
pass, rent, an agency subscription, a property management fee and an
authorised transaction.

The providers disagree about everything. MTN calls a payment a
"request-to-pay" and signs a JSON body; Airtel calls it a "collection" and
authenticates a callback with a secret in a header; a bank has no API at all;
a card gateway redirects the payer and posts the outcome back. If the
platform's payment code knew about those differences, every new provider
would mean a new branch through every part of the system.

So it does not know about them. Each provider sits behind an **adapter**, and
the rest of the system speaks one language: `PaymentProviderAdapter` in
`@webinfo-net/payments`.

---

## The shape of the code

| Module                                    | What it holds                                                                     |
| ----------------------------------------- | --------------------------------------------------------------------------------- |
| `packages/payments/src/types.ts`          | The vocabulary: providers, methods, states, purposes, and the adapter contract.   |
| `packages/payments/src/reference.ts`      | Transaction references — the identity of a payment and its idempotency key.       |
| `packages/payments/src/idempotency.ts`    | The three idempotency keys, and the derived key for a request with none.          |
| `packages/payments/src/digest.ts`         | The content digest that recognises a redelivered callback.                        |
| `packages/payments/src/state.ts`          | The payment state machine: which state may move to which.                         |
| `packages/payments/src/amount.ts`         | The money rules: whole numbers, a ceiling, no fractions.                          |
| `packages/payments/src/signature.ts`      | HMAC-SHA256, constant-time comparison, and the bytes that are signed.             |
| `packages/payments/src/receipt.ts`        | Receipt numbers and receipt bodies.                                               |
| `packages/payments/src/reconciliation.ts` | The arithmetic that compares the platform's books with the providers'.            |
| `convex/lib/payments/config.ts`           | Which provider is live, which is sandboxed, and which credential is missing.      |
| `convex/lib/payments/mtn.ts`              | The MTN adapter.                                                                  |
| `convex/lib/payments/airtel.ts`           | The Airtel Money adapter.                                                         |
| `convex/lib/payments/bank.ts`             | The bank transfer adapter.                                                        |
| `convex/lib/payments/card.ts`             | The card adapter.                                                                 |
| `convex/lib/payments/sandbox.ts`          | The sandbox: each provider's own wire format, signed the way that provider signs. |
| `convex/lib/payments/registry.ts`         | The one place that decides which adapter answers for a provider.                  |
| `convex/lib/payments/http.ts`             | Talking to a provider's API: timeouts, and failures that say what went wrong.     |
| `convex/payments.ts`                      | The gateway itself — start, read, settle, refund, receipt, history.               |
| `convex/paymentReconciliation.ts`         | The administrator's dashboard, and the actions behind it.                         |
| `convex/lib/passSettlement.ts`            | The one door that issues viewing credits.                                         |

Everything in `packages/payments` is pure. No database, no network, no clock
it did not ask for, no randomness it did not accept. That is what makes the
rules testable, and it keeps the provider-specific code in the adapters.

---

## The five payment purposes

A payment always says what it is for. The purpose decides what a settled
payment _grants_, and it is what lets one ledger serve all five uses without
any of them knowing about the others.

| Purpose                   | What settles it                                              | What it grants                                          |
| ------------------------- | ------------------------------------------------------------ | ------------------------------------------------------- |
| `viewing-pass`            | A provider callback, or an agency recording a manual payment | Viewing credits, through the one credit-issuance door   |
| `rent`                    | A provider callback                                          | The rent invoice is marked paid and its balance reduced |
| `property-management-fee` | A provider callback                                          | The same, against the invoice the fee was billed on     |
| `agency-subscription`     | A provider callback                                          | The subscription becomes active                         |
| `authorized-transaction`  | A provider callback                                          | The payment record itself, against a named agency       |

Only the first one grants anything to a person. The others settle an
agreement the platform already holds.

---

## The life of a payment

```
                    ┌──────────────┐
                    │   pending    │  recorded; no money has moved
                    └──────┬───────┘
                           │
                    ┌──────▼───────┐
                    │  processing  │  the provider has it and is working
                    └───┬───────┬──┘
                        │       │
          ┌─────────────▼─┐   ┌─▼────────────┐
          │   succeeded   │   │    failed    │  terminal
          └───┬───────┬───┘   └──────────────┘
              │       │
   ┌──────────▼──┐ ┌──▼───────────────┐
   │  refunded   │ │ partially-refunded│
   └─────────────┘ └──────────────────┘
              ┌──────────┐
              │ reversed │  the provider undid the payment
              └──────────┘
```

The rules live in `packages/payments/src/state.ts` and are the same for every
provider. A payment that has failed cannot become successful later. A refunded
payment cannot be refunded again. A callback that asks for a move the
machine does not allow is refused, recorded, and the payment does not move.

---

## The provider contract

Every provider fulfils four methods and nothing more:

```ts
interface PaymentProviderAdapter {
  readonly key: PaymentProviderKey;
  readonly label: string;
  readonly mode: 'live' | 'sandbox' | 'disabled';
  readonly capabilities: ProviderCapabilities;

  initiate(request: ProviderInitiateRequest): Promise<ProviderInitiation>;
  verifyCallback(
    request: ProviderCallbackRequest,
  ): Promise<CallbackVerification>;
  query(request: ProviderStatusRequest): Promise<ProviderStatusOutcome>;
  refund(request: ProviderRefundRequest): Promise<ProviderRefundOutcome>;
}
```

Everything else about a provider — its base URL, whether it can refund, which
methods it takes — is a _property_ of the adapter rather than a branch in the
payment code. Adding a provider is a new adapter, never a new branch.

The initiation result is **data**, not a redirect, because the payer is not
always in a browser. A mobile-money payment is a message and a number to
dial; a card payment is a URL; a bank transfer is a set of steps.

---

## Security

### All verification happens on the server

A payment reaches `succeeded` when the **backend** has confirmed it with the
provider — through a verified callback or through a server-side status
check. Nothing a browser says can move it there.

There is no function that takes a client's word for a payment. The browser
can call `syncPaymentStatus`, and what that does is ask the _provider_; the
provider's answer, checked the same way a callback is checked, is what moves
the payment.

### Callbacks are signed

Every provider that supports callbacks signs its payload with a shared
secret. The signature covers the **raw bytes** of the body, not a
re-serialised object, because re-serialising changes the bytes and the
signature stops matching. A missing signature is a failed signature: there
is no "unsigned but trusted" path.

The comparison is constant-time. A comparison that returns early on the
first wrong character leaks, character by character, how much of a forged
signature was right.

Airtel authenticates its callbacks with the client secret in a header rather
than by signing the body. That is a weaker guarantee, and the gateway treats
it as one: the secret must match exactly, and a callback without it is
refused.

### Idempotency, three times over

| What can be delivered twice | The key that decides           | Where                                    |
| --------------------------- | ------------------------------ | ---------------------------------------- |
| The request to pay          | The idempotency key            | `paymentTransactions.by_idempotency_key` |
| The provider's callback     | The digest of the body         | `paymentEvents.by_event_key`             |
| The provider's settlement   | The provider and the reference | `paymentSettlements.by_settlement_key`   |

The callback key is the **digest of the raw body** rather than the
provider's own event id, because some providers reuse one identifier across
every notification about the same payment. A redelivery is the same bytes, so
the digest is the same; a notification that says something new differs in at
least one byte.

A repeated request returns the payment that already exists. A repeated
callback changes nothing. A repeated settlement line is refused.

**The client should send the key.** A client-supplied key always finds its own
payment, settled or not, and it is the only way to tell a retry apart from a
deliberate second purchase. Without one, the gateway derives the key from
what the payment _is_ — who is paying, how much, for what — and reuses it
only while that payment is still in flight. Once the first payment has
settled or failed, the next purchase of the same thing gets a key of its own,
so a customer is never locked out of buying again. The cost of that fallback
is that a retry arriving _after_ the first payment settled cannot be
recognised as a retry — which is exactly what the client-supplied key is for.

### Credits follow money, never the other way round

A viewing pass grants its credits **inside the settlement**, after the
provider's amount has been checked against the amount that was asked for. A
callback for the wrong amount does not grant credits — the payment is marked
failed, the money is recorded as a settlement so an administrator can see it
and refund it, and no pass is issued.

Every path that can grant credits goes through one door:
`issueViewingPassEntitlement` in `convex/lib/passSettlement.ts`. The manual
confirmation an agency records for a cash payment and the provider callback
that settles a gateway payment both call it. There is no third path, so the
promise — _a verified payment issues credits, exactly once_ — is only as good
as the number of places that could break it, which is one.

### The address waits for the money

A paid viewing is confirmed by the payment, not by the agency. The booking is
written _before_ the money moves, so that the agent's slot is held while the
payment is in flight — which means "the customer pressed pay" is not "the
customer paid", and the two must never be confused.

The exact address of a listing, and the navigation to it, are released on the
strength of a payment:

| What the viewer holds                     | What they are shown  |
| ----------------------------------------- | -------------------- |
| A viewing credit from a pass they bought  | the exact address    |
| A paid viewing whose payment has settled  | the exact address    |
| A paid viewing whose payment is in flight | an approximate point |
| A free viewing the agency has confirmed   | the exact address    |

Two rules keep that true, and they are checked in different places on purpose.
The **mutation** refuses: `confirmViewing` will not confirm a paid viewing
whose payment has not arrived, so a booking cannot be marked as agreed before
the money is there. The **map gate** refuses as well: `maps.ts` withholds the
exact location from any paid viewing whose payment has not settled, so a
booking that is marked `confirmed` by some other route still does not hand
out the street address.

The customer sees the same rule from their side. The journey answer carries a
`paymentState` — `free`, `paid` or `unpaid` — and the directions stay
locked until it is `paid`.

### Credentials never leave the backend

Provider secrets are read from the environment at call time. They are never
written to the database, never put in a query result, and never put in an
audit row. The provider list the dashboard reads carries a label, a mode, a
list of capabilities and — when something is missing — the **names** of the
environment variables that are missing. A variable's name is configuration
guidance; its value would be the credential.

The audit trail scrubs credential-shaped keys, and the payment event log
never carries a signature.

### The sandbox is not a mock

A sandbox payment is worth testing only if it exercises the real path. So the
sandbox produces **MTN notifications, Airtel notifications, bank
notifications and card notifications**, each in the shape that provider
actually sends, each signed the way that provider actually signs. The
gateway cannot tell the difference, and neither can the test.

A sandbox payment never moves money, and it is labelled as one everywhere it
appears: on the provider card, on the transaction, and in the records the
dashboard reads.

---

## Refunds and reversals

Where a provider can return money itself, the refund is asked for. Where it
cannot — MTN and Airtel have no refund call in their collection API — the
refund is **recorded as one an administrator has to complete**, because the
customer is owed the money either way. The dashboard lists those under
"Refunds to complete".

A refund of a viewing pass takes back the credits the money bought back: two
fifths of the price paid for two fifths of the credits, and the pass is still
good for the rest. A **reversal** — the provider undoing the payment — takes
the whole pass, because the payment never happened.

---

## Receipts

A receipt is issued only for a payment the provider confirmed. Its number is
_derived from the payment reference_, so asking for the receipt of the same
payment twice produces the same number. A customer who downloads a receipt
twice, or an administrator who prints it twice, cannot create two receipts
that disagree with each other.

---

## Reconciliation

Reconciliation answers one question: **does the money the provider says it
took match the money the platform says it received?**

The platform's books are the `paymentTransactions`; the providers' books are
the `paymentSettlements`. The comparison is pure arithmetic over those two
lists, so the dashboard, a scheduled job and a test all reach the same
conclusion.

There are four kinds of disagreement:

| Kind                    | What it means                                                                                                                                                              |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `missing-settlement`    | The platform recorded a settled payment the provider never reported. This is the dangerous one — it is what a payment that says it succeeded but never arrived looks like. |
| `amount-mismatch`       | The two disagree about how much was taken.                                                                                                                                 |
| `duplicate-settlement`  | The provider reported the same payment twice.                                                                                                                              |
| `unexpected-settlement` | The provider took money for a payment the platform does not consider settled.                                                                                              |

An administrator can record a settlement by hand — that is how a bank
transfer is confirmed and how a statement line the platform has not seen
before enters the reconciliation — and can sign a payment off once they have
seen it in the provider's books.

---

## Configuration

| Variable                                                                                                   | What it does                                                                       |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `PAYMENT_GATEWAY_MODE`                                                                                     | `auto` (default), `live`, `sandbox` or `disabled`. See below.                      |
| `PAYMENT_SANDBOX_SECRET`                                                                                   | The secret the sandbox signs its callbacks with.                                   |
| `MTN_MOMO_API_KEY`, `MTN_MOMO_API_SECRET`, `MTN_MOMO_SUBSCRIPTION_ID`, `MTN_MOMO_CALLBACK_SECRET`          | MTN's collection API credentials and the secret its notifications are signed with. |
| `MTN_MOMO_BASE_URL`, `MTN_MOMO_TARGET_ENVIRONMENT`                                                         | Where MTN's API is.                                                                |
| `AIRTEL_MONEY_CLIENT_ID`, `AIRTEL_MONEY_CLIENT_SECRET`                                                     | Airtel's OAuth credentials.                                                        |
| `AIRTEL_MONEY_CALLBACK_SECRET`                                                                             | Overrides the secret Airtel authenticates its callbacks with.                      |
| `AIRTEL_MONEY_BASE_URL`, `AIRTEL_MONEY_ENVIRONMENT`                                                        | Where Airtel's API is.                                                             |
| `BANK_PAYMENT_CALLBACK_SECRET`                                                                             | The secret a bank integration signs its notifications with.                        |
| `BANK_PAYMENT_BANK_NAME`, `BANK_PAYMENT_ACCOUNT_NAME`, `BANK_PAYMENT_ACCOUNT_NUMBER`, `BANK_PAYMENT_SWIFT` | The account payers are told to transfer to.                                        |
| `CARD_GATEWAY_SECRET_KEY`, `CARD_GATEWAY_CALLBACK_SECRET`, `CARD_GATEWAY_BASE_URL`                         | The card gateway.                                                                  |
| `PAYMENT_CARD_RETURN_URL`                                                                                  | Where the card gateway sends the payer back to.                                    |

### The four modes

| `PAYMENT_GATEWAY_MODE` | A provider with credentials | A provider without them |
| ---------------------- | --------------------------- | ----------------------- |
| `auto` (default)       | live                        | **disabled**            |
| `live`                 | live                        | **disabled**            |
| `sandbox`              | sandbox                     | sandbox                 |
| `disabled`             | disabled                    | disabled                |

A missing credential **disables** the provider rather than downgrading it to a
simulation. A customer must never be told a payment succeeded when it did
not, so "no credentials" is not allowed to quietly mean "pretend", and the
sandbox is reached only by asking for it by name.

The sandbox needs a secret of its own. `PAYMENT_SANDBOX_SECRET` has no
default, because a constant in the source is a published secret and a
published secret lets anybody sign a callback that says a payment succeeded.
A sandbox without a secret is refused.

---

## Testing

`convex/test/payments.test.ts` drives the gateway through every state it can
be in, with the sandbox speaking each provider's own dialect:

- the server prices the payment, never the client;
- a request made twice is one payment, with or without an idempotency key;
- a customer can buy the same thing again once the first purchase has
  settled, and a client-supplied key still finds its own payment;
- a payment that has not settled grants nothing;
- a verified callback settles the payment and grants the credits exactly once;
- a callback without a valid signature changes nothing;
- a callback for the wrong amount grants nothing;
- a callback delivered twice changes nothing;
- a failed payment grants nothing, and cannot be settled afterwards;
- the browser cannot talk the server into a success;
- each provider's own notification format settles a payment;
- a refund returns the money and the credits the money bought;
- a receipt exists only for a settled payment, and its number is stable;
- the books reconcile, and every kind of disagreement is visible;
- and no provider credential is ever exposed.

---

## Which providers are running

See [the provider status](./payments-provider-status.md) for exactly which
providers are operational and which are still in sandbox mode.
