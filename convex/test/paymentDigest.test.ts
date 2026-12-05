/**
 * The digests the gateway recognises things by.
 *
 * Two things depend on these being right, and both fail quietly when they are
 * wrong:
 *
 *  1. **The duplicate detector.** A redelivered callback must be recognised
 *     as the same callback, and a callback about a *different* payment must
 *     not be.
 *  2. **The derived idempotency key.** Two customers buying the same thing
 *     must not be given the same key, or the second one is refused as a
 *     duplicate of the first.
 *
 * Both come down to the same property: every character of the input has to
 * affect the digest. A digest that only looked at the first few characters
 * would treat every callback — they all start `{"ex` — as the same one, and
 * every viewing-pass payment as the same payment.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { contentDigest, deriveIdempotencyKey, hashToHex } from '@webinfo-net/payments';

describe('the content digest', () => {
  test('the same input gives the same digest', () => {
    const body = '{"externalId":"WIN-VP-20261205-ABC","status":"SUCCESSFUL"}';

    assert.equal(contentDigest(body), contentDigest(body));
  });

  test('inputs that differ only at the end give different digests', () => {
    const first = '{"externalId":"WIN-VP-20261205-ABC","status":"SUCCESSFUL"}';
    const second = '{"externalId":"WIN-VP-20261205-XYZ","status":"SUCCESSFUL"}';

    assert.notEqual(contentDigest(first), contentDigest(second));
  });

  test('inputs that differ only at the beginning give different digests', () => {
    const first = '{"a":"one"}';
    const second = '{"b":"one"}';

    assert.notEqual(contentDigest(first), contentDigest(second));
  });

  test('two callbacks about different payments give different digests', () => {
    const first = JSON.stringify({
      externalId: 'WIN-VP-20261205-ABCDEF12',
      amount: '50000',
      status: 'SUCCESSFUL',
      payeeReference: 'WIN-VP-20261205-ABCDEF12',
    });

    const second = JSON.stringify({
      externalId: 'WIN-VP-20261205-ZYXWVU98',
      amount: '50000',
      status: 'SUCCESSFUL',
      payeeReference: 'WIN-VP-20261205-ZYXWVU98',
    });

    assert.notEqual(contentDigest(first), contentDigest(second));
  });

  test('the digest is a fixed width', () => {
    assert.equal(contentDigest('short').length, 32);
    assert.equal(hashToHex('short', 8).length, 8);
  });
});

describe('the derived idempotency key', () => {
  const base = {
    purpose: 'viewing-pass' as const,
    payerId: 'users|000001',
    amount: 50_000,
    currency: 'UGX',
    relatedId: 'viewingPackages|000002',
  };

  test('the same request gives the same key', () => {
    assert.equal(deriveIdempotencyKey(base), deriveIdempotencyKey(base));
  });

  test('two different payers do not share a key', () => {
    const mine = deriveIdempotencyKey(base);
    const theirs = deriveIdempotencyKey({ ...base, payerId: 'users|000999' });

    assert.notEqual(mine, theirs);
  });

  test('two different amounts do not share a key', () => {
    const mine = deriveIdempotencyKey(base);
    const theirs = deriveIdempotencyKey({ ...base, amount: 60_000 });

    assert.notEqual(mine, theirs);
  });

  test('two different things being paid for do not share a key', () => {
    const mine = deriveIdempotencyKey(base);
    const theirs = deriveIdempotencyKey({ ...base, relatedId: 'viewingPackages|000042' });

    assert.notEqual(mine, theirs);
  });

  test('a client-supplied key is used as it stands', () => {
    const key = deriveIdempotencyKey({ ...base, provided: 'the-clients-own-key' });

    assert.equal(key, 'the-clients-own-key');
  });

  test('an unusable client key is refused', () => {
    assert.throws(() => deriveIdempotencyKey({ ...base, provided: 'no' }));
  });
});
