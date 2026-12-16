/**
 * The gateway's mode, and the secret behind it.
 *
 * The gateway is the one place in the platform where a wrong answer moves
 * money, so the rules it follows are written down and tested here rather than
 * left to be inferred from the code:
 *
 *  1. **A provider the deployment has not configured is refused.** It is not
 *     quietly answered from a simulation, because a customer who is told a
 *     payment succeeded must be telling the truth.
 *  2. **The sandbox is asked for by name.** `PAYMENT_GATEWAY_MODE=sandbox` is
 *     a deliberate choice, and it is the only way to reach the simulation.
 *  3. **The sandbox has no default secret.** A secret in the source is a
 *     published secret, and a published secret lets anybody sign a callback
 *     that says a payment succeeded.
 *  4. **A sandbox without its own secret is refused**, because a sandbox
 *     whose callbacks cannot be told apart from forgeries is worse than no
 *     sandbox at all.
 */
import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';

import { computeHmacSignature } from '@webinfo-net/payments';

import {
  PROVIDER_DEFINITIONS,
  gatewayMode,
  resolveProvider,
  sandboxSecret,
} from '../lib/payments/config.js';
import { createBankAdapter } from '../lib/payments/bank.js';

/**
 * The secret that used to be written in the source.
 *
 * It is kept here so the test can prove that a callback signed with it is
 * refused. A callback that was accepted because the secret was published is
 * exactly the failure this file exists to prevent.
 */
const PUBLISHED_SECRET = 'webinfo-net-sandbox-secret';

/** The bank provider. */
const BANK = PROVIDER_DEFINITIONS.find((definition) => definition.key === 'bank');

/** The variables these tests move, so each test can put them back. */
const TOUCHED = [
  'PAYMENT_GATEWAY_MODE',
  'PAYMENT_SANDBOX_SECRET',
  'BANK_PAYMENT_CALLBACK_SECRET',
  'BANK_PAYMENT_BANK_NAME',
  'BANK_PAYMENT_ACCOUNT_NAME',
  'BANK_PAYMENT_ACCOUNT_NUMBER',
];

afterEach(() => {
  for (const name of TOUCHED) {
    delete process.env[name];
  }
});

describe('the gateway mode', () => {
  test('an unconfigured provider is refused rather than simulated', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'auto';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.mode, 'disabled');
    assert.ok(
      resolved.missing.includes('BANK_PAYMENT_CALLBACK_SECRET'),
      'the note names the variable that would enable it',
    );
  });

  test('a provider with its credentials is live', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'auto';
    process.env.BANK_PAYMENT_CALLBACK_SECRET = 'a-secret-the-deployment-chose';
    process.env.BANK_PAYMENT_BANK_NAME = 'Example Bank';
    process.env.BANK_PAYMENT_ACCOUNT_NAME = 'WEB INFO-NET';
    process.env.BANK_PAYMENT_ACCOUNT_NUMBER = '123456789';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.mode, 'live');
    assert.equal(resolved.missing.length, 0);
  });

  test('a sandbox bank account is not offered in live mode', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'live';
    process.env.BANK_PAYMENT_CALLBACK_SECRET = 'a-secret-the-deployment-chose';
    process.env.BANK_PAYMENT_BANK_NAME = 'Sandbox Bank';
    process.env.BANK_PAYMENT_ACCOUNT_NAME = 'Sandbox account';
    process.env.BANK_PAYMENT_ACCOUNT_NUMBER = '0000000000';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.mode, 'disabled');
    assert.ok(resolved.missing.includes('live provider environment'));
  });

  test('a provider without credentials is refused in live mode', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'live';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.mode, 'disabled');
  });

  test('the sandbox is reached by asking for it', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    process.env.PAYMENT_SANDBOX_SECRET = 'a-secret-the-deployment-chose';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.mode, 'sandbox');
  });

  test('the whole gateway can be switched off', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'disabled';
    process.env.BANK_PAYMENT_CALLBACK_SECRET = 'a-secret-the-deployment-chose';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.mode, 'disabled');
  });

  test('an unrecognised mode is treated as auto', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'something-else';

    assert.equal(gatewayMode(), 'auto');
  });
});

describe('the sandbox secret', () => {
  test('there is no default', () => {
    assert.equal(sandboxSecret(), undefined);
  });

  test('a sandbox without a secret of its own is refused', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.mode, 'disabled');
    assert.ok(
      resolved.missing.includes('PAYMENT_SANDBOX_SECRET'),
      'the note names the variable that would enable it',
    );
    assert.equal(resolved.callbackSecret, undefined);
  });

  test('the secret the deployment chose is the one that is used', () => {
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    process.env.PAYMENT_SANDBOX_SECRET = 'a-secret-the-deployment-chose';

    const resolved = resolveProvider(BANK!);

    assert.equal(resolved.callbackSecret, 'a-secret-the-deployment-chose');
  });
});

describe('a forged callback', () => {
  test('a callback signed with the old published secret is refused', async () => {
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    process.env.PAYMENT_SANDBOX_SECRET = 'a-secret-the-deployment-chose';

    const body = JSON.stringify({
      eventId: 'BNK-0001',
      reference: 'WIN-VP-20261205-ABC',
      amount: 50_000,
      currency: 'UGX',
      status: 'settled',
      settledAt: 1_700_000_000_000,
    });

    const signature = await computeHmacSignature(body, PUBLISHED_SECRET);

    const adapter = createBankAdapter(resolveProvider(BANK!));
    const result = await adapter.verifyCallback({
      rawBody: body,
      headers: { 'x-signature': signature },
    });

    assert.equal(result.ok, false);
  });

  test('a callback signed with the deployment secret is accepted', async () => {
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    process.env.PAYMENT_SANDBOX_SECRET = 'a-secret-the-deployment-chose';

    const body = JSON.stringify({
      eventId: 'BNK-0002',
      reference: 'WIN-VP-20261205-ABC',
      amount: 50_000,
      currency: 'UGX',
      status: 'settled',
      settledAt: 1_700_000_000_000,
    });

    const signature = await computeHmacSignature(body, 'a-secret-the-deployment-chose');

    const adapter = createBankAdapter(resolveProvider(BANK!));
    const result = await adapter.verifyCallback({
      rawBody: body,
      headers: { 'x-signature': signature },
    });

    assert.equal(result.ok, true);
  });

  test('a signature with the algorithm prefix is still understood', async () => {
    process.env.PAYMENT_GATEWAY_MODE = 'sandbox';
    process.env.PAYMENT_SANDBOX_SECRET = 'a-secret-the-deployment-chose';

    const body = JSON.stringify({
      eventId: 'BNK-0003',
      reference: 'WIN-VP-20261205-ABC',
      amount: 50_000,
      currency: 'UGX',
      status: 'settled',
      settledAt: 1_700_000_000_000,
    });

    const signature = await computeHmacSignature(body, 'a-secret-the-deployment-chose');

    const adapter = createBankAdapter(resolveProvider(BANK!));
    const result = await adapter.verifyCallback({
      rawBody: body,
      headers: { 'x-signature': `sha256=${signature}` },
    });

    assert.equal(result.ok, true);
  });
});
