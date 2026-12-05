/**
 * Idempotency.
 *
 * Three different things can be delivered twice, and each needs its own key:
 *
 *  1. **The request to pay.** A customer taps "pay" twice, or a client
 *     retries a request that timed out. The idempotency key decides whether
 *     that is one payment or two.
 *  2. **The provider's callback.** Providers retry callbacks until they get a
 *     200, and they do not always stop at the first success. The provider's
 *     event id decides whether the second delivery is new information.
 *  3. **The provider's settlement.** A statement can list the same payment
 *     twice. The settlement key decides whether the second line is a new
 *     payment or the same one.
 *
 * The keys are deliberately different things. Using one key for all three
 * would mean a retry of the request to pay looked like a duplicate callback,
 * and a payment that legitimately settled twice would look like a duplicate
 * request.
 */
import type { PaymentPurpose } from './types.js';
import { hashToHex } from './digest.js';

/** The shape an idempotency key must have. */
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

/**
 * Whether a string may be used as an idempotency key.
 *
 * The key is echoed into logs and stored next to the payment, so it is
 * restricted to characters that cannot break a log line or a header.
 */
export function isValidIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string' && IDEMPOTENCY_KEY_PATTERN.test(value);
}

/**
 * Derive a stable idempotency key for a payment request.
 *
 * When the client supplies its own key that key is used. When it does not,
 * one is derived from what the payment *is* — who is paying, how much, for
 * what — so that a client which retries the same logical request without a
 * key still cannot raise two payments.
 *
 * The derived key deliberately does not include a timestamp: two attempts a
 * second apart are the same attempt.
 */
export function deriveIdempotencyKey(input: {
  /** The key the client supplied, if any. */
  provided?: string | null;
  /** What the payment is for. */
  purpose: PaymentPurpose;
  /** Who is paying. */
  payerId: string;
  /** The amount. */
  amount: number;
  /** The currency. */
  currency: string;
  /** The thing being paid for. */
  relatedId?: string | null;
}): string {
  if (input.provided) {
    if (!isValidIdempotencyKey(input.provided)) {
      throw new Error(
        'That idempotency key is not usable. Use between 8 and 128 letters, ' +
          'digits, dots, colons, dashes or underscores.',
      );
    }

    return input.provided;
  }

  const material = [
    input.purpose,
    input.payerId,
    input.amount,
    input.currency,
    input.relatedId ?? '',
  ].join('|');

  return `auto-${hashToHex(material, 32)}`;
}

/**
 * The key that identifies a settlement, for refusing a duplicate statement
 * line.
 */
export function settlementKey(provider: string, reference: string): string {
  return `${provider}:${reference}`;
}

/**
 * The key that identifies a provider event, for refusing a duplicate callback.
 */
export function providerEventKey(provider: string, eventId: string): string {
  return `${provider}:${eventId}`;
}
