import { ConvexError, v } from 'convex/values';

import {
  isEntitlementUsable,
  isPropertyEligible,
} from '@webinfo-net/business-logic';
import {
  cancelViewingSchema,
  rescheduleViewingSchema,
  reserveViewingSchema,
} from '@webinfo-net/validation';

import { writeAudit } from './lib/audit';
import { applyCreditMovement } from './lib/credits';
import { now, requireAgencyAccess, requireUser } from './lib/auth';
import { mutation, query, asId, type Doc, type Id } from './lib/types';

/**
 * Bookings — the moment a credit is spoken for, spent, or given back.
 *
 * A booking does not spend a credit; it *reserves* one. The credit stays the
 * customer's until the viewing has happened, and comes back if the booking is
 * cancelled. That distinction is the whole reason the wallet can show three
 * numbers instead of one.
 *
 * The four movements of a credit, and where they happen:
 *
 * | Movement | When                  | Why                                   |
 * | -------- | --------------------- | ------------------------------------- |
 * | reserve  | a booking is made     | the credit is spoken for              |
 * | consume  | the viewing happened  | the credit is spent                    |
 * | release  | the booking was cancelled | the credit comes back              |
 * | expire   | the pass ran out of time | the unused credits are lost        |
 *
 * Each of them is a single atomic step that writes both the new balance and
 * its ledger entry, so the two can never disagree.
 */

/** A booking document. */
type BookingDoc = Doc<'viewingBookings'>;

