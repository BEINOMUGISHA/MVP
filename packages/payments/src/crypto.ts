/**
 * The runtime primitives this package needs.
 *
 * The payment rules are written once and run in three places: the Convex
 * backend, the Node test runner and the browser. All three have Web Crypto
 * and `TextEncoder`, but none of them declares them under the ES2022 library
 * this workspace compiles against, so the surface is described here and
 * resolved at run time.
 *
 * Nothing in this module is a secret and nothing here reaches the network.
 */

/** An HMAC key, as Web Crypto hands it back. */
export interface HmacKey {
  readonly type: string;
}

/** The part of Web Crypto's subtle API this package uses. */
export interface SubtleCryptoLike {
  importKey(
    format: 'raw',
    keyData: Uint8Array,
    algorithm: { name: 'HMAC'; hash: 'SHA-256' },
    extractable: boolean,
    keyUsages: string[],
  ): Promise<HmacKey>;
  sign(algorithm: 'HMAC', key: HmacKey, data: Uint8Array): Promise<ArrayBuffer>;
}

/** The part of Web Crypto this package uses. */
export interface CryptoLike {
  readonly subtle: SubtleCryptoLike;
  getRandomValues<T extends Uint8Array>(array: T): T;
}

/** The part of `TextEncoder` this package uses. */
export interface EncoderLike {
  encode(input: string): Uint8Array;
}

/**
 * The Web Crypto implementation of this runtime.
 *
 * @throws when the runtime has none, which would mean signatures could not be
 * checked at all — a condition the gateway must never paper over.
 */
export function resolveCrypto(): CryptoLike {
  const candidate = (globalThis as { crypto?: CryptoLike }).crypto;

  if (!candidate?.subtle) {
    throw new Error('This runtime has no Web Crypto, so signatures cannot be verified.');
  }

  return candidate;
}

/**
 * The text encoder of this runtime.
 *
 * `TextEncoder` is a class, so it has to be instantiated before its `encode`
 * method can be called — the method lives on the prototype, not on the
 * constructor.
 */
export function resolveEncoder(): EncoderLike {
  const Encoder = (globalThis as unknown as { TextEncoder?: new () => EncoderLike }).TextEncoder;

  if (!Encoder) {
    throw new Error('This runtime has no TextEncoder, so payloads cannot be signed.');
  }

  return new Encoder();
}

/**
 * A cryptographically strong random number in `[0, 1)`.
 *
 * Used for the random tail of a payment reference. The reference is not a
 * secret, but it is an identity, and an identity that can be guessed is an
 * identity that can be collided.
 */
export function secureRandom(): number {
  const crypto = resolveCrypto();
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  const value =
    ((bytes[0] ?? 0) << 24) | ((bytes[1] ?? 0) << 16) | ((bytes[2] ?? 0) << 8) | (bytes[3] ?? 0);

  // 2^32 fits in a double exactly, so the division is exact.
  return value / 0x1_0000_0000;
}
