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

import {
  canTransitionBooking,
  resolveViewingPaymentState,
  type SlotOccupancy,
  type ViewingPaymentState,
} from '@webinfo-net/business-logic';
import type { ViewingBookingStatus } from '@webinfo-net/shared';

import { requireAgencyAccess } from './authorization.js';
import type { Ctx, Doc, Id } from './types.js';

/** A booking document. */
export type BookingDoc = Doc<'viewingBookings'>;

/**
 * The working day an agent is given when they have not set one.
 *
 * Without a default, a new agent would have no bookable slots at all and the
 * customer would be told nothing was available. The default is deliberately
 * ordinary: a working day, in half-hour slots.
 */
export const DEFAULT_AVAILABILITY = {
  startMinute: 9 * 60,
  endMinute: 17 * 60,
  slotMinutes: 30,
} as const;

/**
 * The availability windows that apply to an agent on a given weekday.
 *
 * An agent who has set their own hours keeps them. An agent who has not is
 * given the default working day, so the booking flow works from the moment
 * an agent is created.
 */
export async function availabilityFor(
  ctx: Ctx,
  agentId: Id<'users'>,
  weekday: number,
): Promise<Doc<'viewingAvailability'>[]> {
  const rows = await ctx.db
    .query('viewingAvailability')
    .withIndex('by_agent_weekday', (q) => q.eq('agentId', agentId).eq('weekday', weekday))
    .collect();

  return rows.filter((row) => row.isActive);
}

/**
 * The bookings that hold a slot with an agent on a date.
 *
 * Only the bookings that still hold their slot count: a cancelled, completed
 * or missed booking has given the slot back.
 */
export async function occupiedSlots(
  ctx: Ctx,
  agentId: Id<'users'>,
  dayStart: number,
  dayEnd: number,
): Promise<SlotOccupancy[]> {
  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agent_scheduled', (q) =>
      q.eq('agentId', agentId).gte('scheduledFor', dayStart).lt('scheduledFor', dayEnd),
    )
    .collect();

  return bookings.map((booking) => {
    const window = slotWindow(booking);
    return {
      bookingId: booking._id as string,
      status: booking.status,
      slotStart: window.start,
      slotEnd: window.end,
    } satisfies SlotOccupancy;
  });
}

/**
 * Whether an agent is free for a window.
 *
 * The check is done against the bookings that hold a slot, so a booking that
 * was cancelled never blocks a customer from taking its place.
 */
export async function assertAgentIsFree(
  ctx: Ctx,
  agentId: Id<'users'>,
  start: number,
  end: number,
  excludeBookingId?: Id<'viewingBookings'>,
): Promise<void> {
  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_agent_scheduled', (q) =>
      q
        .eq('agentId', agentId)
        .gte('scheduledFor', start - 24 * 60 * 60_000)
        .lte('scheduledFor', end),
    )
    .collect();

  const clash = bookings.find((booking) => {
    if (booking._id === excludeBookingId) return false;
    const window = slotWindow(booking);
    if (window.start >= end || window.end <= start) return false;
    return ['requested', 'confirmed', 'in-progress', 'rescheduled'].includes(booking.status);
  });

  if (clash) {
    throw new ConvexError({
      code: 'slot-conflict',
      message: 'That slot has just been taken. Please choose another time.',
    });
  }
}

/**
 * Whether a booking has been paid for.
 *
 * The fee comes from the listing and the payment from the booking, so the
 * answer is read from the transaction the booking points at. A booking that
 * holds a credit from a pass was paid for when that pass was bought, and a
 * booking for a listing that charges nothing has nothing to wait for.
 *
 * A paid viewing whose payment is still in flight is `unpaid`, whatever the
 * booking says about itself: the address stays behind the gate until the
 * money settles.
 */
export async function viewingPaymentState(
  ctx: Ctx,
  booking: BookingDoc,
): Promise<ViewingPaymentState> {
  if (booking.entitlementId) return 'paid';

  if ((booking.viewingFee ?? 0) <= 0) return 'free';

  if (!booking.paymentId) return 'unpaid';

  const payment = await ctx.db.get(booking.paymentId);

  return resolveViewingPaymentState({
    viewingFee: booking.viewingFee,
    paymentStatus: payment?.status ?? null,
  });
}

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
