import { ConvexError, v } from 'convex/values';

import { availableCredits, balanceOf } from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import { applyCreditMovement } from './lib/credits';
import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { mutation, query, type Doc, type Id } from './lib/types';
import { isScheduledRun, platformActorId } from './lib/sweeps';

/**
 * The customer's wallet.
 *
 * This is where a customer answers the only question that matters after
 * buying a pass: *how many viewings can I still make?*
 *
 * The answer is four numbers, and they add up:
 *
 * ```
 *   total = available + reserved + consumed
 * ```
 *
 * - **total** — every credit the customer has ever bought.
 * - **available** — what they may spend right now.
 * - **reserved** — what is spoken for by a viewing that is still to come.
 * - **consumed** — what has been spent on viewings that happened.
 *
 * The wallet also shows the pass status, when the credits run out, and the
 * full transaction history — every movement of every credit, newest first.
 *
 * Nothing in this module can change a balance. It reads, and it shows the
 * truth it finds.
 */

/** An entitlement document. */
type EntitlementDoc = Doc<'passEntitlements'>;
/** A ledger entry document. */
type LedgerDoc = Doc<'viewingCreditLedger'>;

/**
 * The public shape of one pass inside the wallet.
 */
function presentPass(
  entitlement: EntitlementDoc,
  pkg: Doc<'viewingPackages'> | null,
  timestamp: number,
) {
  const balance = balanceOf({
    total: entitlement.creditsTotal,
    reserved: entitlement.creditsReserved,
    consumed: entitlement.creditsConsumed,
  });

  return {
    id: entitlement._id as string,
    agencyId: entitlement.agencyId as string,
    packageId: entitlement.packageId as string | undefined,
    packageName: pkg?.name ?? 'Viewing pass',
    packageType: pkg?.packageType ?? 'custom',
    scope: pkg?.scope ?? 'agency',
    promoLabel: pkg?.promoLabel,
    price: pkg?.price ?? 0,
    currency: pkg?.currency ?? ('UGX' as const),
    creditsTotal: balance.total,
    creditsAvailable: balance.available,
    creditsReserved: balance.reserved,
    creditsConsumed: balance.consumed,
    status: entitlement.status,
    /** The status as the customer experiences it, after the clock is applied. */
    effectiveStatus:
      entitlement.status === 'active' && entitlement.expiresAt <= timestamp
        ? ('expired' as const)
        : entitlement.status,
    issuedAt: entitlement.issuedAt,
    expiresAt: entitlement.expiresAt,
    daysRemaining: Math.max(
      0,
      Math.ceil((entitlement.expiresAt - timestamp) / (24 * 60 * 60 * 1000)),
    ),
    cancellationPolicy: pkg?.cancellationPolicy,
    reschedulingPolicy: pkg?.reschedulingPolicy,
    refundPolicy: pkg?.refundPolicy,
    participatingAgencyIds: (pkg?.participatingAgencyIds ?? []).map((id) => id as string),
    eligiblePropertyIds: (pkg?.eligiblePropertyIds ?? []).map((id) => id as string),
    createdAt: entitlement.createdAt,
  };
}

/**
 * The public shape of one ledger entry.
 */
