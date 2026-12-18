/**
 * The payment gateway.
 *
 * These tests are about the promises the gateway makes:
 *
 *  1. the server prices a payment, never the client;
 *  2. a request made twice is one payment;
 *  3. a payment that has not settled grants nothing;
 *  4. a verified callback settles a payment and grants credits exactly once;
 *  5. a callback without a valid signature changes nothing;
 *  6. a callback for the wrong amount grants nothing;
 *  7. a callback delivered twice changes nothing;
 *  8. a failed payment grants nothing;
 *  9. a refund returns the credits and the money;
 * 10. a receipt exists only for a settled payment;
 * 11. the books reconcile, and every disagreement is visible;
 * 12. and no provider credential is ever exposed.
 */
import assert from 'node:assert/strict';
import { after, beforeEach, describe, test } from 'node:test';

import { computeHmacSignature } from '@webinfo-net/payments';

import {
  getPaymentReceipt,
  getPaymentStatus,
  handleProviderCallback,
  initiatePayment,
  listPaymentHistory,
  listPaymentProviders,
  requestRefund,
  syncPaymentStatus,
} from '../payments.js';
import {
  listUnreconciledPayments,
  markReconciled,
  reconciliationSummary,
  recordSettlement,
  simulateProviderCallback,
} from '../paymentReconciliation.js';
import { buildSandboxCallback } from '../lib/payments/sandbox.js';
import { createSecurityWorld, SUBJECTS } from './fixtures.js';
import { invoke } from './harness.js';
import type { SecurityWorld } from './fixtures.js';

/* -------------------------------------------------------------------------- */
/* The world                                                                     */
/* -------------------------------------------------------------------------- */

let world: SecurityWorld;

/**
 * What the fixture world already contains.
 *
 * The shared world has an entitlement and a ledger entry in it before any
 * test runs, so the counts below are differences, not totals — a test that
 * says "grants one entitlement" means one *more* than the world started with.
 */
const baseline = {
  entitlements: 0,
  ledger: 0,
  transactions: 0,
  settlements: 0,
};

/** The price of the viewing pass in the fixture world. */
const PASS_PRICE = 50_000;

/** The credits the viewing pass in the fixture world grants. */
const PASS_CREDITS = 3;

/**
 * The secret the sandbox signs its callbacks with in these tests.
 *
 * The deployment chooses this; it is not written in the source, because a
 * secret in the source is a published secret and a published secret lets
 * anybody forge a payment that succeeded.
 */
const SANDBOX_SECRET = 'test-only-sandbox-secret';

beforeEach(() => {
  world = createSecurityWorld();

  baseline.entitlements = world.store.all('passEntitlements').length;
  baseline.ledger = world.store.all('viewingCreditLedger').length;
  baseline.transactions = world.store.all('paymentTransactions').length;
  baseline.settlements = world.store.all('paymentSettlements').length;

  // The gateway runs in the sandbox for the whole suite: no provider has
  // credentials here, and a sandbox payment never moves money. The sandbox
  // still needs a secret of its own, because a callback that signs a payment
  // as paid is worth forging.
  process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
  process.env.PAYMENT_SANDBOX_SECRET = SANDBOX_SECRET;
});

after(() => {
  delete process.env.PAYMENT_GATEWAY_MODE;
  delete process.env.PAYMENT_SANDBOX_SECRET;
});

/** Sign in as somebody. */
function as(subject: string): void {
  world.store.signIn(subject);
}

/** Every payment transaction on record. */
function transactions() {
  return world.store.all('paymentTransactions').slice(baseline.transactions) as Array<
    Record<string, unknown>
  >;
}

/** Every entitlement created by this test. */
function entitlements() {
  return world.store.all('passEntitlements').slice(baseline.entitlements) as Array<
    Record<string, unknown>
  >;
}

/** Every credit ledger entry created by this test. */
function ledger() {
  return world.store.all('viewingCreditLedger').slice(baseline.ledger) as Array<
    Record<string, unknown>
  >;
}

/** Every settlement on record. */
function settlements() {
  return world.store.all('paymentSettlements').slice(baseline.settlements) as Array<
    Record<string, unknown>
  >;
}

/**
 * Start a viewing pass payment.
 */
