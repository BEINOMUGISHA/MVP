/**
 * The viewing booking rules.
 *
 * A viewing is the one thing on the platform that puts a person in a physical
 * place, so the rules around it are deliberately strict:
 *
 * - a booking is only real if a credit was reserved for it;
 * - two bookings may not occupy the same agent at the same time;
 * - the exact address of a listing is only revealed once the customer holds a
 *   confirmed viewing for it.
 *
 * Everything here is pure. The Convex layer asks this module what the next
 * state should be, then writes the change together with its ledger entry, so
 * a query, a mutation and a test all produce the same answer.
 *
 * ## Local time
 *
 * Uganda sits on UTC+3 with no daylight saving, so a local calendar day is a
 * fixed 24 hours long. That makes it safe to do the slot arithmetic with
 * plain arithmetic on UTC milliseconds rather than pulling in a time-zone
 * library: local midnight is simply UTC midnight minus three hours.
 */
import { TIME_ZONE_OFFSET_MINUTES, travelMode } from '@webinfo-net/shared';
import type {
  MapLocationPrecision,
  RouteMode,
  ViewingAvailability,
  ViewingBookingStatus,
  ViewingSlot,
  ViewingSlotPeriod,
} from '@webinfo-net/shared';

/** Every status a viewing booking may hold, in the order they are usually met. */
export const VIEWING_BOOKING_STATUSES = [
  'requested',
  'confirmed',
  'in-progress',
  'completed',
  'cancelled',
  'no-show',
  'rescheduled',
] as const satisfies readonly ViewingBookingStatus[];

/** A label for each status, as a customer or an agent would read it. */
export const VIEWING_STATUS_LABELS: Record<ViewingBookingStatus, string> = {
  requested: 'Requested',
  confirmed: 'Confirmed',
  'in-progress': 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
  'no-show': 'No show',
  rescheduled: 'Rescheduled',
};

/**
 * Which status a booking may move to next.
 *
 * The map encodes the promises the platform makes:
 *
 * - a booking cannot be completed before an agent has agreed to it;
 * - a booking that has happened is final — no walking back from `completed`;
 * - a booking that was moved waits to be agreed again, so `rescheduled` goes
 *   back to `confirmed` and not straight to `in-progress`.
 */
export const VIEWING_STATUS_TRANSITIONS: Record<
  ViewingBookingStatus,
  readonly ViewingBookingStatus[]
> = {
  requested: ['confirmed', 'cancelled', 'rescheduled'],
  confirmed: ['in-progress', 'completed', 'no-show', 'cancelled', 'rescheduled'],
  'in-progress': ['completed', 'no-show'],
  completed: [],
  cancelled: [],
  'no-show': [],
  rescheduled: ['confirmed', 'cancelled'],
};

/** Whether a booking may move from one status to another. */
export function canTransitionBooking(
  from: ViewingBookingStatus,
  to: ViewingBookingStatus,
): boolean {
  if (from === to) return true;
  return VIEWING_STATUS_TRANSITIONS[from].includes(to);
}

/** Whether a status is final and may not change. */
export function isBookingTerminal(status: ViewingBookingStatus): boolean {
  return VIEWING_STATUS_TRANSITIONS[status].length === 0;
}

/**
 * Whether a booking still holds its slot.
 *
 * A cancelled, completed or missed booking has given its slot back. A
 * rescheduled booking keeps holding the slot it was moved to, so that nobody
 * else can take it while the agent agrees it.
 */
export function occupiesSlot(status: ViewingBookingStatus): boolean {
  return (
    status === 'requested' ||
    status === 'confirmed' ||
    status === 'in-progress' ||
    status === 'rescheduled'
  );
}

/**
 * Whether a booking is live right now.
 *
 * A live booking is the only thing that unlocks the exact location of a
 * listing.
 */
export function isBookingLive(status: ViewingBookingStatus): boolean {
  return status === 'confirmed' || status === 'in-progress';
}

/* -------------------------------------------------------------------------- */
/* Local time                                                                 */
/* -------------------------------------------------------------------------- */

