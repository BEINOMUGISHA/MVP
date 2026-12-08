import { convexMutation, convexQuery } from './session';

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
  scheduledFor: number;
  slotStart: number;
  slotEnd: number;
  slot: string;
  status: ViewingStatus;
  creditState: string;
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
    scheduledFor: booking.scheduledFor,
    slotStart: booking.slotStart,
    slotEnd: booking.slotEnd,
    slot: booking.slot,
    status: booking.status,
    creditState: booking.creditState,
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

/** The map view of a listing, with the precision the viewer is cleared for. */
export async function getMobileMapLocation(
  propertyId: string,
  bookingId?: string,
): Promise<{
  precision: 'exact' | 'approximate';
  reason: string;
  address: string | null;
  location: { latitude: number; longitude: number } | null;
  navigation: { deepLink: string; webUrl: string } | null;
  meetingPoint: { label: string; instructions: string | null } | null;
}> {
  return convexQuery<{
    precision: 'exact' | 'approximate';
    reason: string;
    address: string | null;
    location: { latitude: number; longitude: number } | null;
    navigation: { deepLink: string; webUrl: string } | null;
    meetingPoint: { label: string; instructions: string | null } | null;
  }>('maps:getMapLocation', { propertyId, bookingId });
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
    instruction?: { kind: string; message: string; dial?: string } | null;
    failureReason?: string | null;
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
  provider?: 'mtn-momo' | 'airtel-money';
  requestId: string;
}): Promise<{ ok: true; journey: MobileJourney } | { ok: false; error: string }> {
  try {
    const journey = await convexMutation<MobileJourney>('viewingPayments:startViewing', { input });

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
  code: string,
  propertyId?: string,
): Promise<{ ok: true; journey: MobileJourney } | { ok: false; error: string }> {
  try {
    const journey = await convexQuery<MobileJourney>('viewingPayments:getViewingAccess', {
      input: { code, propertyId },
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
): Promise<{ deepLink: string; webUrl: string } | null> {
  const handoff = await convexQuery<{
    navigation: { deepLink: string; webUrl: string } | null;
  }>('maps:getNavigationHandoff', { propertyId, accessCode });

  return handoff?.navigation ?? null;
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