function presentEntry(entry: LedgerDoc) {
  return {
    id: entry._id as string,
    entitlementId: entry.entitlementId as string,
    bookingId: entry.bookingId as string | undefined,
    paymentId: entry.paymentId as string | undefined,
    availableDelta: entry.availableDelta,
    reservedDelta: entry.reservedDelta,
    consumedDelta: entry.consumedDelta,
    availableAfter: entry.availableAfter,
    reservedAfter: entry.reservedAfter,
    consumedAfter: entry.consumedAfter,
    reason: entry.reason,
    reference: entry.reference,
    createdAt: entry.createdAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Expiry                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * Settle the expiry of a pass, or of every pass an agency has issued.
 *
 * An expired pass cannot be used for a new booking — that is settled by the
 * clock, and the booking path enforces it. What this does is *record* the
 * expiry: the credits the customer never used are written off on the ledger,
 * so the reason they disappeared is visible to the customer and to an auditor.
 *
 * It is deliberately a separate, successful operation. A booking that is
 * refused because the pass has expired cannot settle the expiry itself: a
 * mutation that throws loses everything it wrote, and the expiry would be
 * rolled back along with the refusal.
 *
 * Only the *unused* credits are lost. A credit that is reserved for a viewing
 * the customer is going to attend is not expired out from under them — the
 * booking was made while the pass was valid, and it goes ahead.
 */
export const expireEntitlements = mutation({
  args: {
    /** Settle one pass. The holder may settle their own. */
    entitlementId: v.optional(v.id('passEntitlements')),
    /** Settle every pass an agency has issued. Requires `viewing:manage`. */
    agencyId: v.optional(v.id('agencies')),
    token: v.optional(v.string()),
    /**
     * The deployment's sweep secret. The scheduled job has no session, so it
     * holds this instead. It is only accepted when the deployment has a
     * `SWEEP_SECRET` set.
     */
    cronToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const scheduled = isScheduledRun(args.cronToken);

    const entitlements: Doc<'passEntitlements'>[] = [];
    let actorId: Id<'users'>;

    if (scheduled) {
      // The scheduled job settles every pass that has run out of time, in
      // every agency. A pass that has expired holds its remaining credits
      // until this runs, so this has to run on a clock.
      actorId = await platformActorId(ctx);

      const issued = await ctx.db.query('passEntitlements').collect();
      entitlements.push(...issued);
    } else {
      const user = await requireUser(ctx, args.token);
      actorId = user._id;

      if (args.entitlementId) {
        const entitlement = await ctx.db.get(args.entitlementId);
        if (!entitlement) {
          throw new ConvexError({
            code: 'not-found',
            message: 'That viewing pass does not exist.',
          });
        }

        const isHolder = entitlement.userId === user._id;
        if (!isHolder) {
          await requireAgencyAccess(ctx, user, entitlement.agencyId, 'viewing:manage');
        }

        entitlements.push(entitlement);
      }

      if (args.agencyId) {
        await requireAgencyAccess(ctx, user, args.agencyId, 'viewing:manage');

        const issued = await ctx.db
          .query('passEntitlements')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId!))
          .collect();

        entitlements.push(...issued);
      }
    }

    if (entitlements.length === 0) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Name the pass, or the agency, whose expiry should be settled.',
      });
    }

    const timestamp = now();
    let expired = 0;

    for (const entitlement of entitlements) {
      if (entitlement.expiresAt > timestamp) continue;

      // A refunded pass is dead whatever the clock says.
      if (entitlement.status === 'revoked') continue;

      const remaining = availableCredits({
        total: entitlement.creditsTotal,
        reserved: entitlement.creditsReserved,
        consumed: entitlement.creditsConsumed,
      });

      if (remaining > 0) {
        await applyCreditMovement(ctx, {
          entitlement,
          reason: 'expire',
          amount: remaining,
          performedByUserId: actorId,
          status: 'expired',
        });
      } else if (entitlement.status !== 'expired') {
        await ctx.db.patch(entitlement._id, {
          status: 'expired',
          updatedAt: timestamp,
        });
      }

      expired += 1;
    }

    if (expired > 0) {
      await writeAudit(ctx, {
        actorUserId: actorId,
        action: 'viewing-pass.expire',
        entityType: 'passEntitlement',
        entityId: args.entitlementId ?? (scheduled ? 'sweep' : entitlements[0]!._id),
        metadata: { expired },
      });
    }

    return { expired };
  },
});

/* -------------------------------------------------------------------------- */
/* The wallet                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The customer's wallet.
 *
 * Every pass they hold, every credit they own, and every movement of every
 * credit — in one place, so the customer never has to guess where they
 * stand.
 */