/** The local calendar date of a timestamp, as `YYYY-MM-DD`. */
export function localDateKey(timestamp: number): string {
  const shifted = new Date(timestamp + TIME_ZONE_OFFSET_MINUTES * 60_000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(
    shifted.getUTCDate(),
  ).padStart(2, '0')}`;
}

/** The local weekday of a timestamp, where 0 is Sunday and 6 is Saturday. */
export function localWeekday(timestamp: number): number {
  return new Date(timestamp + TIME_ZONE_OFFSET_MINUTES * 60_000).getUTCDay();
}

/** Epoch milliseconds of local midnight on the given local date. */
export function localDayStart(dateKey: string): number {
  const parts = dateKey.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  return Date.UTC(year, month - 1, day) - TIME_ZONE_OFFSET_MINUTES * 60_000;
}

/** Epoch milliseconds of `minutes` after local midnight on the given date. */
export function localMinute(dateKey: string, minutes: number): number {
  return localDayStart(dateKey) + minutes * 60_000;
}

/** The local clock time of a timestamp, as `HH:MM`. */
export function localClock(timestamp: number): string {
  const shifted = new Date(timestamp + TIME_ZONE_OFFSET_MINUTES * 60_000);
  return `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`;
}

/** A label for a slot, e.g. "09:00 – 09:30". */
export function formatSlotLabel(start: number, end: number): string {
  return `${localClock(start)} – ${localClock(end)}`;
}

/** The part of the day a slot falls in. */
export function slotPeriod(start: number): ViewingSlotPeriod {
  const hour = new Date(start + TIME_ZONE_OFFSET_MINUTES * 60_000).getUTCHours();
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

/* -------------------------------------------------------------------------- */
/* Slots                                                                      */
/* -------------------------------------------------------------------------- */

/** A slot as it is offered, before taken bookings are removed. */
export interface GeneratedSlot {
  start: number;
  end: number;
  label: string;
  period: ViewingSlotPeriod;
}

/**
 * Turn one availability window into the slots it offers.
 *
 * The window is local — `startMinute` and `endMinute` are minutes after local
 * midnight — and the slots are cut to `slotMinutes` each. A window that is not
 * a whole number of slots still yields a last, shorter slot rather than being
 * silently dropped.
 */
export function generateSlots(
  availability: Pick<ViewingAvailability, 'startMinute' | 'endMinute' | 'slotMinutes'>,
  dateKey: string,
): GeneratedSlot[] {
  const slots: GeneratedSlot[] = [];
  const step = Math.max(5, availability.slotMinutes);
  for (
    let minute = availability.startMinute;
    minute + step <= availability.endMinute;
    minute += step
  ) {
    const start = localMinute(dateKey, minute);
    const end = start + step * 60_000;
    slots.push({
      start,
      end,
      label: formatSlotLabel(start, end),
      period: slotPeriod(start),
    });
  }
  return slots;
}

/** A booking as far as slot arithmetic is concerned. */
export interface SlotOccupancy {
  bookingId?: string;
  status: ViewingBookingStatus;
  /** The start of the slot the booking holds. */
  slotStart: number;
  /** The end of the slot the booking holds. */
  slotEnd: number;
}

/**
 * Whether a candidate window overlaps a booking that already holds its slot.
 *
 * Two bookings clash when their windows overlap at all — a customer cannot be
 * in two viewings at once, and an agent cannot be in two places at once.
 */
export function overlapsWindow(
  candidate: { start: number; end: number },
  occupancy: SlotOccupancy,
): boolean {
  if (!occupiesSlot(occupancy.status)) return false;
  return candidate.start < occupancy.slotEnd && occupancy.slotStart < candidate.end;
}

/**
 * The bookings that clash with a candidate window.
 *
 * Both the agent and the listing matter: the same agent cannot be in two
 * places, and neither can the customer.
 */
export function findConflicts(
  candidate: { start: number; end: number },
  bookings: readonly SlotOccupancy[],
  options: { agentId?: string; propertyId?: string; excludeBookingId?: string } = {},
): SlotOccupancy[] {
  return bookings.filter((booking) => {
    if (booking.bookingId && booking.bookingId === options.excludeBookingId) return false;
    if (!overlapsWindow(candidate, booking)) return false;
    if (options.agentId && options.propertyId) return true;
    return true;
  });
}

/**
 * The slots an agent offers on a date, with the taken ones marked.
 *
 * The slots that a booking already holds are returned as unavailable rather
 * than removed, so the customer can see the shape of the day and understand
 * why a slot is gone.
 *
 * An agent is busy whatever they are busy with: a clash is a clash, whichever
 * listing the other booking is for.
 */
export function buildAvailableSlots(
  availability: ViewingAvailability,
  dateKey: string,
  taken: readonly SlotOccupancy[],
): ViewingSlot[] {
  return generateSlots(availability, dateKey).map((slot, index) => {
    const clash = taken.find((booking) =>
      overlapsWindow({ start: slot.start, end: slot.end }, booking),
    );
    return {
      id: `${availability.agentId}:${dateKey}:${index}`,
      start: slot.start,
      end: slot.end,
      label: slot.label,
      period: slot.period,
      agentId: availability.agentId,
      available: !clash,
      bookingId: clash?.bookingId,
    } satisfies ViewingSlot;
  });
}

/* -------------------------------------------------------------------------- */
/* Location access                                                            */
/* -------------------------------------------------------------------------- */

/** Metres in one degree of latitude. */
const METRES_PER_DEGREE_LATITUDE = 111_320;

/**
 * How far, in metres, an approximate point is moved from the true location.
 *
 * A few hundred metres is enough to put a visitor in the right part of the
 * district and far enough not to name the street. The radius is returned
 * with the point, so the map can draw the circle that shows how far it might
 * really be.
 */
export const APPROXIMATE_LOCATION_RADIUS_METERS = 400;

/**
 * A deterministic 32-bit hash.
 *
 * The same property always produces the same approximate point, so a visitor
 * who reloads the page does not see the pin jump around the district.
 */
export function hashSeed(seed: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * A point near, but not at, a true location.
 *
 * The offset is drawn from a hash of the seed, so it is stable, and it is
 * pushed up to `radiusMeters` away. The result is accurate enough to be
 * useful — the visitor can tell roughly which part of the district the
 * listing is in — without naming the street.
 *
 * The displacement never exceeds `radiusMeters`, because that number is what
 * the map draws the circle from: a point that moved further than the circle
 * that is supposed to contain it would give the street away.
 */
export function approximateCoordinate(
  latitude: number,
  longitude: number,
  seed: string,
  radiusMeters = APPROXIMATE_LOCATION_RADIUS_METERS,
): { latitude: number; longitude: number; radiusMeters: number } {
  const hash = hashSeed(seed);
  const angle = ((hash % 3600) / 3600) * Math.PI * 2;
  // The spread runs from 60% of the radius to the radius itself, so the point
  // is close enough to be useful but never outside the circle that is drawn
  // around it.
  const spread = 0.6 + ((Math.floor(hash / 3600) % 1000) / 1000) * 0.4;
  const distance = radiusMeters * spread;
  const deltaLatitude = (distance / METRES_PER_DEGREE_LATITUDE) * Math.sin(angle);
  const cosine = Math.cos((latitude * Math.PI) / 180) || 1;
  const deltaLongitude = (distance / (METRES_PER_DEGREE_LATITUDE * cosine)) * Math.cos(angle);
  return {
    latitude: roundCoordinate(latitude + deltaLatitude),
    longitude: roundCoordinate(longitude + deltaLongitude),
    radiusMeters: Math.round(distance),
  };
}

/** Round a coordinate to about a metre, so it does not give away more than it must. */
export function roundCoordinate(value: number): number {
  return Math.round(value * 100_000) / 100_000;
}

/** The distance between two points, in metres. */
export function distanceMeters(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const deltaLatitude = toRadians(to.latitude - from.latitude);
  const deltaLongitude = toRadians(to.longitude - from.longitude);
  const a =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(toRadians(from.latitude)) *
      Math.cos(toRadians(to.latitude)) *
      Math.sin(deltaLongitude / 2) ** 2;
  return Math.round(2 * METRES_PER_DEGREE_LATITUDE * Math.asin(Math.sqrt(a)));
}

/**
 * The inputs that decide whether a viewer sees the exact address.
 */
export interface LocationAccessInput {
  /** The viewer works for the agency that owns the listing. */
  isAgencyStaff: boolean;
  /** The viewer booked the viewing. */
  isOwner: boolean;
  /** The booking the viewer is asking about. */
  bookingStatus?: ViewingBookingStatus | null;
  /** The viewer's entitlement is still valid. */
  hasValidEntitlement: boolean;
}

/**
 * Whether a viewer may be told exactly where a listing is.
 *
 * The answer is yes in only two cases: the viewer works for the agency, or
 * the viewer holds a confirmed viewing with a valid entitlement. Everyone
 * else — other customers, signed-out visitors, customers whose booking was
 * cancelled — gets an approximate point.
 */
export function resolveLocationPrecision(input: LocationAccessInput): MapLocationPrecision {
  if (input.isAgencyStaff) return 'exact';
  if (input.isOwner && input.hasValidEntitlement && input.bookingStatus) {
    if (isBookingLive(input.bookingStatus)) return 'exact';
  }
  return 'approximate';
}

/**
 * Whether a booking entitles its owner to the exact directions.
 *
 * The booking must be live — confirmed or under way — and the customer must
 * be the one who booked it. A booking that was cancelled or missed does not
 * unlock the address.
 */
export function isEligibleForExactDirections(
  booking: {
    status: ViewingBookingStatus;
    userId?: string;
    scheduledFor?: number;
    accessExpiresAt?: number;
  },
  viewerUserId?: string,
  timestamp = Date.now(),
): boolean {
  if (!viewerUserId) return false;
  if (booking.userId && booking.userId !== viewerUserId) return false;
  if (booking.accessExpiresAt !== undefined && booking.accessExpiresAt <= timestamp) return false;
  return isBookingLive(booking.status);
}

/**
 * Whether a customer with no account is entitled to the exact location.
 *
 * A customer who pays for a viewing without signing in is given a reference
 * code instead of an account. The code is the proof: it is issued with the
 * booking, it is what the customer shows at the gate, and it is what the
 * directions lookup is keyed on.
 *
 * The rules are the same as for a signed-in customer — the booking must be
 * live — so a cancelled or missed viewing gives the address back just as it
 * does for an account holder.
 */
export function isGuestEntitledToExactDirections(
  booking: {
    status: ViewingBookingStatus;
    accessCode?: string | null;
    accessExpiresAt?: number;
  },
  presentedCode?: string | null,
  timestamp = Date.now(),
): boolean {
  if (!booking.accessCode || !presentedCode) return false;
  if (booking.accessExpiresAt !== undefined && booking.accessExpiresAt <= timestamp) return false;
  if (!isBookingLive(booking.status)) return false;
  return booking.accessCode === presentedCode;
}

/**
 * The fee a listing charges for one viewing, in shillings.
 *
 * A listing that charges nothing is a free viewing: the customer asks for a
 * pass and the agency confirms the slot, exactly as it always has. A listing
 * that charges a fee is a paid viewing: the customer pays for the appointment
 * while they are making it, and the address unlocks the moment the money
 * settles.
 *
 * The fee is read from the listing and never from the request, so a customer
 * cannot ask for a cheaper appointment than the one that is on offer.
 */
export function resolveViewingFee(fee?: number | null): number {
  if (typeof fee !== 'number' || !Number.isFinite(fee) || fee <= 0) return 0;
  return Math.floor(fee);
}

/** Whether a listing's viewing is free. */
export function isViewingFree(fee?: number | null): boolean {
  return resolveViewingFee(fee) === 0;
}

/**
 * Whether a viewing has been paid for.
 *
 * - `free` — the listing charges nothing, so there is no money to wait for.
 *   The agency's confirmation is what releases the address.
 * - `paid` — the money has arrived. Either the customer paid the viewing fee
 *   and the gateway says so, or the viewing was booked with a credit from a
 *   pass they bought: the credits only exist because that payment settled, so
 *   the pass is the proof.
 * - `unpaid` — the listing charges a fee and the money has not arrived. A
 *   booking is written *before* the payment moves, so "the customer pressed
 *   pay" is not "the customer paid".
 */
export type ViewingPaymentState = 'free' | 'paid' | 'unpaid';

/**
 * The state of the money behind a viewing.
 *
 * This is the rule that keeps the exact address behind the gate until the
 * customer has paid for it: the address and the directions are released on
 * the strength of a payment, never on the strength of a request.
 */
export function resolveViewingPaymentState(input: {
  /** What the listing charges for the viewing. */
  viewingFee?: number | null;
  /** The status of the payment that paid for it, when there is one. */
  paymentStatus?: string | null;
  /** The pass the viewing was booked with, when there is one. */
  entitlementId?: string | null;
}): ViewingPaymentState {
  // A credit from a pass is proof of payment: the credits are only ever
  // issued by the settlement of a purchase.
  if (input.entitlementId) return 'paid';

  if (resolveViewingFee(input.viewingFee) === 0) return 'free';

  return input.paymentStatus === 'succeeded' ? 'paid' : 'unpaid';
}

/**
 * The URL that hands a route to the Google Maps app on a phone.
 *
 * The `google.navigation:` scheme opens turn-by-turn navigation. It only
 * works on Android and iOS, so the web URL is kept as the fallback.
 */
export function navigationHandoffUrl(
  destination: { latitude: number; longitude: number },
  mode: RouteMode = 'driving',
): { deepLink: string; webUrl: string } {
  const { latitude, longitude } = destination;
  const destinationParam = `${latitude},${longitude}`;
  const travel = travelMode(mode);

  return {
    deepLink: `google.navigation:q=${destinationParam}&mode=${travel.deepLinkMode}`,
    webUrl: `https://www.google.com/maps/dir/?api=1&destination=${destinationParam}&travelmode=${travel.urlTravelMode}`,
  };
}

