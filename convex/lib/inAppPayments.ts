/**
 * The check that every "money arrived" claim has to pass.
 *
 * WEB INFO-NET takes one kind of payment: a digital one, started and finished
 * inside the app, on a rail the app can see. That rule is worth nothing if the
 * platform still accepts a payment that somebody says happened, so this module
 * is where the rule is actually enforced.
 *
 * The shape of the problem is simple. Plenty of things in the platform record
 * that money moved — a rent bill marked paid, a deal's instalment closed out, an
 * agency's subscription renewed. Those records are all *derived* facts, and a
 * derived fact is only as good as the thing it was derived from. So each of
 * them now has to name the payment it came from, and the payment it names has
 * to be one the gateway itself took and that the provider itself confirmed.
 *
 * What this module checks, and why each check exists:
 *
 *  1. **The payment exists.** A reference the platform has never issued is not
 *     evidence of anything.
 *  2. **The payment settled.** A payment that is still pending, or that was
 *     declined, has not moved money — and a declined payment that is recorded
 *     as received is the worst kind of wrong.
 *  3. **The payment was for this.** The money paid for a viewing fee has not
 *     paid a rent bill, however much it would be convenient if it had.
 *  4. **The payment belongs to this agency.** One agency cannot settle another
 *     agency's books with its own money.
 *  5. **The payment is for this amount.** A payment of 50,000 is not a payment
 *     of 500,000, and the difference is exactly the kind of number that gets
 *     argued about later.
 *  6. **The payment was made the way it is recorded.** A payment made by
 *     mobile money cannot be recorded as a card payment.
 *
 * When any of these fails the caller is refused, with a message that says what
 * to do instead. The refusal is the point: it is better for the platform to
 * say "that payment is not one we took" than to accept a record nobody can
 * prove.
 */
import { ConvexError, v } from 'convex/values';

import type { Doc, Id, QueryCtx } from './types.js';

/**
 * The purposes a payment may be accepted for.
 *
 * These are the purposes the gateway knows about that represent money the
 * platform has taken on somebody's behalf.
 */
export type InAppPaymentPurpose =
  'rent' | 'property-management-fee' | 'agency-subscription' | 'authorized-transaction';

/**
 * The methods the app takes.
 *
 * Written out here as a validator so that every mutation which records a
 * payment accepts exactly these three and nothing else. The list itself lives
 * in the shared package — this is the same list, spelled the way Convex wants
 * it.
 */
export const inAppPaymentMethodValidator = v.union(
  v.literal('mobile-money'),
  v.literal('bank-transfer'),
  v.literal('card'),
);

/** What the caller says about a payment it wants to record. */
export interface InAppPaymentClaim {
  /** The gateway's reference for the payment. */
  reference: string;
  /** The amount the caller says was received. */
  amount: number;
  /** The agency the money is for, when the payment is agency money. */
  agencyId?: Id<'agencies'>;
  /** The purposes the payment may be accepted for. */
  purposes: readonly InAppPaymentPurpose[];
  /** The method the caller recorded, when they recorded one. */
  method?: string;
}

/**
 * Confirm that a payment was taken in the app, and return it.
 *
 * The caller gets the transaction back so that it can record the provider's own
 * reference rather than repeating the gateway's — the two are different
 * numbers, and the provider's is the one the customer will quote.
 *
 * @throws when the payment is missing, unsettled, for something else, for
 * somebody else, for a different amount or by a different method.
 */
export async function requireSettledInAppPayment(
  ctx: QueryCtx,
  claim: InAppPaymentClaim,
): Promise<Doc<'paymentTransactions'>> {
  const transaction = await ctx.db
    .query('paymentTransactions')
    .withIndex('by_reference', (q) => q.eq('reference', claim.reference))
    .unique();

  if (!transaction) {
    throw new ConvexError({
      code: 'not-found',
      message:
        'That payment reference is not one this app took. Every payment on this platform is made inside the app.',
    });
  }

  if (transaction.status !== 'succeeded') {
    throw new ConvexError({
      code: 'conflict',
      message:
        transaction.status === 'failed'
          ? 'That payment did not go through, so it cannot be recorded as received.'
          : 'That payment has not been confirmed yet, so it cannot be recorded as received.',
    });
  }

  if (!claim.purposes.includes(transaction.purpose as InAppPaymentPurpose)) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'That payment was not for this, so it cannot be recorded here.',
    });
  }

  if (claim.agencyId && transaction.agencyId !== claim.agencyId) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'That payment belongs to another agency.',
    });
  }

  if (transaction.amount !== claim.amount) {
    throw new ConvexError({
      code: 'conflict',
      message: `That payment was for ${transaction.amount}, not ${claim.amount}.`,
    });
  }

  if (claim.method && claim.method !== transaction.method) {
    throw new ConvexError({
      code: 'conflict',
      message: 'That payment was made by another method.',
    });
  }

  return transaction;
}
