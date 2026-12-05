import { ConvexError, v } from 'convex/values';

import { availableCredits, balanceOf } from '@webinfo-net/business-logic';
import { purchasePassSchema } from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { applyCreditMovement } from './lib/credits';
import { issueViewingPassEntitlement } from './lib/passSettlement';
import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { mutation, query, type Doc, type Id } from './lib/types';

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
 * Start buying a pass.
 *
 * This records the intent to pay and creates the payment record. No credits
 * exist yet — a pass is only granted once the money has actually arrived.
 *
 * The request is idempotent on the payment reference: buying twice with the
 * same reference returns the same payment rather than raising two of them.
 */
export const purchasePass = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = purchasePassSchema.parse(args.input);

    const pkg = await ctx.db.get(input.packageId as Id<'viewingPackages'>);
    if (!pkg) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    if (!pkg.isActive || !pkg.isPublished) {
      throw new ConvexError({
        code: 'unavailable',
        message: 'That viewing pass is not on sale.',
      });
    }

    // A reference that already exists is the same payment, not a second one.
    const existing = await ctx.db
      .query('passPayments')
      .withIndex('by_reference', (q) => q.eq('paymentReference', input.paymentReference))
      .unique();

    if (existing) {
      if (existing.userId !== user._id) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'That payment reference belongs to another account.',
        });
      }
      return presentPayment(existing);
    }

    const timestamp = now();

    const paymentId = await ctx.db.insert('passPayments', {
      agencyId: pkg.agencyId,
      packageId: pkg._id,
      userId: user._id,
      paymentReference: input.paymentReference,
      amount: input.amount,
      currency: input.currency,
      method: input.method,
      status: 'pending',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const payment = await ctx.db.get(paymentId);

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: pkg.agencyId,
      action: 'viewing-pass.purchase',
      entityType: 'passPayment',
      entityId: paymentId,
      metadata: {
        packageId: pkg._id,
        amount: input.amount,
        method: input.method,
      },
    });

    return presentPayment(payment!);
  },
});

/**
 * Confirm that a payment has settled, and issue the credits.
 *
 * This is the only path in the system that creates credits. It is called by
 * the agency that sold the pass — for a cash payment or a bank transfer, the
 * agency records the money arriving — and it is safe to call repeatedly: the
 * second call returns the entitlement the first one created and issues
 * nothing further.
 */
export const verifyPayment = mutation({
  args: {
    paymentId: v.optional(v.id('passPayments')),
    paymentReference: v.optional(v.string()),
    /** The amount the gateway settled. Must match the package price. */
    amount: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!args.paymentId && !args.paymentReference) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Identify the payment by its id or by its reference.',
      });
    }

    const payment = args.paymentId
      ? await ctx.db.get(args.paymentId)
      : await ctx.db
          .query('passPayments')
          .withIndex('by_reference', (q) => q.eq('paymentReference', args.paymentReference!))
          .unique();

    if (!payment) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That payment does not exist.',
      });
    }

    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, payment.agencyId, 'viewing:manage');

    // Already settled. The credits were issued the first time; issue nothing
    // more.
    if (payment.status === 'verified') {
      const entitlement = payment.entitlementId ? await ctx.db.get(payment.entitlementId) : null;

      return {
        entitlementId: payment.entitlementId as string | undefined,
        credits: entitlement?.creditsTotal ?? 0,
        alreadyIssued: true,
        issuedAt: payment.verifiedAt,
      };
    }

    if (payment.status === 'refunded') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That payment has been refunded.',
      });
    }

    if (payment.status === 'failed') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That payment failed, so no credits were issued for it.',
      });
    }

    const pkg = await ctx.db.get(payment.packageId);
    if (!pkg) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass no longer exists.',
      });
    }

    // The money that arrived must be the money that was asked for.
    const settled = args.amount ?? payment.amount;
    if (settled !== pkg.price) {
      throw new ConvexError({
        code: 'conflict',
        message: `That payment settled at ${settled}, but the pass costs ${pkg.price}. No credits were issued.`,
      });
    }

    const timestamp = now();

    // One payment, one entitlement, one ledger entry, one atomic step.
    //
    // The issuance lives in one door — `issueViewingPassEntitlement` — which
    // the payment gateway calls too, so a credit can never be issued by a
    // path that does not go through it.
    const settlement = await issueViewingPassEntitlement(ctx, {
      package: pkg,
      userId: payment.userId,
      paymentId: payment._id,
      reference: payment.paymentReference,
      performedByUserId: user._id,
    });

    await ctx.db.patch(payment._id, {
      status: 'verified',
      verifiedAt: timestamp,
      entitlementId: settlement.entitlementId,
      amount: settled,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: pkg.agencyId,
      action: 'viewing-pass.verify-payment',
      entityType: 'passPayment',
      entityId: payment._id,
      metadata: {
        entitlementId: settlement.entitlementId,
        credits: pkg.credits,
        amount: settled,
      },
    });

    return {
      entitlementId: settlement.entitlementId as string,
      credits: pkg.credits,
      alreadyIssued: false,
      issuedAt: timestamp,
    };
  },
});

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
