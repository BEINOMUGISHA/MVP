import { convexAction, convexMutation, convexQuery } from './session';
import type { RouteMode, RouteSummary } from '@webinfo-net/shared';

/**
 * The customer's viewings, on the phone.
 *
 * The phone is where a viewing actually happens, so the screens here are
 * built around the two things a customer needs on the day: where to go and
 * how long it takes.
 *
 * ## The address
 *
 * The exact address of a listing is released only to the customer who holds
 * a confirmed viewing, and that decision is made on the server. The phone
 * asks for the map view and gets back either the true address or an
 * approximate point — and it never decides for itself which one it is
 * entitled to.
 */

/** A point on the map, with the precision the viewer is cleared for. */
export interface MobileMapPoint {
  latitude: number;
  longitude: number;
  precision: 'exact' | 'approximate';
  /** How far the approximate point sits from the true location, in metres. */
  radiusMeters?: number;
}

/** The map view of a viewing, as the phone needs it. */
export interface MobileMapLocation {
  available: boolean;
  precision: 'exact' | 'approximate';
  reason: string;
  location: MobileMapPoint | null;
  address: string | null;
  district: string | null;
  city: string | null;
  title: string | null;
  meetingPoint: (MobileMapPoint & { label: string; instructions: string | null }) | null;
  navigation: { deepLink: string; webUrl: string } | null;
  directionsUrl: string | null;
}

/** The state a viewing booking is in. */
export type ViewingStatus =
  'requested' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled' | 'no-show' | 'rescheduled';

/** A viewing, as the phone needs it. */
export interface MobileViewing {
  id: string;
  propertyId: string;
  propertyTitle: string;
  propertySlug?: string;
  district?: string;
  imageUrl?: string | null;
  agentName?: string;
  agentPhone?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  notes?: string | null;
  scheduledFor: number;
  slotStart: number;
  slotEnd: number;
  slot: string;
  status: ViewingStatus;
  creditState: string;
  paymentState?: 'free' | 'paid' | 'unpaid';
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  /** Whether the address shown is the true one. */
  isExact: boolean;
  /** The link that opens the route in the Google Maps app. */
  navigationUrl?: string | null;
  meetingPoint?: { label: string; instructions?: string | null } | null;
}

/** A slot on offer. */
export interface MobileSlot {
  id: string;
  start: number;
  end: number;
  label: string;
  available: boolean;
}

/** A listing the customer's pass reaches. */
export interface MobileProperty {
  id: string;
  title: string;
  district?: string;
  slug?: string;
  imageUrl?: string | null;
  rentAmount?: number | null;
}

/** A viewing, as the backend presents it. */
interface BookingRecord {
  id: string;
  propertyId: string;
  agencyId: string;
  agentId?: string;
  scheduledFor: number;
  slotStart: number;
  slotEnd: number;
  slot: string;
  status: ViewingStatus;
  creditState: string;
  paymentState?: 'free' | 'paid' | 'unpaid';
  notes?: string | null;
  guestName?: string | null;
  guestPhone?: string | null;
  guestEmail?: string | null;
  property?: {
    id?: string;
    title?: string;
    slug?: string;
    district?: string;
    address?: string | null;
    imageUrl?: string | null;
    rentAmount?: number | null;
  } | null;
  agent?: { id?: string; fullName?: string; phone?: string } | null;
}

/**
 * The customer's viewings, newest first.
 *
 * There is no sample data here. A customer who has not signed in has no
 * viewings, and the screen says so — showing invented appointments would be
 * worse than showing none.
 */
export async function getMobileViewings(): Promise<MobileViewing[]> {
  const bookings = await convexQuery<BookingRecord[]>('viewings:myViewingHistory');

  return Promise.all(bookings.map((booking) => withMapLocation(booking)));
}

/**
 * One viewing.
 */
export async function getMobileViewing(id: string): Promise<MobileViewing | null> {
  const booking = await convexQuery<BookingRecord | null>('viewings:getViewingDetail', {
    bookingId: id,
  });

  if (!booking) return null;

  return withMapLocation(booking);
}

/**
 * A booking with the map view attached.
 *
 * The map view is asked for separately, because the address is released only
 * to the customers entitled to see it.
 */