export const myWallet = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();

    const entitlements = await ctx.db
      .query('passEntitlements')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const passes = await Promise.all(
      entitlements.map(async (entitlement) => {
        const pkg = entitlement.packageId ? await ctx.db.get(entitlement.packageId) : null;
        return presentPass(entitlement, pkg, timestamp);
      }),
    );

    // The wallet totals are the sum of the passes, so the four numbers the
    // customer sees always add up to the total they bought.
    const totals = passes.reduce(
      (sum, pass) => ({
        total: sum.total + pass.creditsTotal,
        available: sum.available + pass.creditsAvailable,
        reserved: sum.reserved + pass.creditsReserved,
        consumed: sum.consumed + pass.creditsConsumed,
      }),
      { total: 0, available: 0, reserved: 0, consumed: 0 },
    );

    const entries = await ctx.db
      .query('viewingCreditLedger')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const payments = await ctx.db
      .query('passPayments')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    // The payments that bought a pass through the gateway. These are the
    // purchases that happened inside the app, and they are the ones the
    // customer sees next to the older ones — a wallet that hid half its
    // payments would be a wallet the customer could not trust.
    const gatewayPayments = await ctx.db
      .query('paymentTransactions')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const live = passes.filter((pass) => pass.effectiveStatus === 'active');
    const expiries = passes.map((pass) => pass.expiresAt).filter((at) => at > timestamp);

    return {
      /** Every credit the customer has bought. */
      totalCredits: totals.total,
      /** The credits they may spend right now. */
      availableCredits: totals.available,
      /** The credits spoken for by a pending viewing. */
      reservedCredits: totals.reserved,
      /** The credits spent on viewings that happened. */
      consumedCredits: totals.consumed,
      /** How many passes they hold. */
      passCount: passes.length,
      /** How many of those are still usable. */
      activePassCount: live.length,
      /** The overall status of the wallet. */
      status: passes.length === 0 ? 'none' : live.length === 0 ? 'spent' : 'active',
      /** When the earliest live pass runs out. */
      expiresAt: expiries.length > 0 ? Math.min(...expiries) : null,
      /** The passes themselves. */
      passes: passes.sort((a, b) => b.issuedAt - a.issuedAt),
      /** Every credit movement, newest first. */
      transactions: entries
        .sort((a, b) => b.createdAt - a.createdAt || (a._id < b._id ? 1 : -1))
        .map(presentEntry),
      /** The bookings the credits are reserved against. */
      bookings: bookings
        .sort((a, b) => a.scheduledFor - b.scheduledFor)
        .map((booking) => ({
          id: booking._id as string,
          propertyId: booking.propertyId as string,
          entitlementId: booking.entitlementId as string | undefined,
          creditState: booking.creditState,
          scheduledFor: booking.scheduledFor,
          slot: booking.slot,
          status: booking.status,
          createdAt: booking.createdAt,
        })),
      /** The payments that bought the passes. */
      payments: [
        ...payments.map((payment) => ({
          id: payment._id as string,
          packageId: payment.packageId as string,
          paymentReference: payment.paymentReference,
          amount: payment.amount,
          currency: payment.currency,
          method: payment.method,
          status: payment.status,
          verifiedAt: payment.verifiedAt,
          entitlementId: payment.entitlementId as string | undefined,
          createdAt: payment.createdAt,
        })),
        ...gatewayPayments
          .filter((transaction) => transaction.purpose === 'viewing-pass')
          .map((transaction) => ({
            id: transaction._id as string,
            packageId: (transaction.relatedId ?? '') as string,
            paymentReference: transaction.reference,
            amount: transaction.amount,
            currency: transaction.currency,
            method: transaction.method,
            status:
              transaction.status === 'succeeded'
                ? ('verified' as const)
                : transaction.status === 'failed'
                  ? ('failed' as const)
                  : transaction.status === 'refunded'
                    ? ('refunded' as const)
                    : ('pending' as const),
            verifiedAt: transaction.settledAt,
            entitlementId: transaction.entitlementId as string | undefined,
            createdAt: transaction.createdAt,
          })),
      ].sort((a, b) => b.createdAt - a.createdAt),
    };
  },
});

/**
 * The passes a customer holds.
 */
