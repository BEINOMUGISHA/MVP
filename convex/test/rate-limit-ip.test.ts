/**
 * The sign-in limiter.
 *
 * Two counters are kept: one per account and one per address. The tests here
 * prove that both of them bite — that an attacker who rotates through
 * accounts from one address is stopped, that one address's failures do not
 * lock another address out, and that one account has exactly one bucket
 * however its identifier was typed.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { signIn, signInWithIdentifier, signUp } from '../auth.js';
import { createTestContext, createTestStore, invoke } from './harness.js';
import type { ConvexTestStore, TestContext } from './harness.js';

/**
 * How many failures the limiter allows against one account.
 *
 * The limits are written out here rather than imported, so that the test
 * states the behaviour and not the implementation. They mirror the limits in
 * `convex/lib/rateLimit.ts`.
 */
const MAX_FAILURES_PER_ACCOUNT = 5;

/**
 * How many failures the limiter allows from one address.
 *
 * Ten times the account limit, because an address is shared far more often
 * than an account is.
 */
const MAX_FAILURES_PER_ADDRESS = 50;

/** The password the account under test registers with. */
const PASSWORD = 'Sunrise-Kilimanjaro-77';

/** A password that is wrong. */
const WRONG = 'Wrong-Password-99';

/** The address the attempts come from. */
const ADDRESS = '203.0.113.9';

/** A second address, to prove the two counters are kept apart. */
const OTHER_ADDRESS = '198.51.100.7';

/** A valid registration. */
function registration(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    fullName: 'Rita Kato',
    email: 'rita.kato@example.test',
    phone: '0772123456',
    password: PASSWORD,
    role: 'buyer',
    acceptedTerms: true,
    ...overrides,
  };
}

let store: ConvexTestStore;
let ctx: TestContext;

beforeEach(() => {
  store = createTestStore();
  ctx = createTestContext(store);
});

/* -------------------------------------------------------------------------- */
/* The address counter                                                         */
/* -------------------------------------------------------------------------- */

describe('the address counter', () => {
  test('rotating through identifiers from one address is stopped', async () => {
    // Every attempt names a different account, so no account's own count ever
    // reaches the account limit.
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ADDRESS; attempt += 1) {
      const outcome = await invoke(signIn, ctx, {
        input: {
          email: `sprayed-${attempt}@example.test`,
          password: WRONG,
          ipAddress: ADDRESS,
        },
      });

      assert.equal(outcome.ok, false);
      assert.equal(outcome.error?.code, 'unauthenticated');
    }

    // The next attempt from the same address is refused, even though it names
    // an account nobody has tried before.
    const blocked = await invoke(signIn, ctx, {
      input: { email: 'sprayed-last@example.test', password: WRONG, ipAddress: ADDRESS },
    });

    assert.equal(blocked.ok, false);
    assert.equal(blocked.error?.code, 'rate-limited');
  });

  test('failures from another address do not lock this address out', async () => {
    for (let attempt = 0; attempt < MAX_FAILURES_PER_ADDRESS; attempt += 1) {
      await invoke(signIn, ctx, {
        input: {
          email: `elsewhere-${attempt}@example.test`,
          password: WRONG,
          ipAddress: OTHER_ADDRESS,
        },
      });
    }

    // The other address is locked out...
    const blocked = await invoke(signIn, ctx, {
      input: {
        email: 'elsewhere-last@example.test',
        password: WRONG,
        ipAddress: OTHER_ADDRESS,
      },
    });

    assert.equal(blocked.error?.code, 'rate-limited');

    // ...but this address is untouched.
    const allowed = await invoke(signIn, ctx, {
      input: { email: 'mine@example.test', password: WRONG, ipAddress: ADDRESS },
    });

    assert.equal(allowed.ok, false);
    assert.equal(allowed.error?.code, 'unauthenticated');
  });

  test('the lockout cannot be escaped by signing in to another account', async () => {
    await invoke(signUp, ctx, { input: registration() });

    for (let attempt = 0; attempt < MAX_FAILURES_PER_ADDRESS; attempt += 1) {
      await invoke(signIn, ctx, {
        input: {
          email: `sprayed-${attempt}@example.test`,
          password: WRONG,
          ipAddress: ADDRESS,
        },
      });
    }

    // The right password does not get the caller in either: the address is
    // locked out, not only the accounts that were guessed at.
    const blocked = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: PASSWORD, ipAddress: ADDRESS },
    });

    assert.equal(blocked.ok, false);
    assert.equal(blocked.error?.code, 'rate-limited');
  });

  test('a successful sign-in leaves the other failures from that address alone', async () => {
    await invoke(signUp, ctx, { input: registration() });

    // A failure against an account that will never be signed in to.
    await invoke(signIn, ctx, {
      input: { email: 'sprayed@example.test', password: WRONG, ipAddress: ADDRESS },
    });

    // A successful sign-in to another account.
    const signedIn = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: PASSWORD, ipAddress: ADDRESS },
    });

    assert.ok(signedIn.token);

    // The account's own failures are cleared by its own success...
    const own = store
      .all('loginAttempts')
      .filter((attempt) => attempt.identifier === 'rita.kato@example.test' && !attempt.success);
    assert.equal(own.length, 0);

    // ...but the failure made against the other account is still on file, so
    // it still counts against the address.
    const sprayed = store
      .all('loginAttempts')
      .filter((attempt) => attempt.identifier === 'sprayed@example.test');
    assert.equal(sprayed.length, 1);
  });
});