async function buyPass(overrides: Record<string, unknown> = {}) {
  as(SUBJECTS.buyer);

  return invoke(initiatePayment, world.ctx, {
    input: {
      purpose: 'viewing-pass',
      provider: 'mtn-momo',
      method: 'mobile-money',
      amount: PASS_PRICE,
      currency: 'UGX',
      relatedId: world.packageA,
      idempotencyKey: 'gateway-key-0001',
      ...overrides,
    },
  });
}

describe('settlement identity and currency regression', () => {
  for (const invalid of ['currency', 'missing-amount', 'provider'] as const) {
    test(`rejects a signed callback with mismatched ${invalid}`, async () => {
      const payment = await buyPass();
      const provider = invalid === 'provider' ? 'bank' : 'mtn-momo';
      const callback = await buildSandboxCallback({
        provider,
        reference: payment.reference,
        status: 'succeeded',
        amount: PASS_PRICE,
        currency: invalid === 'currency' ? 'USD' : 'UGX',
      });
      if (invalid === 'missing-amount') {
        const body = JSON.parse(callback.rawBody);
        delete body.amount;
        callback.rawBody = JSON.stringify(body);
        callback.headers['x-signature'] = await computeHmacSignature(
          callback.rawBody,
          SANDBOX_SECRET,
        );
      }
      const outcome = await invoke(handleProviderCallback, world.ctx, { provider, ...callback });
      assert.equal(outcome.accepted, false);
      assert.equal(entitlements().length, 0);
      assert.equal(settlements().length, 0);
      assert.notEqual(transactions()[0]!.status, 'succeeded');
    });
  }
});

describe('Flutterwave server verification contract (simulated HTTP)', () => {
  for (const scenario of [
    'success',
    'wrong-reference',
    'wrong-currency',
    'wrong-amount',
    'pending',
  ] as const) {
    test(`uses the provider verification response: ${scenario}`, async (t) => {
      const payment = await buyPass({ provider: 'flutterwave' });
      const keys = ['PAYMENT_GATEWAY_MODE', 'FLUTTERWAVE_SECRET_KEY', 'FLUTTERWAVE_WEBHOOK_SECRET'];
      const saved = keys.map((key) => process.env[key]);
      t.after(() =>
        keys.forEach((key, i) => {
          if (saved[i] === undefined) delete process.env[key];
          else process.env[key] = saved[i];
        }),
      );
      process.env.PAYMENT_GATEWAY_MODE = 'live';
      process.env.FLUTTERWAVE_SECRET_KEY = 'synthetic-api-credential';
      process.env.FLUTTERWAVE_WEBHOOK_SECRET = SANDBOX_SECRET;
      const calls: string[] = [];
      t.mock.method(globalThis, 'fetch', async (url: string) => {
        calls.push(String(url));
        return new Response(
          JSON.stringify({
            status: 'success',
            data: {
              id: 12345,
              tx_ref: scenario === 'wrong-reference' ? 'another-payment' : payment.reference,
              status: scenario === 'pending' ? 'pending' : 'successful',
              amount: scenario === 'wrong-amount' ? 1 : PASS_PRICE,
              currency: scenario === 'wrong-currency' ? 'USD' : 'UGX',
            },
          }),
          { status: 200 },
        );
      });
      const call = () =>
        invoke(handleProviderCallback, world.ctx, {
          provider: 'flutterwave',
          rawBody: JSON.stringify({
            event: 'charge.completed',
            data: {
              id: 12345,
              tx_ref: payment.reference,
              status: 'successful',
              amount: PASS_PRICE,
              currency: 'UGX',
            },
          }),
          headers: { 'verif-hash': SANDBOX_SECRET },
        });
      if (scenario === 'wrong-reference' || scenario === 'pending') {
        await assert.rejects(call, /reference|verified/i);
      } else {
        assert.equal((await call()).accepted, scenario === 'success');
      }
      assert.equal(calls.length, 1, 'verification must actually be requested');
      assert.match(calls[0]!, /transactions\/12345\/verify$/);
      assert.equal(entitlements().length, scenario === 'success' ? 1 : 0);
    });
  }
});

/**
 * The amount a payment was made for.
 *
 * The callback has to settle the amount that was actually asked for, so the
 * helper reads it from the record rather than assuming it.
 */