export const myEntitlements = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();

    const entitlements = await ctx.db
      .query('passEntitlements')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const passes = await Promise.all(
      entitlements.map(async (entitlement) => {
        const pkg = entitlement.packageId ? await ctx.db.get(entitlement.packageId) : null;
        return presentPass(entitlement, pkg, timestamp);
      }),
    );

    return passes.sort((a, b) => b.issuedAt - a.issuedAt);
  },
});

/**
 * The credit ledger of one pass.
 *
 * The holder of the pass may read their own ledger; so may the agency that
 * issued it. Nobody else may.
 */
export const listLedger = query({
  args: {
    entitlementId: v.id('passEntitlements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const entitlement = await ctx.db.get(args.entitlementId);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    const isHolder = entitlement.userId === user._id;
    if (!isHolder) {
      await requireAgencyAccess(ctx, user, entitlement.agencyId, 'viewing:manage');
    }

    const entries = await ctx.db
      .query('viewingCreditLedger')
      .withIndex('by_entitlement', (q) => q.eq('entitlementId', entitlement._id))
      .collect();

    return entries.sort((a, b) => a.createdAt - b.createdAt).map(presentEntry);
  },
});

/**
 * The passes an agency has issued.
 */
export const listEntitlements = query({
  args: {
    agencyId: v.id('agencies'),
    status: v.optional(
      v.union(
        v.literal('active'),
        v.literal('exhausted'),
        v.literal('expired'),
        v.literal('revoked'),
      ),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'viewing:manage');

    const entitlements = await ctx.db
      .query('passEntitlements')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const passes = await Promise.all(
      entitlements.map(async (entitlement) => {
        const pkg = entitlement.packageId ? await ctx.db.get(entitlement.packageId) : null;
        return presentPass(entitlement, pkg, now());
      }),
    );

    return passes
      .filter((pass) => !args.status || pass.status === args.status)
      .sort((a, b) => b.issuedAt - a.issuedAt);
  },
});

/**
 * How many credits are available on one pass.
 */
export const getBalance = query({
  args: {
    entitlementId: v.id('passEntitlements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const entitlement = await ctx.db.get(args.entitlementId);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    if (entitlement.userId !== user._id) {
      await requireAgencyAccess(ctx, user, entitlement.agencyId, 'viewing:manage');
    }

    return balanceOf({
      total: entitlement.creditsTotal,
      reserved: entitlement.creditsReserved,
      consumed: entitlement.creditsConsumed,
    });
  },
});

/**
 * Re-derive a pass's balance from its ledger and compare it with the stored
 * counters.
 *
 * This is the audit view. If the two ever disagree, one of them was written
 * without the other — and the ledger is the record of what actually happened.
 */
export const verifyLedger = query({
  args: {
    entitlementId: v.id('passEntitlements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const entitlement = await ctx.db.get(args.entitlementId);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    const isHolder = entitlement.userId === user._id;
    if (!isHolder) {
      await requireAgencyAccess(ctx, user, entitlement.agencyId, 'viewing:manage');
    }

    const entries = await ctx.db
      .query('viewingCreditLedger')
      .withIndex('by_entitlement', (q) => q.eq('entitlementId', entitlement._id))
      .collect();

    const derived = entries.reduce(
      (sum, entry) => ({
        total: sum.total + entry.availableDelta + entry.reservedDelta + entry.consumedDelta,
        reserved: sum.reserved + entry.reservedDelta,
        consumed: sum.consumed + entry.consumedDelta,
      }),
      { total: 0, reserved: 0, consumed: 0 },
    );

    const stored = {
      total: entitlement.creditsTotal,
      reserved: entitlement.creditsReserved,
      consumed: entitlement.creditsConsumed,
    };

    return {
      entries: entries.length,
      derived,
      stored,
      available: availableCredits(stored),
      /** Whether the ledger and the counters agree. */
      matches:
        derived.total === stored.total &&
        derived.reserved === stored.reserved &&
        derived.consumed === stored.consumed,
    };
  },
});

/** Re-exported for callers that need the entitlement id type. */
export type { Id };
