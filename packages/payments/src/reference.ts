/**
 * Transaction references.
 *
 * A reference is the identity of a payment, and it does three jobs at once:
 *
 *  1. **It is the idempotency key.** Initiating a payment twice with the same
 *     reference is one payment, not two. The reference is therefore the one
 *     thing the payer, the provider and the gateway must all agree on.
 *  2. **It is findable.** An administrator reading a bank statement, or a
 *     customer reading a receipt, needs to match a line to a record without a
 *     database lookup, so the reference carries the purpose and the date.
 *  3. **It is safe to read aloud.** The alphabet leaves out the characters
 *     people confuse when they transcribe a code.
 */
import type { PaymentPurpose } from './types.js';

/**
 * The alphabet a reference is built from.
 *
 * No `I`, `L`, `O` or `U` — the four characters people most often confuse when
 * a code is read from a screen and typed into a phone.
 */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** The short code that says what the payment is for. */
const PURPOSE_CODES: Record<PaymentPurpose, string> = {
  'viewing-pass': 'VP',
  'viewing-fee': 'VF',
  rent: 'RENT',
  'agency-subscription': 'SUB',
  'property-management-fee': 'PMF',
  'authorized-transaction': 'AUT',
};

/** The shape a reference must have. */
export const PAYMENT_REFERENCE_PATTERN = /^WIN-[A-Z]{2,4}-\d{8}-[0-9A-HJKMNP-TV-Z]{8}$/;

/**
 * Whether a string is a reference this platform generated.
 *
 * This is a shape check, not an authenticity check: it catches a typo and a
 * missing field, and it does not pretend that a well-shaped string names a
 * payment that exists.
 */
export function isValidPaymentReference(value: unknown): value is string {
  return typeof value === 'string' && PAYMENT_REFERENCE_PATTERN.test(value);
}

/**
 * Build a new reference.
 *
 * The randomness is injectable so a test can produce the same reference twice
 * and prove that the second attempt is recognised as the first.
 */
export function generatePaymentReference(input: {
  purpose: PaymentPurpose;
  /** The moment the reference was minted. Defaults to now. */
  at?: number;
  /** A source of randomness in `[0, 1)`. Defaults to `Math.random`. */
  random?: () => number;
}): string {
  const at = input.at ?? Date.now();
  const random = input.random ?? Math.random;
  const code = PURPOSE_CODES[input.purpose];
  const day = formatDay(at);

  return `WIN-${code}-${day}-${randomSuffix(random, 8)}`;
}

/**
 * The purpose a reference was minted for, when it can be read off.
 */
export function purposeOfReference(reference: string): PaymentPurpose | undefined {
  const match = /^WIN-([A-Z]{2,4})-\d{8}-[0-9A-HJKMNP-TV-Z]{8}$/.exec(reference);
  const code = match?.[1];
  if (!code) return undefined;

  for (const purpose of Object.keys(PURPOSE_CODES) as PaymentPurpose[]) {
    if (PURPOSE_CODES[purpose] === code) return purpose;
  }

  return undefined;
}

/**
 * The date a reference was minted, as `YYYYMMDD`, or `undefined`.
 */
export function dayOfReference(reference: string): string | undefined {
  const match = /^WIN-[A-Z]{2,4}-(\d{8})-[0-9A-HJKMNP-TV-Z]{8}$/.exec(reference);
  return match?.[1];
}

/** The day of the month, in UTC, as `YYYYMMDD`. */
function formatDay(at: number): string {
  const date = new Date(at);
  const year = date.getUTCFullYear();
  const month = `${date.getUTCMonth() + 1}`.padStart(2, '0');
  const day = `${date.getUTCDate()}`.padStart(2, '0');

  return `${year}${month}${day}`;
}

/** A run of characters from the reference alphabet. */
function randomSuffix(random: () => number, length: number): string {
  let suffix = '';

  for (let index = 0; index < length; index += 1) {
    const value = Math.floor(random() * ALPHABET.length) % ALPHABET.length;
    suffix += ALPHABET.charAt(value);
  }

  return suffix;
}