/** The public shape of a booking. */
function presentBooking(booking: BookingDoc) {
  return {
    id: booking._id as string,
    agencyId: booking.agencyId as string,
    propertyId: booking.propertyId as string,
    entitlementId: booking.entitlementId as string | undefined,
    creditState: booking.creditState,
    guestName: booking.guestName,
    guestPhone: booking.guestPhone,
    guestEmail: booking.guestEmail,
    scheduledFor: booking.scheduledFor,
    slot: booking.slot,
    status: booking.status,
    notes: booking.notes,
    cancellationReason: booking.cancellationReason,
    requestId: booking.requestId,
    reservedAt: booking.reservedAt,
    completedAt: booking.completedAt,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Load a booking and check the caller is allowed to act on it.
 *
 * The customer who booked it may cancel or reschedule it; agency staff may
 * do everything. Nobody else may touch it.
 */
async function loadBookingForActor(
  ctx: Parameters<typeof applyCreditMovement>[0],
  bookingId: Id<'viewingBookings'>,
  user: Doc<'users'>,
  intent: 'customer' | 'staff',
): Promise<BookingDoc> {
  const booking = await ctx.db.get(bookingId);
  if (!booking) {
    throw new ConvexError({
      code: 'not-found',
      message: 'That viewing booking does not exist.',
    });
  }

  if (intent === 'staff') {
    await requireAgencyAccess(ctx, user, booking.agencyId, 'viewing:manage');
    return booking;
  }

  if (booking.userId === user._id) return booking;

  // A member of the agency that hosts the viewing is always allowed.
  await requireAgencyAccess(ctx, user, booking.agencyId, 'viewing:manage');

  return booking;
}

/* -------------------------------------------------------------------------- */
/* Booking                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Book a viewing, spending a credit.
 *
 * The request is idempotent: two submissions carrying the same `requestId`
 * are the same booking, not two. That is what stops a double-click, or a
 * retry over a flaky connection, from taking two credits for one viewing.
 */
export const reserveViewing = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = reserveViewingSchema.parse(args.input);

    // The same request key means the same booking.
    const existing = await ctx.db
      .query('viewingBookings')
      .withIndex('by_request', (q) => q.eq('requestId', input.requestId))
      .unique();

    if (existing) {
      if (existing.userId !== user._id) {
        throw new ConvexError({
          code: 'forbidden',
          message: 'That booking key belongs to another account.',
        });
      }
      return presentBooking(existing);
    }

    const entitlement = await ctx.db.get(input.entitlementId as Id<'passEntitlements'>);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That viewing pass does not exist.',
      });
    }

    if (entitlement.userId !== user._id) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'That pass belongs to another account.',
      });
    }

    const timestamp = now();

    // An expired pass cannot be used for a new booking. The check reads the
    // clock, so it holds whatever the stored status says.
    const usable = isEntitlementUsable(
      {
        status: entitlement.status,
        expiresAt: entitlement.expiresAt,
        creditsTotal: entitlement.creditsTotal,
        creditsReserved: entitlement.creditsReserved,
        creditsConsumed: entitlement.creditsConsumed,
      },
      timestamp,
    );

    if (!usable.allowed) {
      throw new ConvexError({
        code: 'pass-unusable',
        message:
          usable.reason === 'pass-expired'
            ? 'That pass has expired, so it cannot be used for a new booking.'
            : usable.reason === 'no-credits'
              ? 'That pass has no viewing credits left.'
              : 'That pass cannot be used for a new booking.',
      });
    }

    // The package decides which listings the pass reaches.
    const pkg = entitlement.packageId
      ? await ctx.db.get(entitlement.packageId)
      : null;

    const property = await ctx.db.get(input.propertyId as Id<'properties'>);
    if (!property) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That property does not exist.',
      });
    }

    if (pkg) {
      const eligible = isPropertyEligible(
        {
          agencyId: pkg.agencyId,
          scope: pkg.scope,
          participatingAgencyIds: pkg.participatingAgencyIds,
          eligiblePropertyIds: pkg.eligiblePropertyIds,
        },
        {
          _id: property._id as string,
          agencyId: property.agencyId as string,
          status: property.status,
          isArchived: property.isArchived,
        },
      );

      if (!eligible.allowed) {
        throw new ConvexError({
          code: 'not-eligible',
          message:
            eligible.reason === 'outside-scope'
              ? 'That property is outside the agencies your pass covers.'
              : eligible.reason === 'property-not-eligible'
                ? 'That property is not included in your pass.'
                : 'That property is not available to view right now.',
        });
      }
    }

    // The booking is written first so that the ledger entry that reserves the
    // credit can point at it. If the credit cannot be reserved the whole
    // mutation is abandoned and the booking never existed.
    const bookingId = await ctx.db.insert('viewingBookings', {
      agencyId: property.agencyId,
      propertyId: property._id,
      entitlementId: entitlement._id,
      creditState: 'reserved',
      userId: user._id,
      guestName: user.fullName,
      guestPhone: user.phone ?? '',
      guestEmail: user.email,
      scheduledFor: input.scheduledFor,
      slot: input.slot,
      status: 'confirmed',
      notes: input.notes,
      requestId: input.requestId,
      reservedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await applyCreditMovement(ctx, {
      entitlement: entitlement,
      reason: 'reserve',
      amount: 1,
      performedByUserId: user._id,
      bookingId,
      reference: input.requestId,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: property.agencyId,
      action: 'viewing-pass.reserve',
      entityType: 'viewingBooking',
      entityId: bookingId,
      metadata: {
        entitlementId: entitlement._id,
        propertyId: property._id,
        scheduledFor: input.scheduledFor,
      },
    });

    const booking = await ctx.db.get(bookingId);

    return presentBooking(booking!);
  },
});

/**
 * Record that the viewing happened.
 *
 * The reserved credit is consumed here — this is the moment it is spent. The
 * customer attended, or booked the slot and did not turn up; either way the
 * agency gave up the slot, and the credit is not returned.
 */