function amountOf(reference: string): number {
  const record = (world.store.all('paymentTransactions') as Array<Record<string, unknown>>).find(
    (transaction) => transaction.reference === reference,
  );

  return Number(record?.amount ?? PASS_PRICE);
}

/**
 * Deliver a provider callback, exactly as the provider would send it.
 */
async function deliver(
  provider: 'mtn-momo' | 'airtel-money' | 'bank' | 'card' | 'flutterwave',
  reference: string,
  status: 'succeeded' | 'failed' | 'processing' | 'cancelled',
  amount?: number,
) {
  const callback = await buildSandboxCallback({
    provider,
    reference,
    status,
    amount: amount ?? amountOf(reference),
    currency: 'UGX',
  });

  return invoke(handleProviderCallback, world.ctx, {
    provider,
    rawBody: callback.rawBody,
    headers: callback.headers,
  });
}

/* -------------------------------------------------------------------------- */
/* Starting a payment                                                            */
/* -------------------------------------------------------------------------- */

describe('starting a payment', () => {
  test('the server prices the payment, not the client', async () => {
    const payment = await buyPass({ amount: 1 });

    assert.equal(payment.amount, PASS_PRICE);
    assert.equal(payment.currency, 'UGX');
    assert.equal(payment.purpose, 'viewing-pass');
  });

  test('a payment starts with a reference that says what it is for', async () => {
    const payment = await buyPass();

    assert.match(payment.reference, /^WIN-VP-\d{8}-[0-9A-HJKMNP-TV-Z]{8}$/);
  });

  test('a payment that has not settled grants nothing', async () => {
    const payment = await buyPass();

    assert.notEqual(payment.status, 'succeeded');
    assert.equal(entitlements().length, 0);
    assert.equal(ledger().length, 0);
  });

  test('the same request made twice is one payment', async () => {
    const first = await buyPass();
    const second = await buyPass();

    assert.equal(second.id, first.id);
    assert.equal(transactions().length, 1);
  });

  test('a request without an idempotency key is still one payment', async () => {
    const first = await buyPass({ idempotencyKey: undefined });
    const second = await buyPass({ idempotencyKey: undefined });

    assert.equal(second.id, first.id);
    assert.equal(transactions().length, 1);
  });

  test('a customer can buy the same pass again once the first has settled', async () => {
    const first = await buyPass({ idempotencyKey: undefined });
    await deliver('mtn-momo', first.reference, 'succeeded');

    const second = await buyPass({ idempotencyKey: undefined });

    assert.notEqual(second.id, first.id);
    assert.equal(transactions().length, 2);

    // The second purchase has not been paid for yet, so it grants nothing.
    assert.equal(entitlements().length, 1);

    await deliver('mtn-momo', second.reference, 'succeeded');
    assert.equal(entitlements().length, 2);
  });

  test('a customer can buy the same pass again once the first has failed', async () => {
    const first = await buyPass({ idempotencyKey: undefined });
    await deliver('mtn-momo', first.reference, 'failed');

    const second = await buyPass({ idempotencyKey: undefined });

    assert.notEqual(second.id, first.id);
    assert.equal(transactions().length, 2);
  });

  test('a client-supplied idempotency key always finds its own payment', async () => {
    const first = await buyPass({ idempotencyKey: 'the-same-key-0001' });
    await deliver('mtn-momo', first.reference, 'succeeded');

    const second = await buyPass({ idempotencyKey: 'the-same-key-0001' });

    assert.equal(second.id, first.id);
    assert.equal(transactions().length, 1);
  });

  test('a provider that is not available is refused', async () => {
    process.env.PAYMENT_GATEWAY_MODE = 'disabled';

    await assert.rejects(() => buyPass(), /not available/i);
    assert.equal(transactions().length, 0);
  });

  test('a method the provider does not take is refused', async () => {
    await assert.rejects(
      () => buyPass({ provider: 'bank', method: 'mobile-money' }),
      /does not take payments by that method/i,
    );
  });

  test('a viewing pass that is not on sale cannot be paid for', async () => {
    const packageId = world.store.insert('viewingPackages', {
      agencyId: world.agencyA,
      packageType: 'custom',
      scope: 'agency',
      name: 'Withdrawn pass',
      price: 10_000,
      currency: 'UGX',
      credits: 1,
      validityDays: 30,
      isActive: false,
      isPublished: false,
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
    });

    await assert.rejects(() => buyPass({ relatedId: packageId }), /not on sale/i);
  });

  test('a buyer cannot start a payment for a package that does not exist', async () => {
    await assert.rejects(
      () => buyPass({ relatedId: 'viewingPackages|missing' }),
      /does not exist/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Settling                                                                       */
/* -------------------------------------------------------------------------- */

describe('settling a payment', () => {
  test('a verified callback settles the payment and grants the credits', async () => {
    const payment = await buyPass();

    const result = await deliver('mtn-momo', payment.reference, 'succeeded');

    assert.equal(result.accepted, true);
    assert.equal(result.status, 'succeeded');
    assert.equal(result.credits, PASS_CREDITS);

    const granted = entitlements();
    assert.equal(granted.length, 1);
    assert.equal(granted[0]?.creditsTotal, PASS_CREDITS);
    assert.equal(granted[0]?.creditsReserved, 0);
    assert.equal(granted[0]?.creditsConsumed, 0);
  });

  test('a Flutterwave callback settles the payment and grants the credits', async () => {
    const payment = await buyPass({ provider: 'flutterwave', method: 'mobile-money' });

    const result = await deliver('flutterwave', payment.reference, 'succeeded');

    assert.equal(result.accepted, true);
    assert.equal(result.status, 'succeeded');
    assert.equal(result.credits, PASS_CREDITS);

    const granted = entitlements();
    assert.equal(granted.length, 1);
    assert.equal(granted[0]?.creditsTotal, PASS_CREDITS);
  });

  test('the credit ledger records the grant, and only the grant', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    const entries = ledger();
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.reason, 'issue');
    assert.equal(entries[0]?.availableDelta, PASS_CREDITS);
    assert.equal(entries[0]?.paymentId, transactions()[0]?._id);
  });

  test('the settlement is recorded once, in the provider’s books', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    const lines = settlements();
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.amount, PASS_PRICE);
    assert.equal(lines[0]?.reference, payment.reference);
  });

  test('a callback delivered twice changes nothing', async () => {
    const payment = await buyPass();

    const first = await deliver('mtn-momo', payment.reference, 'succeeded');
    const second = await deliver('mtn-momo', payment.reference, 'succeeded');

    assert.equal(first.accepted, true);
    assert.equal(second.duplicate, true);
    assert.equal(second.accepted, false);

    assert.equal(transactions().length, 1);
    assert.equal(entitlements().length, 1);
    assert.equal(ledger().length, 1);
    assert.equal(settlements().length, 1);
  });

  test('a callback without a valid signature changes nothing', async () => {
    const payment = await buyPass();

    const body = JSON.stringify({
      externalId: payment.reference,
      amount: String(PASS_PRICE),
      payerTel: '256700000001',
      currency: 'UGX',
      status: 'SUCCESSFUL',
      reason: null,
      payeeReference: payment.reference,
      paymentId: 'MTC-forged',
    });

    await assert.rejects(
      () =>
        invoke(handleProviderCallback, world.ctx, {
          provider: 'mtn-momo',
          rawBody: body,
          headers: { 'x-signature': 'a'.repeat(64) },
        }),
      /signature did not match/i,
    );

    assert.equal(transactions()[0]?.status, 'processing');
    assert.equal(entitlements().length, 0);
    assert.equal(ledger().length, 0);
  });

  test('a callback with no signature at all changes nothing', async () => {
    const payment = await buyPass();

    await assert.rejects(
      () =>
        invoke(handleProviderCallback, world.ctx, {
          provider: 'mtn-momo',
          rawBody: JSON.stringify({ payeeReference: payment.reference }),
          headers: {},
        }),
      /signature did not match/i,
    );

    assert.equal(entitlements().length, 0);
  });

  test('a callback for the wrong amount grants nothing', async () => {
    const payment = await buyPass();

    const result = await deliver('mtn-momo', payment.reference, 'succeeded', 12_345);

    assert.equal(result.accepted, false);
    assert.equal(result.status, 'failed');
    assert.match(String(result.reason), /settled 12345/);

    assert.equal(entitlements().length, 0);
    assert.equal(ledger().length, 0);

    // The money is still on record, so an administrator can see it and refund it.
    assert.equal(settlements().length, 1);
    assert.equal(settlements()[0]?.amount, 12_345);
  });

  test('a failed payment grants nothing', async () => {
    const payment = await buyPass();

    const result = await deliver('mtn-momo', payment.reference, 'failed');

    assert.equal(result.status, 'failed');
    assert.equal(entitlements().length, 0);
    assert.equal(ledger().length, 0);
  });

  test('a payment cannot be settled after it has failed', async () => {
    const payment = await buyPass();

    await deliver('mtn-momo', payment.reference, 'failed');
    const result = await deliver('mtn-momo', payment.reference, 'succeeded');

    assert.equal(result.accepted, false);
    assert.equal(result.status, 'failed');
    assert.equal(entitlements().length, 0);
  });

  test('a callback for a payment the platform has never seen is ignored', async () => {
    const result = await deliver('mtn-momo', 'WIN-VP-20261204-NOTAREAL1', 'succeeded');

    assert.equal(result.accepted, false);
    assert.equal(result.reason, 'unknown-payment');
    assert.equal(entitlements().length, 0);
  });

  test('a callback from a provider the platform does not know is refused', async () => {
    await assert.rejects(
      () => deliver('paypal' as never, 'WIN-VP-20261204-NOTAREAL1', 'succeeded'),
      /not a payment provider this platform supports/i,
    );
  });

  test('the browser cannot talk the server into a success', async () => {
    const payment = await buyPass();

    // The only thing a client can do is ask the server to ask the provider.
    as(SUBJECTS.buyer);
    const status = await invoke(syncPaymentStatus, world.ctx, { reference: payment.reference });

    assert.equal(status.status, 'processing');
    assert.equal(transactions()[0]?.status, 'processing');
    assert.equal(entitlements().length, 0);
  });
});

/* -------------------------------------------------------------------------- */
/* The providers                                                                  */
/* -------------------------------------------------------------------------- */

describe('the providers', () => {
  test('every provider is reported, and says whether it is live', async () => {
    const { providers } = await invoke(listPaymentProviders, world.ctx, {});

    assert.equal(providers.length, 5);

    const keys = providers.map((provider) => provider.key).sort();
    assert.deepEqual(keys, ['airtel-money', 'bank', 'card', 'flutterwave', 'mtn-momo']);

    for (const provider of providers) {
      assert.equal(provider.mode, 'sandbox');
      assert.equal(provider.available, true);
      assert.ok(provider.note);
    }
  });

  test('a provider list never carries a credential', async () => {
    const { providers } = await invoke(listPaymentProviders, world.ctx, {});
    const serialised = JSON.stringify(providers);

    // The secret that signs sandbox callbacks must never appear.
    assert.ok(!serialised.includes('webinfo-net-sandbox-secret'));

    // No field is a credential.
    for (const provider of providers) {
      for (const key of Object.keys(provider)) {
        assert.ok(
          !/secret|password|api_?key|token|credential/i.test(key),
          `the provider list carried a field called "${key}"`,
        );
      }
    }

    // The note names the environment variable that is missing, so an
    // operator knows what to configure. A variable's *name* is configuration
    // guidance; its value would be the credential, and that is never shown.
    const mtn = providers.find((provider) => provider.key === 'mtn-momo');
    assert.ok(mtn?.note?.includes('MTN_MOMO_API_KEY'));
    assert.ok(!mtn?.note?.includes('webinfo-net-sandbox-secret'));
  });

  test('Airtel Money settles a payment through its own notification format', async () => {
    as(SUBJECTS.buyer);

    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'airtel-money',
        method: 'mobile-money',
        amount: PASS_PRICE,
        currency: 'UGX',
        relatedId: world.packageA,
        idempotencyKey: 'airtel-key-0001',
      },
    });

    const result = await deliver('airtel-money', payment.reference, 'succeeded');

    assert.equal(result.status, 'succeeded');
    assert.equal(entitlements().length, 1);
  });

  test('an Airtel notification without its authorisation is refused', async () => {
    as(SUBJECTS.buyer);

    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'airtel-money',
        method: 'mobile-money',
        amount: PASS_PRICE,
        currency: 'UGX',
        relatedId: world.packageA,
        idempotencyKey: 'airtel-key-0002',
      },
    });

    const body = JSON.stringify({
      status: 'SUCCESS',
      transactionId: 'ATL-forged',
      reference: payment.reference,
      amount: PASS_PRICE,
      currency: 'UGX',
    });

    await assert.rejects(
      () =>
        invoke(handleProviderCallback, world.ctx, {
          provider: 'airtel-money',
          rawBody: body,
          headers: { authorization: 'not-the-secret' },
        }),
      /not authorised/i,
    );

    assert.equal(entitlements().length, 0);
  });

  test('a bank transfer tells the payer where to send the money', async () => {
    as(SUBJECTS.buyer);

    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'bank',
        method: 'bank-transfer',
        amount: PASS_PRICE,
        currency: 'UGX',
        relatedId: world.packageA,
        idempotencyKey: 'bank-key-0001',
      },
    });

    const instruction = payment.instruction as { kind: string; instructions: string[] };
    assert.equal(instruction.kind, 'transfer');
    assert.ok(instruction.instructions.some((line) => line.includes(payment.reference)));

    const result = await deliver('bank', payment.reference, 'succeeded');
    assert.equal(result.status, 'succeeded');
    assert.equal(entitlements().length, 1);
  });

  test('a card payment sends the payer to the gateway', async () => {
    as(SUBJECTS.buyer);

    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'viewing-pass',
        provider: 'card',
        method: 'card',
        amount: PASS_PRICE,
        currency: 'UGX',
        relatedId: world.packageA,
        idempotencyKey: 'card-key-0001',
      },
    });

    const instruction = payment.instruction as { kind: string; url: string };
    assert.equal(instruction.kind, 'redirect');
    assert.ok(instruction.url.includes(payment.reference));

    const result = await deliver('card', payment.reference, 'succeeded');
    assert.equal(result.status, 'succeeded');
  });
});