async function withMapLocation(booking: BookingRecord): Promise<MobileViewing> {
  const map = await getMobileMapLocation(booking.propertyId, booking.id).catch(() => null);

  return {
    id: booking.id,
    propertyId: booking.propertyId,
    propertyTitle: booking.property?.title ?? 'Property viewing',
    propertySlug: booking.property?.slug,
    district: booking.property?.district,
    imageUrl: booking.property?.imageUrl ?? null,
    agentName: booking.agent?.fullName,
    agentPhone: booking.agent?.phone,
    customerName: booking.guestName ?? undefined,
    customerPhone: booking.guestPhone ?? undefined,
    customerEmail: booking.guestEmail ?? undefined,
    notes: booking.notes,
    scheduledFor: booking.scheduledFor,
    slotStart: booking.slotStart,
    slotEnd: booking.slotEnd,
    slot: booking.slot,
    status: booking.status,
    creditState: booking.creditState,
    paymentState: booking.paymentState,
    address: map?.address ?? booking.property?.address ?? null,
    latitude: map?.location?.latitude ?? null,
    longitude: map?.location?.longitude ?? null,
    isExact: map?.precision === 'exact',
    navigationUrl: map?.navigation?.webUrl ?? null,
    meetingPoint: map?.meetingPoint
      ? { label: map.meetingPoint.label, instructions: map.meetingPoint.instructions }
      : null,
  };
}

/** Confirm a customer booking as its agency's staff. */
export async function confirmAgentViewing(bookingId: string): Promise<void> {
  await convexMutation('viewings:confirmViewing', { bookingId });
}

/** Start an agency viewing. */
export async function startAgentViewing(bookingId: string): Promise<void> {
  await convexMutation('viewings:startViewing', { bookingId });
}

/** Record whether the customer attended the appointment. */
export async function recordAgentViewingAttendance(
  bookingId: string,
  attended: boolean,
): Promise<void> {
  await convexMutation('viewings:recordAttendance', { input: { bookingId, attended } });
}

/** Add a follow-up task to a completed viewing. */
export async function addAgentViewingFollowUp(
  bookingId: string,
  note: string,
  dueAt?: number,
): Promise<void> {
  await convexMutation('viewings:addViewingFollowUp', {
    input: { bookingId, note, dueAt },
  });
}

/**
 * The map view of a listing, with the precision the viewer is cleared for.
 *
 * The point that comes back is the one the customer is entitled to: the true
 * address for a confirmed viewing, and an approximate point for everybody
 * else. The decision is made on the server, so the phone never decides for
 * itself which one it is allowed to show.
 */
export async function getMobileMapLocation(
  propertyId: string,
  bookingId?: string,
  accessCode?: string,
): Promise<MobileMapLocation | null> {
  try {
    return await convexQuery<MobileMapLocation>('maps:getMapLocation', {
      propertyId,
      bookingId,
      accessCode,
    });
  } catch {
    return null;
  }
}

/** The listings the customer's pass reaches. */
export async function getMobileBookableProperties(): Promise<MobileProperty[]> {
  const properties = await convexQuery<
    Array<{
      id: string;
      title: string;
      district?: string;
      slug?: string;
      imageUrl?: string | null;
      rentAmount?: number | null;
    }>
  >('viewings:listBookableProperties');

  return properties.map((property) => ({
    id: property.id,
    title: property.title,
    district: property.district,
    slug: property.slug,
    imageUrl: property.imageUrl ?? null,
    rentAmount: property.rentAmount ?? null,
  }));
}

/** The slots an agent offers on a date. */
export async function getMobileSlots(propertyId: string, date: string): Promise<MobileSlot[]> {
  const day = await convexQuery<{ slots: MobileSlot[] }>('viewings:listAvailableSlots', {
    propertyId,
    date,
  });

  return day?.slots ?? [];
}

