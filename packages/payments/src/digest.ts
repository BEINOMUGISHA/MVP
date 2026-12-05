/**
 * Short, stable digests.
 *
 * The gateway needs to recognise the same input twice — a redelivered
 * callback, a repeated request — and to tell different inputs apart. That is
 * all a digest has to do, so these are FNV-1a rather than a cryptographic
 * hash.
 *
 * The important property is that **every character of the input affects every
 * character of the digest**. A digest built by hashing the first few
 * characters and stopping would treat `{"ex…` and `{"ey…` as the same thing,
 * which is exactly the kind of mistake that lets one payment be mistaken for
 * another. So the whole string is hashed, four times over with different
 * seeds, and the four results are concatenated.
 */

/** The seeds and primes the four rounds use. */
const SEEDS = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35] as const;
const PRIMES = [0x01000193, 0x01000193, 0x85ebca6b, 0xc2b2ae35] as const;

/**
 * A hexadecimal digest of a string.
 *
 * @param value the string to digest
 * @param length how many hexadecimal characters to return, at most 32
 */
export function hashToHex(value: string, length = 32): string {
  let hex = '';

  for (let round = 0; round < SEEDS.length; round += 1) {
    let hash = SEEDS[round] ?? 0x811c9dc5;
    const prime = PRIMES[round] ?? 0x01000193;

    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, prime) >>> 0;
    }

    // Avalanche, so the last characters of the input matter as much as the
    // first ones.
    hash ^= hash >>> 15;
    hash = Math.imul(hash, 0x2545f491) >>> 0;
    hash ^= hash >>> 13;

    hex += (hash >>> 0).toString(16).padStart(8, '0');
  }

  return hex.slice(0, Math.min(length, hex.length));
}

/**
 * The digest of a callback body.
 *
 * This is what tells a redelivered callback from a new one: a provider that
 * delivers the same notification twice delivers the same bytes, so the digest
 * is the same, and a notification that says something new differs in at least
 * one byte.
 */
export function contentDigest(value: string): string {
  return hashToHex(value);
}