/* -------------------------------------------------------------------------- */
/* The other payment purposes                                                    */
/* -------------------------------------------------------------------------- */

describe('the other payment purposes', () => {
  test('a rent payment settles the bill it was for', async () => {
    as(SUBJECTS.tenantUser);

    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'rent',
        provider: 'mtn-momo',
        method: 'mobile-money',
        amount: 1,
        currency: 'UGX',
        relatedId: world.invoiceA,
        idempotencyKey: 'rent-key-0001',
      },
    });

    // The bill decides the amount, not the client.
    assert.equal(payment.amount, 1_500_000);

    await deliver('mtn-momo', payment.reference, 'succeeded');

    const invoice = world.store.get(world.invoiceA) as Record<string, unknown>;
    assert.equal(invoice.amountPaid, 1_500_000);
    assert.equal(invoice.balance, 0);
    assert.equal(invoice.status, 'paid');
  });

  test('an agency subscription payment activates the subscription', async () => {
    as(SUBJECTS.agencyAOwner);

    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'agency-subscription',
        provider: 'card',
        method: 'card',
        amount: 1,
        currency: 'UGX',
        relatedId: world.subscriptionA,
        idempotencyKey: 'subscription-key-0001',
      },
    });

    assert.equal(payment.amount, 450_000);

    await deliver('card', payment.reference, 'succeeded');

    const subscription = world.store.get(world.subscriptionA) as Record<string, unknown>;
    assert.equal(subscription.status, 'active');
  });

  test('an authorised transaction is taken at the amount the agency says', async () => {
    as(SUBJECTS.agencyAOwner);

    const payment = await invoke(initiatePayment, world.ctx, {
      input: {
        purpose: 'authorized-transaction',
        provider: 'mtn-momo',
        method: 'mobile-money',
        amount: 275_000,
        currency: 'UGX',
        agencyId: world.agencyA,
        idempotencyKey: 'authorised-key-0001',
      },
    });

    assert.equal(payment.amount, 275_000);

    const result = await deliver('mtn-momo', payment.reference, 'succeeded');
    assert.equal(result.status, 'succeeded');
  });

  test('somebody from another agency cannot start an authorised transaction', async () => {
    as(SUBJECTS.agencyBOwner);

    await assert.rejects(
      () =>
        invoke(initiatePayment, world.ctx, {
          input: {
            purpose: 'authorized-transaction',
            provider: 'mtn-momo',
            method: 'mobile-money',
            amount: 275_000,
            currency: 'UGX',
            agencyId: world.agencyA,
            idempotencyKey: 'authorised-key-0002',
          },
        }),
      /authorised to access this agency|permission/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Reading                                                                       */
/* -------------------------------------------------------------------------- */

describe('reading a payment', () => {
  test('the payer can see their own payment', async () => {
    const payment = await buyPass();

    as(SUBJECTS.buyer);
    const status = await invoke(getPaymentStatus, world.ctx, { reference: payment.reference });

    assert.equal(status.reference, payment.reference);
    assert.equal(status.status, 'processing');
  });

  test('somebody else cannot see it', async () => {
    const payment = await buyPass();

    as(SUBJECTS.agencyBOwner);
    await assert.rejects(
      () => invoke(getPaymentStatus, world.ctx, { reference: payment.reference }),
      /permission/i,
    );
  });

  test('the history shows the payments of the signed-in account', async () => {
    await buyPass();

    as(SUBJECTS.buyer);
    const history = await invoke(listPaymentHistory, world.ctx, {});

    assert.equal(history.length, 1);
    assert.equal(history[0]?.purpose, 'viewing-pass');
  });

  test('a receipt exists only for a settled payment', async () => {
    const payment = await buyPass();

    as(SUBJECTS.buyer);
    await assert.rejects(
      () => invoke(getPaymentReceipt, world.ctx, { reference: payment.reference }),
      /only issued for a payment that has been confirmed/i,
    );

    await deliver('mtn-momo', payment.reference, 'succeeded');

    const receipt = await invoke(getPaymentReceipt, world.ctx, { reference: payment.reference });
    assert.match(receipt.receiptNumber, /^RCP-\d{8}-[0-9A-Z]{6}$/);
    assert.equal(receipt.amount, PASS_PRICE);
  });

  test('the same receipt number is produced every time', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    as(SUBJECTS.buyer);
    const first = await invoke(getPaymentReceipt, world.ctx, { reference: payment.reference });
    const second = await invoke(getPaymentReceipt, world.ctx, { reference: payment.reference });

    assert.equal(first.receiptNumber, second.receiptNumber);
  });
});

/* -------------------------------------------------------------------------- */
/* Refunds                                                                       */
/* -------------------------------------------------------------------------- */

describe('refunding a payment', () => {
  test('a refund returns the credits and the money', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    as(SUBJECTS.agencyAOwner);
    const refund = await invoke(requestRefund, world.ctx, {
      input: { reference: payment.reference, reason: 'The customer changed their mind.' },
    });

    assert.equal(refund.amount, PASS_PRICE);
    assert.equal(refund.status, 'pending');
    assert.equal(refund.manual, true);

    const transaction = transactions()[0];
    assert.equal(transaction?.status, 'refunded');
    assert.equal(transaction?.refundedAmount, PASS_PRICE);

    const granted = entitlements();
    assert.equal(granted.length, 1);
    assert.equal(granted[0]?.creditsTotal, 0);
    assert.equal(granted[0]?.status, 'revoked');
  });

  test('a partial refund takes back only the credits the money bought back', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    as(SUBJECTS.agencyAOwner);
    const refund = await invoke(requestRefund, world.ctx, {
      input: { reference: payment.reference, amount: 20_000 },
    });

    assert.equal(refund.amount, 20_000);
    assert.equal(transactions()[0]?.status, 'partially-refunded');

    // Two fifths of the price came back, so one of the three credits goes
    // with it and the pass is still good for the other two.
    const granted = entitlements();
    assert.equal(granted[0]?.creditsTotal, 2);
    assert.equal(granted[0]?.status, 'active');
  });

  test('a payment that never settled cannot be refunded', async () => {
    const payment = await buyPass();

    as(SUBJECTS.agencyAOwner);
    await assert.rejects(
      () => invoke(requestRefund, world.ctx, { input: { reference: payment.reference } }),
      /only a settled payment/i,
    );
  });

  test('somebody from another agency cannot refund it', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    as(SUBJECTS.agencyBOwner);
    await assert.rejects(
      () => invoke(requestRefund, world.ctx, { input: { reference: payment.reference } }),
      /permission/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Reconciling                                                                   */
/* -------------------------------------------------------------------------- */

describe('reconciling the books', () => {
  test('a settled payment that matches the provider is not a discrepancy', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    as(SUBJECTS.superAdmin);
    const summary = await invoke(reconciliationSummary, world.ctx, {});

    assert.equal(summary.totals.settledCount, 1);
    assert.equal(summary.discrepancies.length, 0);
    assert.equal(summary.totals.settledAmount, PASS_PRICE);
  });

  test('a settled payment the provider never reported is a discrepancy', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    // The provider's line goes missing — exactly what a provider that took
    // the money but never told us would look like.
    const line = settlements()[0];
    assert.ok(line?._id);
    world.store.remove(line!._id as string);

    as(SUBJECTS.superAdmin);
    const summary = await invoke(reconciliationSummary, world.ctx, {});

    assert.equal(summary.discrepancies.length, 1);
    assert.equal(summary.discrepancies[0]?.kind, 'missing-settlement');
    assert.equal(summary.discrepancies[0]?.reference, payment.reference);
  });

  test('money the provider took that the platform cannot place is a discrepancy', async () => {
    as(SUBJECTS.superAdmin);
    await invoke(recordSettlement, world.ctx, {
      input: { reference: 'WIN-RENT-20261204-UNKNOWN1', amount: 40_000 },
    });

    const summary = await invoke(reconciliationSummary, world.ctx, {});

    assert.equal(summary.discrepancies.length, 1);
    assert.equal(summary.discrepancies[0]?.kind, 'unexpected-settlement');
  });

  test('the same settlement cannot be recorded twice', async () => {
    as(SUBJECTS.superAdmin);

    const input = { reference: 'WIN-RENT-20261204-UNKNOWN1', amount: 40_000 };
    await invoke(recordSettlement, world.ctx, { input });

    await assert.rejects(
      () => invoke(recordSettlement, world.ctx, { input }),
      /already been recorded/i,
    );
  });

  test('an unsettled payment is on the list to be signed off', async () => {
    const payment = await buyPass();
    await deliver('mtn-momo', payment.reference, 'succeeded');

    as(SUBJECTS.superAdmin);
    const outstanding = await invoke(listUnreconciledPayments, world.ctx, {});

    assert.equal(outstanding.length, 1);
    assert.equal(outstanding[0]?.reference, payment.reference);

    await invoke(markReconciled, world.ctx, { reference: payment.reference });

    const after = await invoke(listUnreconciledPayments, world.ctx, {});
    assert.equal(after.length, 0);
    assert.equal(transactions()[0]?.reconciled, true);
  });

  test('an ordinary agent cannot open the dashboard', async () => {
    as(SUBJECTS.agencyAAgent);
    await assert.rejects(() => invoke(reconciliationSummary, world.ctx, {}), /permission/i);
  });

  test('a sandbox callback can be simulated for testing', async () => {
    const payment = await buyPass();

    as(SUBJECTS.superAdmin);
    const result = await invoke(simulateProviderCallback, world.ctx, {
      reference: payment.reference,
      status: 'succeeded',
    });

    assert.equal(result.status, 'succeeded');
    assert.equal(entitlements().length, 1);
  });
});

/* -------------------------------------------------------------------------- */
/* The signature                                                                  */
/* -------------------------------------------------------------------------- */

describe('the callback signature', () => {
  test('a body signed with the right secret is accepted', async () => {
    const payment = await buyPass({ provider: 'bank', method: 'bank-transfer' });

    const body = JSON.stringify({
      eventId: 'BNK-0001',
      reference: payment.reference,
      amount: PASS_PRICE,
      currency: 'UGX',
      status: 'settled',
      settledAt: 1700000000000,
    });

    const signature = await computeHmacSignature(body, SANDBOX_SECRET);

    const result = await invoke(handleProviderCallback, world.ctx, {
      provider: 'bank',
      rawBody: body,
      headers: { 'x-signature': signature },
    });

    assert.equal(result.status, 'succeeded');
  });

  test('a body whose signature was computed over different bytes is refused', async () => {
    const payment = await buyPass();

    const body = JSON.stringify({
      eventId: 'BNK-0002',
      reference: payment.reference,
      amount: PASS_PRICE,
      currency: 'UGX',
      status: 'settled',
      settledAt: 1700000000000,
    });

    const signature = await computeHmacSignature(`${body} `, SANDBOX_SECRET);

    await assert.rejects(
      () =>
        invoke(handleProviderCallback, world.ctx, {
          provider: 'bank',
          rawBody: body,
          headers: { 'x-signature': signature },
        }),
      /signature did not match/i,
    );
  });
});
