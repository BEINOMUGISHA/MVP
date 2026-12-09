import { ConvexError, v } from 'convex/values';

import { availableCredits, balanceOf } from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import { applyCreditMovement } from './lib/credits';
import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { mutation, query, type Doc } from './lib/types';

/**
 * Payments for viewing passes.
 *
 * The rule this module exists to enforce is simple to state and hard to get
 * right: **one verified payment issues one set of credits, exactly once.**
 *
 * Three things make that true.
 *
 *  1. Credits are never issued directly. They are issued as a side effect of a
 *     payment record reaching the `verified` state, and nowhere else.
 *  2. The gateway's `paymentReference` is the idempotency key. A reference
 *     that has already issued credits returns the entitlement it created
 *     instead of issuing another one — so a webhook delivered twice, or a
 *     customer who taps "pay" again, changes nothing.
 *  3. The whole issuance happens inside one mutation. Creating the
 *     entitlement, writing the ledger entry that grants the credits and
 *     marking the payment verified are a single atomic step, so there is no
 *     window in which a credit exists without a payment behind it.
 *
 * A payment that fails never issues credits, and a failed payment is final:
 * the customer buys again with a new reference.
 *
 * The money itself is the payment gateway's business. It takes the money, the
 * provider confirms it, and the gateway issues the credits — so a pass cannot
 * be bought by handing cash to an agent, and cannot be bought on the strength
 * of somebody's word that the money arrived.
 */

/** A payment document. */
type PaymentDoc = Doc<'passPayments'>;

/** The public shape of a payment. */
function presentPayment(payment: PaymentDoc) {
  return {
    id: payment._id as string,
    agencyId: payment.agencyId as string,
    packageId: payment.packageId as string,
    userId: payment.userId as string,
    paymentReference: payment.paymentReference,
    amount: payment.amount,
    currency: payment.currency,
    method: payment.method,
    status: payment.status,
    verifiedAt: payment.verifiedAt,
    entitlementId: payment.entitlementId as string | undefined,
    failureReason: payment.failureReason,
    refundedAt: payment.refundedAt,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Buying                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Buying a pass happens through the payment gateway, and nowhere else.
 *
 * There used to be a second door here: the agency would record that a customer
 * had paid and then confirm it, which meant a pass could be issued on the
 * strength of somebody's word — and, for a cash payment, on the strength of
 * money that had been handed over in a corridor. That door is closed. A pass
 * is bought with `payments:initiatePayment`, the provider confirms the money,
 * and the gateway issues the credits exactly once, through the same
 * `issueViewingPassEntitlement` this module has always used.
 *
 * What is left in this module is the record of what happened: the payments
 * that were taken, the ones that failed, and the refunds.
 */

/**
 * Record that a payment failed.
 *
 * A failed payment never issues credits. The record is kept, because a
 * customer who was charged and then declined is exactly the situation an
 * administrator needs to be able to see.
 */
export const recordPaymentFailure = mutation({
  args: {
    paymentId: v.id('passPayments'),
    reason: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const payment = await ctx.db.get(args.paymentId);
    if (!payment) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That payment does not exist.',
      });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, payment.agencyId, 'viewing:manage');

    if (payment.status === 'verified') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That payment already settled, so it cannot be marked as failed.',
      });
    }

    if (payment.status === 'refunded') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That payment has been refunded.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(args.paymentId, {
      status: 'failed',
      failureReason: args.reason ?? 'The payment was declined.',
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: payment.agencyId,
      action: 'viewing-pass.payment-failed',
      entityType: 'passPayment',
      entityId: args.paymentId,
      metadata: { reason: args.reason ?? 'The payment was declined.' },
    });

    return { ok: true };
  },
});

/**
 * Refund a pass.
 *
 * A refund revokes the credits the customer has not spent. Credits already
 * used on completed viewings are not given back — the viewing happened, and
 * the agency hosted it — and the ledger records exactly how many credits were
 * revoked.
 *
 * A pass with an active booking cannot be refunded: the booking is cancelled
 * first, deliberately, by somebody who can see what they are cancelling.
 */
export const refundPass = mutation({
  args: {
    entitlementId: v.id('passEntitlements'),
    reason: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const entitlement = await ctx.db.get(args.entitlementId);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, entitlement.agencyId, 'viewing:manage');

    if (entitlement.status === 'revoked') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That pass has already been refunded.',
      });
    }

    const activeBookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_entitlement', (q) => q.eq('entitlementId', entitlement._id))
      .collect();

    const open = activeBookings.filter(
      (booking) =>
        booking.creditState === 'reserved' &&
        (booking.status === 'requested' || booking.status === 'confirmed'),
    );

    if (open.length > 0) {
      throw new ConvexError({
        code: 'conflict',
        message: `That pass still has ${open.length} active booking${open.length === 1 ? '' : 's'}. Cancel ${open.length === 1 ? 'it' : 'them'} before refunding the pass.`,
      });
    }

    const timestamp = now();
    const remaining = availableCredits({
      total: entitlement.creditsTotal,
      reserved: entitlement.creditsReserved,
      consumed: entitlement.creditsConsumed,
    });

    if (remaining > 0) {
      await applyCreditMovement(ctx, {
        entitlement,
        reason: 'refund',
        amount: remaining,
        performedByUserId: user._id,
        reference: args.reason,
        status: 'revoked',
      });
    } else {
      await ctx.db.patch(entitlement._id, {
        status: 'revoked',
        updatedAt: timestamp,
      });
    }

    // The payment that bought the pass is marked as refunded, so the money
    // and the credits tell the same story.
    const payment = await ctx.db
      .query('passPayments')
      .withIndex('by_entitlement', (q) => q.eq('entitlementId', entitlement._id))
      .unique();

    if (payment) {
      await ctx.db.patch(payment._id, {
        status: 'refunded',
        refundedAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: entitlement.agencyId,
      action: 'viewing-pass.refund',
      entityType: 'passEntitlement',
      entityId: entitlement._id,
      metadata: { creditsRevoked: remaining, reason: args.reason },
    });

    return { creditsRevoked: remaining };
  },
});

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The payments an agency is waiting on, and the ones it has settled.
 */
export const listPayments = query({
  args: {
    agencyId: v.id('agencies'),
    status: v.optional(
      v.union(
        v.literal('pending'),
        v.literal('verified'),
        v.literal('failed'),
        v.literal('refunded'),
      ),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'viewing:manage');

    const payments = await ctx.db
      .query('passPayments')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return payments
      .filter((payment) => !args.status || payment.status === args.status)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(presentPayment);
  },
});

/**
 * A customer's own payment history.
 */
export const listMyPayments = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const payments = await ctx.db
      .query('passPayments')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    return payments.sort((a, b) => b.createdAt - a.createdAt).map(presentPayment);
  },
});

/**
 * The balance of a single entitlement, as the wallet shows it.
 */
export const getEntitlementBalance = query({
  args: {
    entitlementId: v.id('passEntitlements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const entitlement = await ctx.db.get(args.entitlementId);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    const user = await requireUser(ctx, args.token);
    const isHolder = entitlement.userId === user._id;
    if (!isHolder) {
      await requireAgencyAccess(ctx, user, entitlement.agencyId, 'viewing:manage');
    }

    return balanceOf({
      total: entitlement.creditsTotal,
      reserved: entitlement.creditsReserved,
      consumed: entitlement.creditsConsumed,
    });
  },
});
