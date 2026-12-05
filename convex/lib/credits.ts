/**
 * The write side of the viewing credit engine.
 *
 * The arithmetic lives in `@webinfo-net/business-logic`; this module is the
 * part that talks to the database. It exists as its own module so that every
 * movement of a credit goes through exactly one door, and therefore leaves
 * exactly one immutable ledger entry behind.
 *
 * ## Why a movement is atomic
 *
 * A credit movement is two writes: the entitlement's counters change, and a
 * ledger entry records the movement. They must agree, always. If they were
 * separate writes, a failure between them would leave a balance that no
 * longer matches its ledger, and there would be no way to tell which one was
 * right.
 *
 * Convex mutations are serialisable transactions: the whole handler runs as
 * one atomic step, and if two handlers touch the same documents one of them is
 * re-run against the newer state. So writing both halves inside a single
 * mutation is enough to guarantee they agree — there is no window between
 * them in which a reader can see one without the other.
 *
 * The engine never writes a balance directly. It computes the next balance
 * with the pure rules, checks the invariant, writes the ledger entry and
 * patches the counters — in that order, in one transaction.
 */
import { ConvexError } from 'convex/values';

import {
  applyTransition,
  availableCredits,
  balanceOf,
  isConsistent,
  transitionFor,
  type CreditBuckets,
} from '@webinfo-net/business-logic';
import type { PassEntitlementStatus, ViewingCreditReason } from '@webinfo-net/shared';

import { now } from './session.js';
import type { Doc, Id, MutationCtx } from './types.js';

/** The entitlement document the engine operates on. */
export type EntitlementDoc = Doc<'passEntitlements'>;

/** The three counters of an entitlement. */
export function bucketsOf(entitlement: EntitlementDoc): CreditBuckets {
  return {
    total: entitlement.creditsTotal,
    reserved: entitlement.creditsReserved,
    consumed: entitlement.creditsConsumed,
  };
}

/**
 * The status an entitlement takes after a movement.
 *
 * `revoked` and `expired` are terminal: a pass that has been refunded or has
 * run out of time never becomes active again, whatever happens to its
 * counters afterwards. A pass whose credits are all spoken for by a pending
 * booking is still active — the customer has a viewing to attend.
 */
export function deriveStatus(
  next: CreditBuckets,
  current: PassEntitlementStatus,
): PassEntitlementStatus {
  if (current === 'revoked' || current === 'expired') return current;

  const available = availableCredits(next);
  if (available > 0) return 'active';
  if (next.reserved > 0) return 'active';

  return 'exhausted';
}

/** A movement to apply to an entitlement. */
export interface CreditMovement {
  /** The entitlement the credit belongs to. */
  entitlement: EntitlementDoc;
  /** Why the credit is moving. */
  reason: ViewingCreditReason;
  /** How many credits are moving. */
  amount: number;
  /** The account that caused the movement. */
  performedByUserId: Id<'users'>;
  /** The booking the movement belongs to, when there is one. */
  bookingId?: Id<'viewingBookings'>;
  /**
   * The payment the movement belongs to, when there was one.
   *
   * Either a legacy pass payment or a gateway transaction — both are payments
   * the platform recorded, and both are equally good reasons for a credit to
   * have moved.
   */
  paymentId?: Id<'passPayments'> | Id<'paymentTransactions'>;
  /** A human-readable reference, usually a payment or request identifier. */
  reference?: string;
  /** Overrides the status the entitlement takes afterwards. */
  status?: PassEntitlementStatus;
}

/**
 * Apply a movement to an entitlement and record it on the ledger.
 *
 * The returned entitlement carries the new counters. The caller must use it
 * for any further decision, because the database now holds the new state.
 */
