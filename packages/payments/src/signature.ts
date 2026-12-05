/**
 * Callback signatures.
 *
 * A provider says "this payment succeeded" by posting a message. The gateway
 * must be certain the message came from the provider and was not edited on the
 * way. Every provider that supports callbacks signs its payload with a shared
 * secret; this module checks that signature.
 *
 * The rules this module follows:
 *
 *  - **The bytes are what is signed.** The signature covers the raw body, not
 *    a re-serialised object, because re-serialising changes the bytes and the
 *    signature stops matching.
 *  - **A missing signature is a failed signature.** There is no "unsigned but
 *    trusted" path.
 *  - **Comparison takes the same time whatever the answer.** A comparison that
 *    returns early on the first wrong character leaks, character by character,
 *    how much of a forged signature was right.
 */
import { resolveCrypto, resolveEncoder } from './crypto.js';

/** How a signature is encoded on the wire. */
export type SignatureEncoding = 'hex' | 'base64';

/** The alphabet base64 uses. */
const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Compute the HMAC-SHA256 of a payload.
 *
 * @param payload the bytes that are being authenticated
 * @param secret the shared secret the provider signed with
 * @param encoding how to render the result
 */
export async function computeHmacSignature(
  payload: string,
  secret: string,
  encoding: SignatureEncoding = 'hex',
): Promise<string> {
  const crypto = resolveCrypto();
  const encoder = resolveEncoder();

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  const bytes = new Uint8Array(signature);

  return encoding === 'base64' ? toBase64(bytes) : toHex(bytes);
}

/**
 * Check a provider's signature.
 *
 * A missing or empty signature is rejected: a provider that cannot sign is
 * not a provider we can listen to.
 */
export async function verifyHmacSignature(input: {
  /** The body exactly as it arrived. */
  payload: string;
  /** The signature the provider sent, if any. */
  signature?: string | null;
  /** The shared secret the provider signs with. */
  secret: string;
  /** How the signature is encoded. */
  encoding?: SignatureEncoding;
}): Promise<boolean> {
  if (!input.signature) return false;

  const expected = await computeHmacSignature(input.payload, input.secret, input.encoding ?? 'hex');
  const provided = stripSignaturePrefix(input.signature.trim());

  if (provided.length === 0) return false;

  return timingSafeEqual(expected.toLowerCase(), provided.toLowerCase());
}

/**
 * Remove the algorithm prefix some providers put in front of the signature.
 *
 * `sha256=abcdef` and `abcdef` mean the same thing.
 */
export function stripSignaturePrefix(signature: string): string {
  const separator = signature.indexOf('=');

  if (separator === -1) return signature;

  const prefix = signature.slice(0, separator).toLowerCase();
  const known = ['sha256', 'sha-256', 'sha512', 'sha-512', 'hmac-sha256'];

  return known.includes(prefix) ? signature.slice(separator + 1) : signature;
}

/**
 * Compare two strings without revealing how much of one matched.
 *
 * The comparison runs over the whole of both strings and the differences are
 * accumulated, so the time taken does not depend on where the first
 * difference is.
 */
export function timingSafeEqual(left: string, right: string): boolean {
  const encoder = resolveEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const length = Math.max(a.length, b.length);

  let difference = a.length ^ b.length;

  for (let index = 0; index < length; index += 1) {
    difference |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }

  return difference === 0;
}

/** Bytes as lower-case hexadecimal. */
export function toHex(bytes: Uint8Array): string {
  let hex = '';

  for (const byte of bytes) {
    hex += `${byte.toString(16).padStart(2, '0')}`;
  }

  return hex;
}

/** Bytes as base64. */
export function toBase64(bytes: Uint8Array): string {
  let output = '';

  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    const triple = (first << 16) | (second << 8) | third;

    output += BASE64_ALPHABET.charAt((triple >> 18) & 0x3f);
    output += BASE64_ALPHABET.charAt((triple >> 12) & 0x3f);
    output += index + 1 < bytes.length ? BASE64_ALPHABET.charAt((triple >> 6) & 0x3f) : '=';
    output += index + 2 < bytes.length ? BASE64_ALPHABET.charAt(triple & 0x3f) : '=';
  }

  return output;
}

/** Base64 back into bytes. */
export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, '');
  const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));

  let byteIndex = 0;
  let buffer = 0;
  let bits = 0;

  for (const character of clean) {
    const value = BASE64_ALPHABET.indexOf(character);
    if (value < 0) continue;

    buffer = (buffer << 6) | value;
    bits += 6;

    if (bits >= 8) {
      bits -= 8;
      bytes[byteIndex] = (buffer >> bits) & 0xff;
      byteIndex += 1;
    }
  }

  return bytes.subarray(0, byteIndex);
}
