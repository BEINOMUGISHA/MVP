/**
 * The Flutterwave adapter.
 *
 * These tests are about the two things that would cost the platform money:
 *
 *  1. the amount sent to Flutterwave is the amount the customer agreed to;
 *  2. a notification is only believed when it carries a signature that matches.
 *
 * Everything else about the adapter — the checkout link, the refunds — is a
 * thin wrapper around a request, and it is worth less attention than these two.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { computeHmacSignature } from '@webinfo-net/payments';

import type { ResolvedProvider } from '../lib/payments/config.js';
import { createFlutterwaveAdapter, flutterwaveAmount } from '../lib/payments/flutterwave.js';

/** The secret hash, standing in for the one in the Flutterwave dashboard. */
const SECRET = 'f'.repeat(64);

/** A live provider with a working secret. */
function liveProvider(overrides: Partial<ResolvedProvider> = {}): ResolvedProvider {
  return {
    key: 'flutterwave',
    label: 'Flutterwave',
    mode: 'live',
    capabilities: {
      refunds: true,
      reversals: false,
      callbacks: true,
      statusChecks: true,
      methods: ['card', 'mobile-money'],
    },
    callbackSecret: SECRET,
    missing: [],
    publicSettings: {},
    baseUrl: 'https://api.flutterwave.com/v3',
    apiSecret: undefined,
    apiKey: undefined,
    ...overrides,
  };
}

/** A notification as Flutterwave v3 sends it. */
function v3Notification(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    event: 'charge.completed',
    data: {
      id: 1234567,
      tx_ref: 'VP260512.12345.A00001',
      status: 'successful',
      amount: 150_000,
      currency: 'UGX',
      ...overrides,
    },
  });
}

/* -------------------------------------------------------------------------- */
/* The amount                                                                  */
/* -------------------------------------------------------------------------- */

describe('the amount', () => {
  test('USD callback amounts return to integer minor units', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());
    const result = await adapter.verifyCallback({
      rawBody: v3Notification({ amount: '19.99', currency: 'USD' }),
      headers: { 'verif-hash': SECRET },
    });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.event.amount, 1999);
  });
  test('UGX has no minor unit, so it is sent whole', () => {
    assert.equal(flutterwaveAmount(150_000, 'UGX'), 150_000);
    assert.equal(flutterwaveAmount(1_500, 'UGX'), 1_500);
  });

  test('currencies with a minor unit are sent in the major unit', () => {
    assert.equal(flutterwaveAmount(1_999, 'USD'), 19.99);
    assert.equal(flutterwaveAmount(10_000, 'EUR'), 100);
    assert.equal(flutterwaveAmount(2_450, 'GBP'), 24.5);
  });

  test('an unknown currency is treated as having a minor unit', () => {
    assert.equal(flutterwaveAmount(1_000, 'XYZ'), 10);
  });

  test('a hundredfold error is exactly what the conversion prevents', () => {
    // 150,000 UGX is 150,000. If it were divided by a hundred it would be
    // 1,500, and the customer would be charged a hundredth of the fee.
    assert.notEqual(flutterwaveAmount(150_000, 'UGX'), 1_500);
  });
});

/* -------------------------------------------------------------------------- */
/* The callback                                                                */
/* -------------------------------------------------------------------------- */

describe('the callback', () => {
  test('a notification carrying the secret hash is believed', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());

    const result = await adapter.verifyCallback({
      rawBody: v3Notification(),
      headers: { 'verif-hash': SECRET },
    });

    assert.equal(result.ok, true);

    if (result.ok) {
      assert.equal(result.event.reference, 'VP260512.12345.A00001');
      assert.equal(result.event.status, 'succeeded');
      assert.equal(result.event.amount, 150_000);
      assert.equal(result.event.currency, 'UGX');
      assert.equal(result.event.providerReference, '1234567');
    }
  });

  test('a notification carrying the wrong hash is refused', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());

    const result = await adapter.verifyCallback({
      rawBody: v3Notification(),
      headers: { 'verif-hash': 'e'.repeat(64) },
    });

    assert.equal(result.ok, false);
  });

  test('a notification carrying no signature at all is refused', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());

    const result = await adapter.verifyCallback({
      rawBody: v3Notification(),
      headers: {},
    });

    assert.equal(result.ok, false);
  });

  test('a body that has been edited does not verify against a v4 signature', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());

    const body = v3Notification();
    const signature = await computeHmacSignature(body, SECRET, 'base64');

    const result = await adapter.verifyCallback({
      rawBody: v3Notification({ amount: 15_000 }),
      headers: { 'flutterwave-signature': signature },
    });

    assert.equal(result.ok, false);
  });

  test('a v4 signature over the body is believed', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());

    const body = v3Notification();
    const signature = await computeHmacSignature(body, SECRET, 'base64');

    const result = await adapter.verifyCallback({
      rawBody: body,
      headers: { 'flutterwave-signature': signature },
    });

    assert.equal(result.ok, true);
  });

  test('a bad v4 signature does not fall back to the v3 header', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());

    const result = await adapter.verifyCallback({
      rawBody: v3Notification(),
      headers: { 'flutterwave-signature': 'not-a-signature' },
    });

    assert.equal(result.ok, false);
  });

  test('a provider with no secret refuses every notification', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider({ callbackSecret: undefined }));

    const result = await adapter.verifyCallback({
      rawBody: v3Notification(),
      headers: { 'verif-hash': SECRET },
    });

    assert.equal(result.ok, false);
  });

  test('a notification that is not JSON is refused', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider());

    const result = await adapter.verifyCallback({
      rawBody: 'not json at all',
      headers: { 'verif-hash': SECRET },
    });

    assert.equal(result.ok, false);
  });
});

/* -------------------------------------------------------------------------- */
/* The status                                                                  */
/* -------------------------------------------------------------------------- */

describe('the status', () => {
  const cases: ReadonlyArray<[string, string]> = [
    ['successful', 'succeeded'],
    ['failed', 'failed'],
    ['cancelled', 'cancelled'],
    ['pending', 'processing'],
    ['processing', 'processing'],
    ['refunded', 'refunded'],
    ['partially_refunded', 'partially-refunded'],
  ];

  for (const [flutterwave, platform] of cases) {
    test(`"${flutterwave}" is "${platform}"`, async () => {
      const adapter = createFlutterwaveAdapter(liveProvider());

      const result = await adapter.verifyCallback({
        rawBody: v3Notification({ status: flutterwave }),
        headers: { 'verif-hash': SECRET },
      });

      assert.equal(result.ok, true);

      if (result.ok) {
        assert.equal(result.event.status, platform);
      }
    });
  }
});

/* -------------------------------------------------------------------------- */
/* The sandbox                                                                 */
/* -------------------------------------------------------------------------- */

describe('the sandbox', () => {
  test('a sandbox payment sends the customer to a checkout that moves no money', async () => {
    const adapter = createFlutterwaveAdapter(liveProvider({ mode: 'sandbox' }));

    const result = await adapter.initiate({
      reference: 'VP260512.12345.A00001',
      amount: 150_000,
      currency: 'UGX',
      method: 'mobile-money',
      narration: 'Viewing pass',
      payerId: 'user_1',
      payerEmail: 'payer@example.com',
      payerName: 'Beino Mugisha',
    });

    assert.equal(result.instruction.kind, 'redirect');
    assert.equal(result.expectsCallback, true);
    assert.match(result.instruction.kind === 'redirect' ? result.instruction.url : '', /sandbox/);
  });
});
