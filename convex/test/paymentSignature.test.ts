/**
 * The callback signature.
 *
 * A provider says "this payment succeeded" by posting a message. Nothing in
 * that message proves the provider sent it — anybody can post the same
 * bytes. The signature is what makes the message trustworthy, and it is the
 * only thing standing between a stranger and the platform marking a payment
 * as paid.
 *
 * So the checks here are the ones that matter when money is involved:
 *
 *  1. **A signature that was not signed is not trusted.** There is no "no
 *     signature, but the body looks right" path.
 *  2. **The bytes that were signed are the bytes that arrived.** Re-serialising
 *     the body before checking it changes the bytes and the signature stops
 *     matching — so the raw body is what gets checked.
 *  3. **A signature over different bytes does not pass.** Not one character
 *     may be changed without the check failing.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  computeHmacSignature,
  stripSignaturePrefix,
  verifyHmacSignature,
} from '@webinfo-net/payments';

const SECRET = 'whsec_test_shared_secret';
const BODY = '{"externalId":"WIN-VP-20261205-ABC","status":"SUCCESSFUL"}';

describe('the callback signature', () => {
  test('a signature the provider made is accepted', async () => {
    const signature = await computeHmacSignature(BODY, SECRET);

    assert.equal(await verifyHmacSignature({ payload: BODY, signature, secret: SECRET }), true);
  });

  test('a signature made with another secret is refused', async () => {
    const signature = await computeHmacSignature(BODY, 'a_different_secret');

    assert.equal(await verifyHmacSignature({ payload: BODY, signature, secret: SECRET }), false);
  });

  test('a signature over a different body is refused', async () => {
    const signature = await computeHmacSignature(
      '{"externalId":"WIN-VP-20261205-XYZ","status":"SUCCESSFUL"}',
      SECRET,
    );

    assert.equal(await verifyHmacSignature({ payload: BODY, signature, secret: SECRET }), false);
  });

  test('a body edited after it was signed is refused', async () => {
    const signature = await computeHmacSignature(BODY, SECRET);
    const edited = BODY.replace('SUCCESSFUL', 'FAILED');

    assert.equal(await verifyHmacSignature({ payload: edited, signature, secret: SECRET }), false);
  });

  test('a missing signature is refused', async () => {
    assert.equal(await verifyHmacSignature({ payload: BODY, secret: SECRET }), false);
    assert.equal(
      await verifyHmacSignature({ payload: BODY, signature: null, secret: SECRET }),
      false,
    );
    assert.equal(
      await verifyHmacSignature({ payload: BODY, signature: '', secret: SECRET }),
      false,
    );
  });

  test('a signature with whitespace around it is still accepted', async () => {
    const signature = await computeHmacSignature(BODY, SECRET);

    assert.equal(
      await verifyHmacSignature({ payload: BODY, signature: `  ${signature}\n`, secret: SECRET }),
      true,
    );
  });

  test('the algorithm prefix some providers send is understood', async () => {
    const signature = await computeHmacSignature(BODY, SECRET);

    assert.equal(
      await verifyHmacSignature({
        payload: BODY,
        signature: `sha256=${signature}`,
        secret: SECRET,
      }),
      true,
    );
  });

  test('a base64 signature is accepted when the provider sends base64', async () => {
    const signature = await computeHmacSignature(BODY, SECRET, 'base64');

    assert.equal(
      await verifyHmacSignature({ payload: BODY, signature, secret: SECRET, encoding: 'base64' }),
      true,
    );
  });

  test('a base64 signature is refused when it is read as hex', async () => {
    const signature = await computeHmacSignature(BODY, SECRET, 'base64');

    assert.equal(await verifyHmacSignature({ payload: BODY, signature, secret: SECRET }), false);
  });
});

describe('the signature prefix', () => {
  test('a known algorithm prefix is removed', () => {
    assert.equal(stripSignaturePrefix('sha256=abcdef'), 'abcdef');
    assert.equal(stripSignaturePrefix('sha-256=abcdef'), 'abcdef');
    assert.equal(stripSignaturePrefix('hmac-sha256=abcdef'), 'abcdef');
  });

  test('an unknown prefix is left alone', () => {
    // Stripping an unknown prefix would check the signature against the wrong
    // bytes, and the signature would then fail for the wrong reason.
    assert.equal(stripSignaturePrefix('v1=abcdef'), 'v1=abcdef');
    assert.equal(stripSignaturePrefix('abcdef'), 'abcdef');
  });
});