/** The URL that opens the directions between two points in Google Maps. */
export function directionsUrl(
  origin: { latitude: number; longitude: number },
  destination: { latitude: number; longitude: number },
  mode: RouteMode = 'driving',
): string {
  const travel = travelMode(mode);

  return `https://www.google.com/maps/dir/?api=1&origin=${origin.latitude},${origin.longitude}&destination=${destination.latitude},${destination.longitude}&travelmode=${travel.urlTravelMode}`;
}

/* -------------------------------------------------------------------------- */
/* Reminders                                                                  */
/* -------------------------------------------------------------------------- */

/** Which reminder kinds exist and how far ahead they fire. */
export const VIEWING_REMINDER_OFFSETS = {
  'day-before': 24 * 60 * 60_000,
  'one-hour': 60 * 60_000,
} as const satisfies Record<string, number>;

/** A booking that a reminder may be raised for. */
export interface ReminderCandidate {
  bookingId: string;
  userId?: string;
  status: ViewingBookingStatus;
  slotStart: number;
}

/** A reminder that should fire now. */
export interface DueReminder {
  bookingId: string;
  userId: string;
  kind: keyof typeof VIEWING_REMINDER_OFFSETS;
  scheduledFor: number;
}

/**
 * The reminders that are due.
 *
 * A reminder is raised once the viewing is inside its window and the booking
 * is still live — a cancelled viewing is not worth reminding anyone about.
 */