export async function applyCreditMovement(
  ctx: MutationCtx,
  movement: CreditMovement,
): Promise<EntitlementDoc> {
  if (!Number.isInteger(movement.amount) || movement.amount <= 0) {
    throw new ConvexError({
      code: 'invalid-argument',
      message: 'A credit movement must be a positive whole number of credits.',
    });
  }

  const current = bucketsOf(movement.entitlement);
  const transition = transitionFor(movement.reason, movement.amount);

  let next: CreditBuckets;
  try {
    next = applyTransition(current, transition);
  } catch (error) {
    throw new ConvexError({
      code: 'insufficient-credits',
      message: error instanceof Error ? error.message : 'That credit movement is not possible.',
    });
  }

  if (!isConsistent(next)) {
    throw new ConvexError({
      code: 'internal',
      message: 'The credit ledger and the pass balance disagree. No change was made.',
    });
  }

  const balance = balanceOf(next);
  const timestamp = now();

  // The ledger entry is written before the counters. That ordering is not a
  // claim that a reader could catch the two halves apart — the mutation is a
  // single transaction, so both writes land together or neither does. The
  // ordering only matters when something *does* go wrong: a thrown error
  // rolls the whole transaction back, and the audit path is to re-derive the
  // counters from the ledger, never the other way round.
  await ctx.db.insert('viewingCreditLedger', {
    agencyId: movement.entitlement.agencyId,
    entitlementId: movement.entitlement._id,
    userId: movement.entitlement.userId,
    bookingId: movement.bookingId,
    paymentId: movement.paymentId,
    availableDelta: transition.availableDelta,
    reservedDelta: transition.reservedDelta,
    consumedDelta: transition.consumedDelta,
    availableAfter: balance.available,
    reservedAfter: balance.reserved,
    consumedAfter: balance.consumed,
    reason: transition.reason,
    reference: movement.reference,
    performedByUserId: movement.performedByUserId,
    createdAt: timestamp,
  });

  const status = movement.status ?? deriveStatus(next, movement.entitlement.status);

  await ctx.db.patch(movement.entitlement._id, {
    creditsTotal: next.total,
    creditsReserved: next.reserved,
    creditsConsumed: next.consumed,
    status,
    updatedAt: timestamp,
  });

  const updated = await ctx.db.get(movement.entitlement._id);

  return updated!;
}

/**
 * Reserve one credit for a booking.
 *
 * The credit moves from available to reserved: the customer still owns it, it
 * is simply spoken for. A booking that never happens releases it again.
 */
export async function reserveCredit(
  ctx: MutationCtx,
  input: Omit<CreditMovement, 'reason' | 'amount'> & { amount?: number },
): Promise<EntitlementDoc> {
  return applyCreditMovement(ctx, {
    ...input,
    reason: 'reserve',
    amount: input.amount ?? 1,
  });
}

/**
 * Consume a reserved credit, because the viewing happened.
 */
export async function consumeCredit(
  ctx: MutationCtx,
  input: Omit<CreditMovement, 'reason' | 'amount'> & { amount?: number },
): Promise<EntitlementDoc> {
  return applyCreditMovement(ctx, {
    ...input,
    reason: 'consume',
    amount: input.amount ?? 1,
  });
}

/**
 * Release a reserved credit back to available, because the booking ended
 * without a viewing.
 */
export async function releaseCredit(
  ctx: MutationCtx,
  input: Omit<CreditMovement, 'reason' | 'amount'> & { amount?: number },
): Promise<EntitlementDoc> {
  return applyCreditMovement(ctx, {
    ...input,
    reason: 'release',
    amount: input.amount ?? 1,
  });
}

/**
 * Re-derive an entitlement's counters from its ledger.
 *
 * This is the audit function. If it disagrees with the stored counters, one of
 * the two has been written without the other, and the ledger is the record of
 * what actually happened.
 */
export function deriveBucketsFromLedger(
  entries: readonly Pick<
    Doc<'viewingCreditLedger'>,
    'availableDelta' | 'reservedDelta' | 'consumedDelta'
  >[],
): CreditBuckets {
  return entries.reduce<CreditBuckets>(
    (buckets, entry) => ({
      total: buckets.total + entry.availableDelta + entry.reservedDelta + entry.consumedDelta,
      reserved: buckets.reserved + entry.reservedDelta,
      consumed: buckets.consumed + entry.consumedDelta,
    }),
    { total: 0, reserved: 0, consumed: 0 },
  );
}