/* -------------------------------------------------------------------------- */
/* The account counter                                                         */
/* -------------------------------------------------------------------------- */

describe('the account counter', () => {
  test('one account is locked after too many failures', async () => {
    await invoke(signUp, ctx, { input: registration() });

    for (let attempt = 0; attempt < MAX_FAILURES_PER_ACCOUNT; attempt += 1) {
      const outcome = await invoke(signIn, ctx, {
        input: { email: 'rita.kato@example.test', password: WRONG, ipAddress: ADDRESS },
      });

      assert.equal(outcome.ok, false);
      assert.equal(outcome.error?.code, 'unauthenticated');
    }

    // The account is locked, so the right password does not get in either.
    const blocked = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: PASSWORD, ipAddress: ADDRESS },
    });

    assert.equal(blocked.ok, false);
    assert.equal(blocked.error?.code, 'rate-limited');

    // Every failure is on the ledger, and all of them are against one bucket.
    const failures = store
      .all('loginAttempts')
      .filter((attempt) => attempt.identifier === 'rita.kato@example.test' && !attempt.success);

    assert.equal(failures.length, MAX_FAILURES_PER_ACCOUNT);
  });

  test('the case of an email address does not give an account a second bucket', async () => {
    await invoke(signUp, ctx, { input: registration() });

    // Three failures typed one way...
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const outcome = await invoke(signIn, ctx, {
        input: { email: 'RITA.KATO@example.test', password: WRONG, ipAddress: ADDRESS },
      });

      assert.equal(outcome.error?.code, 'unauthenticated');
    }

    // ...and two typed another way share the same counter.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const outcome = await invoke(signIn, ctx, {
        input: { email: 'rita.kato@example.test', password: WRONG, ipAddress: ADDRESS },
      });

      assert.equal(outcome.error?.code, 'unauthenticated');
    }

    // Five failures against one account, however it was typed.
    const blocked = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: PASSWORD, ipAddress: ADDRESS },
    });

    assert.equal(blocked.ok, false);
    assert.equal(blocked.error?.code, 'rate-limited');
  });

  test('a phone number is keyed the same however it is written', async () => {
    await invoke(signUp, ctx, { input: registration() });

    for (const identifier of [
      '0772 123 456',
      '0772123456',
      '+256772123456',
      '256772123456',
      '772123456',
    ]) {
      const outcome = await invoke(signInWithIdentifier, ctx, {
        input: { identifier, password: WRONG, ipAddress: ADDRESS },
      });

      assert.equal(outcome.ok, false);
      assert.equal(outcome.error?.code, 'unauthenticated');
    }

    // Five failures against one account, five ways of writing its number.
    const blocked = await invoke(signInWithIdentifier, ctx, {
      input: { identifier: '0772123456', password: WRONG, ipAddress: ADDRESS },
    });

    assert.equal(blocked.ok, false);
    assert.equal(blocked.error?.code, 'rate-limited');
  });
});