export const completeViewing = mutation({
  args: {
    bookingId: v.id('viewingBookings'),
    outcome: v.optional(v.union(v.literal('completed'), v.literal('no-show'))),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const booking = await loadBookingForActor(ctx, args.bookingId, user, 'staff');

    if (booking.creditState !== 'reserved') {
      throw new ConvexError({
        code: 'conflict',
        message:
          booking.creditState === 'consumed'
            ? 'That viewing has already been completed.'
            : 'That booking is not holding a credit.',
      });
    }

    if (booking.status === 'cancelled') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That booking was cancelled.',
      });
    }

    if (!booking.entitlementId) {
      throw new ConvexError({
        code: 'conflict',
        message: 'That booking was not paid for with a credit.',
      });
    }

    const entitlement = await ctx.db.get(booking.entitlementId);
    if (!entitlement) {
      throw new ConvexError({
        code: 'not-found',
        message: 'The pass for that booking no longer exists.',
      });
    }

    const timestamp = now();

    await applyCreditMovement(ctx, {
      entitlement,
      reason: 'consume',
      amount: 1,
      performedByUserId: user._id,
      bookingId: booking._id,
    });

    await ctx.db.patch(booking._id, {
      status: args.outcome ?? 'completed',
      creditState: 'consumed',
      completedAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing-pass.consume',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: { entitlementId: booking.entitlementId, outcome: args.outcome ?? 'completed' },
    });

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/**
 * Cancel a booking.
 *
 * A cancelled booking gives its credit back: the credit was reserved, never
 * spent, and the customer did not get to see the property. The ledger records
 * the release, so the wallet shows the credit as available again.
 *
 * A booking that has already been completed cannot be cancelled — that credit
 * has been spent and the viewing has happened.
 */
export const cancelViewing = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = cancelViewingSchema.parse(args.input);

    const booking = await loadBookingForActor(
      ctx,
      asId<'viewingBookings'>(input.bookingId),
      user,
      'customer',
    );

    if (booking.status === 'cancelled') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That booking has already been cancelled.',
      });
    }

    if (booking.creditState === 'consumed') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That viewing has already happened, so it cannot be cancelled.',
      });
    }

    const timestamp = now();

    if (booking.creditState === 'reserved' && booking.entitlementId) {
      const entitlement = await ctx.db.get(booking.entitlementId);
      if (entitlement) {
        await applyCreditMovement(ctx, {
          entitlement,
          reason: 'release',
          amount: 1,
          performedByUserId: user._id,
          bookingId: booking._id,
          reference: input.reason,
        });
      }
    }

    await ctx.db.patch(booking._id, {
      status: 'cancelled',
      creditState: booking.creditState === 'reserved' ? 'released' : booking.creditState,
      cancelledAt: timestamp,
      cancellationReason: input.reason,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing-pass.release',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: { reason: input.reason },
    });

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/**
 * Move a booked viewing to another time.
 *
 * The credit never leaves the reserved bucket: the customer still has it, it
 * is still spoken for, and it will be consumed when the viewing happens at
 * the new time.
 */
export const rescheduleViewing = mutation({
  args: {
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = rescheduleViewingSchema.parse(args.input);

    const booking = await loadBookingForActor(
      ctx,
      asId<'viewingBookings'>(input.bookingId),
      user,
      'customer',
    );

    if (booking.status === 'cancelled') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That booking has been cancelled.',
      });
    }

    if (booking.creditState === 'consumed') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That viewing has already happened, so it cannot be rescheduled.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(booking._id, {
      scheduledFor: input.scheduledFor,
      slot: input.slot,
      notes: input.notes ?? booking.notes,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: booking.agencyId,
      action: 'viewing-pass.reschedule',
      entityType: 'viewingBooking',
      entityId: booking._id,
      metadata: {
        from: { scheduledFor: booking.scheduledFor, slot: booking.slot },
        to: { scheduledFor: input.scheduledFor, slot: input.slot },
      },
    });

    const updated = await ctx.db.get(booking._id);

    return presentBooking(updated!);
  },
});

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The bookings an agency is hosting.
 */
export const listBookings = query({
  args: {
    agencyId: v.id('agencies'),
    status: v.optional(
      v.union(
        v.literal('requested'),
        v.literal('confirmed'),
        v.literal('completed'),
        v.literal('cancelled'),
        v.literal('no-show'),
      ),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'viewing:manage');

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return bookings
      .filter((booking) => !args.status || booking.status === args.status)
      .sort((a, b) => a.scheduledFor - b.scheduledFor)
      .map(presentBooking);
  },
});

/**
 * A customer's own bookings.
 */
export const myBookings = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const bookings = await ctx.db
      .query('viewingBookings')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    return bookings.sort((a, b) => a.scheduledFor - b.scheduledFor).map(presentBooking);
  },
});