/** Book a viewing. */
export async function bookMobileViewings(input: {
  propertyIds: string[];
  entitlementId: string;
  scheduledFor: number;
  slotEnd: number;
  slot: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    await convexMutation('viewings:bookViewings', {
      input: {
        ...input,
        requestId: `mobile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      },
    });

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The viewing could not be booked.',
    };
  }
}

/**
 * The journey, as the phone needs it.
 *
 * This is the whole of the last minute of a customer's time: the slot they
 * picked, the money they paid or did not pay, the reference they show at the
 * gate, and whether the address is theirs yet.
 */
export interface MobileJourney {
  bookingId: string;
  /** The reference the customer shows when they arrive. */
  accessCode: string;
  /** The pass expires at the end of its booked slot. */
  accessExpiresAt: number | null;
  /** Whether the viewing is confirmed. */
  confirmed: boolean;
  /** Whether the directions are unlocked for this customer. */
  directionsUnlocked: boolean;
  /** What the viewing cost. */
  fee: number;
  currency: string;
  /** Whether the viewing was free. */
  isFree: boolean;
  slot: { scheduledFor: number; slotEnd: number; period: string; date: string };
  property: { id: string; title: string };
  agent: { id: string; name: string; phone: string | null };
  payment: {
    id: string;
    reference: string;
    providerLabel: string;
    status: string;
    amount: number;
    currency: string;
    instruction?: { kind: string; message?: string; dial?: string; url?: string } | null;
    failureReason?: string | null;
  } | null;
  receipt?: {
    receiptNumber: string;
    reference: string;
    providerLabel: string;
    amount: number;
    currency: string;
    paidAt: number;
  } | null;
}

/**
 * Arrange a viewing, and pay for it where the listing charges a fee.
 *
 * No account is needed: a customer who has never signed in is given a
 * reference code instead, and the code is what shows them the address.
 */
export async function startMobileViewing(input: {
  propertyId: string;
  scheduledFor: number;
  slotEnd: number;
  slot: 'morning' | 'afternoon' | 'evening';
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  provider?: 'flutterwave' | 'mtn-momo' | 'airtel-money';
  requestId: string;
}): Promise<{ ok: true; journey: MobileJourney } | { ok: false; error: string }> {
  try {
    const journey = await convexAction<MobileJourney>('viewingPayments:startViewing', { input });

    return { ok: true, journey };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The viewing could not be arranged.',
    };
  }
}

/**
 * Look up a viewing by the reference the customer was given.
 */
export async function getMobileViewingAccess(
  code: string | undefined,
  propertyId?: string,
  paymentReference?: string,
): Promise<{ ok: true; journey: MobileJourney } | { ok: false; error: string }> {
  try {
    const journey = await convexQuery<MobileJourney>('viewingPayments:getViewingAccess', {
      input: { code, propertyId, paymentReference },
    });

    return { ok: true, journey };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'That reference could not be found.',
    };
  }
}

/**
 * The link that opens the route in Google Maps.
 *
 * The destination is worked out on the server: a customer who is not entitled
 * to the exact address is handed the approximate point instead.
 */
export async function getMobileNavigation(
  propertyId: string,
  accessCode?: string,
  mode: RouteMode = 'driving',
  bookingId?: string,
): Promise<{ deepLink: string; webUrl: string } | null> {
  const handoff = await convexQuery<{
    deepLink?: string;
    webUrl?: string;
    navigation?: { deepLink: string; webUrl: string } | null;
  }>('maps:getNavigationHandoff', { propertyId, accessCode, mode, bookingId });

  if (handoff?.navigation) return handoff.navigation;
  if (handoff?.deepLink || handoff?.webUrl) {
    return {
      deepLink: handoff.deepLink ?? handoff.webUrl ?? '',
      webUrl: handoff.webUrl ?? handoff.deepLink ?? '',
    };
  }
  return null;
}

/**
 * The route from the customer to the viewing.
 *
 * It is worked out on the server, with the secret key, because the
 * destination is the thing being protected. A customer who is not entitled to
 * the exact address is routed to the approximate point instead — the same
 * journey, with the last four hundred metres of it withheld.
 */
export async function getMobileDirections(
  propertyId: string,
  origin: { latitude: number; longitude: number },
  accessCode?: string,
  mode: RouteMode = 'driving',
  bookingId?: string,
): Promise<RouteSummary | null> {
  try {
    const route = await convexAction<RouteSummary & { navigation: unknown }>('maps:getDirections', {
      propertyId,
      accessCode,
      origin,
      mode,
      bookingId,
    });

    return route ?? null;
  } catch {
    return null;
  }
}

/** Acknowledge an appointment. */
export async function acknowledgeMobileViewing(bookingId: string): Promise<void> {
  await convexMutation('viewings:acknowledgeViewing', { bookingId });
}

/** Cancel a viewing. */
export async function cancelMobileViewing(bookingId: string, reason?: string): Promise<void> {
  await convexMutation('viewings:cancelBooking', { input: { bookingId, reason } });
}

/** Move a viewing to another time. */
export async function moveMobileViewing(input: {
  bookingId: string;
  scheduledFor: number;
  slotEnd: number;
  slot: string;
}): Promise<void> {
  await convexMutation('viewings:moveViewing', { input });
}

/** Leave feedback on a viewing that has happened. */
export async function submitMobileFeedback(input: {
  bookingId: string;
  rating: number;
  comment?: string;
}): Promise<void> {
  await convexMutation('viewings:submitViewingFeedback', { input });
}

/** Step 09-10: customer chooses Ready to Pay or View Another Property after visiting. */
export async function submitMobilePostViewingDecision(input: {
  bookingId: string;
  decision: 'ready-to-pay' | 'view-another';
  accessCode?: string;
  notes?: string;
}): Promise<{
  decision: 'ready-to-pay' | 'view-another';
  notifiedAgent: boolean;
  landlordNotified: boolean;
  landlordName: string | null;
  transactionId: string | null;
  creditsRemaining: number;
  noExtraFeeEligible: boolean;
  browseUrl: string;
}> {
  return convexMutation('viewings:submitPostViewingDecision', input);
}
