/**
 * The shared parts of a viewing booking.
 *
 * Two modules write to `viewingBookings` — the single-property booking flow
 * and the multi-property viewing module — and both need the same four things:
 * how a booking is presented to a client, who may act on it, which status it
 * may move to, and how much time it occupies. Those live here so that the two
 * flows cannot drift apart.
 *
 * The status machine itself is not here: it is pure, and it belongs to
 * `@webinfo-net/business-logic`, where the same rules can be exercised by a
 * test without a database.
 */
import { ConvexError } from 'convex/values';

import { canTransitionBooking } from '@webinfo-net/business-logic';
import type { ViewingBookingStatus } from '@webinfo-net/shared';

import { requireAgencyAccess } from './authorization.js';
import type { Ctx, Doc, Id } from './types.js';

/** A booking document. */
export type BookingDoc = Doc<'viewingBookings'>;

/**
 * The public shape of a booking.
 *
 * The identifiers keep their Convex types, so a caller that holds a booking id
 * can hand it straight back to the next function without a cast.
 */
export function presentBooking(booking: BookingDoc) {
  return {
    id: booking._id,
    agencyId: booking.agencyId,
    propertyId: booking.propertyId,
    entitlementId: booking.entitlementId,
    creditState: booking.creditState,
    agentId: booking.agentId,
    userId: booking.userId,
    guestName: booking.guestName,
    guestPhone: booking.guestPhone,
    guestEmail: booking.guestEmail,
    scheduledFor: booking.scheduledFor,
    slotStart: booking.slotStart ?? booking.scheduledFor,
    slotEnd: booking.slotEnd ?? booking.scheduledFor,
    slot: booking.slot,
    status: booking.status,
    notes: booking.notes,
    agentConfirmedAt: booking.agentConfirmedAt,
    confirmedAt: booking.confirmedAt,
    cancelledAt: booking.cancelledAt,
    cancellationReason: booking.cancellationReason,
    requestId: booking.requestId,
    reservedAt: booking.reservedAt,
    completedAt: booking.completedAt,
    startedAt: booking.startedAt,
    rescheduledAt: booking.rescheduledAt,
    previousScheduledFor: booking.previousScheduledFor,
    attendanceRecordedAt: booking.attendanceRecordedAt,
    attended: booking.attended,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

/**
 * Load a booking and check the caller is allowed to act on it.
 *
 * The customer who booked it may cancel or reschedule it; agency staff may do
 * everything. Nobody else may touch it.
 */
export async function loadBookingForActor(
  ctx: Ctx,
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

/**
 * Check that a booking may move to the given status.
 *
 * The rules are the shared ones, so a booking cannot be completed before it
 * was confirmed, and a booking that has happened cannot be undone.
 */
export function assertStatusTransition(booking: BookingDoc, to: ViewingBookingStatus): void {
  if (booking.status === to) return;

  if (!canTransitionBooking(booking.status, to)) {
    throw new ConvexError({
      code: 'conflict',
      message: `A ${booking.status} viewing cannot become ${to}.`,
    });
  }
}

/**
 * The window of time a booking occupies.
 *
 * A booking that was written before the slot was recorded in minutes falls
 * back to its start, which keeps the conflict check conservative rather than
 * pretending the booking takes no time at all.
 */
export function slotWindow(booking: BookingDoc): { start: number; end: number } {
  const start = booking.slotStart ?? booking.scheduledFor;
  const end = booking.slotEnd ?? booking.scheduledFor;
  return { start, end: end > start ? end : start };
}