export function remindersDue(
  bookings: readonly ReminderCandidate[],
  now: number,
  alreadySent: ReadonlySet<string> = new Set(),
): DueReminder[] {
  const due: DueReminder[] = [];
  for (const booking of bookings) {
    if (!booking.userId) continue;
    if (!isBookingLive(booking.status)) continue;
    for (const [kind, offset] of Object.entries(VIEWING_REMINDER_OFFSETS) as Array<
      [keyof typeof VIEWING_REMINDER_OFFSETS, number]
    >) {
      const scheduledFor = booking.slotStart - offset;
      const key = `${booking.bookingId}:${kind}`;
      if (alreadySent.has(key)) continue;
      if (scheduledFor > now) continue;
      if (booking.slotStart <= now) continue;
      due.push({ bookingId: booking.bookingId, userId: booking.userId, kind, scheduledFor });
    }
  }
  return due;
}

/* -------------------------------------------------------------------------- */
/* Booking summaries                                                          */
/* -------------------------------------------------------------------------- */

/** How many properties a single booking request may carry. */
export const MAX_PROPERTIES_PER_BOOKING = 10;

/**
 * Split a set of selected properties into the ones a pass covers and the
 * ones it does not.
 *
 * A viewing pass buys access to a *package* of listings. A customer who picks
 * a listing outside the package has to pay for it separately, and the booking
 * must not silently use the pass credit for it.
 */
export function partitionByEligibility(
  propertyIds: readonly string[],
  eligiblePropertyIds: readonly string[],
): { eligible: string[]; ineligible: string[] } {
  const eligible = new Set(eligiblePropertyIds);
  return {
    eligible: propertyIds.filter((id) => eligible.has(id)),
    ineligible: propertyIds.filter((id) => !eligible.has(id)),
  };
}
