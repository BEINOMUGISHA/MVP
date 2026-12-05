import { convexMutation, convexQuery } from './session';

/**
 * Viewings on the phone.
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
 *
 * ## The sample data
 *
 * The app has no sign-in screen yet, so these functions fall back to the
 * development fixtures when there is no account, rather than showing an empty
 * screen that looks like a bug.
 */

/** The state a viewing booking is in. */
export type ViewingStatus =
  | 'requested'
  | 'confirmed'
  | 'in-progress'
  | 'completed'
  | 'cancelled'
  | 'no-show'
  | 'rescheduled';

/** A viewing, as the phone needs it. */
export interface MobileViewing {
  id: string;
  propertyId: string;
  propertyTitle: string;
  district?: string;
  agentName?: string;
  agentPhone?: string;
  scheduledFor: number;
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
}

/** The development fixtures, used when there is no account. */
const SAMPLE_VIEWINGS: MobileViewing[] = [
  {
    id: 'sample-viewing-1',
    propertyId: 'sample-property-1',
    propertyTitle: '3 Bedroom House for Rent',
    district: 'Kampala',
    agentName: 'Grace Nakato',
    agentPhone: '+256772000010',
    scheduledFor: Date.now() + 24 * 60 * 60 * 1000,
    slot: 'morning',
    status: 'confirmed',
    creditState: 'reserved',
    address: '12 Acacia Road, Ntinda',
    latitude: 0.3476,
    longitude: 32.5825,
    isExact: true,
    navigationUrl:
      'https://www.google.com/maps/dir/?api=1&destination=0.3476,32.5825&travelmode=driving',
    meetingPoint: { label: 'Acacia Road gate', instructions: 'Wait by the blue gate.' },
  },
  {
    id: 'sample-viewing-2',
    propertyId: 'sample-property-2',
    propertyTitle: '2 Bedroom Apartment',
    district: 'Kampala',
    agentName: 'Grace Nakato',
    agentPhone: '+256772000010',
    scheduledFor: Date.now() - 7 * 24 * 60 * 60 * 1000,
    slot: 'afternoon',
    status: 'completed',
    creditState: 'consumed',
    address: null,
    isExact: false,
  },
];

/** The customer's viewings, newest first. */
export async function getMobileViewings(): Promise<MobileViewing[]> {
  try {
    const bookings = await convexQuery<
      Array<{
        id: string;
        propertyId: string;
        scheduledFor: number;
        slot: string;
        status: ViewingStatus;
        creditState: string;
        property?: { title: string; district?: string } | null;
        agent?: { fullName: string; phone?: string } | null;
      }>
    >('viewings:myViewingHistory');

    return await Promise.all(
      bookings.map(async (booking) => {
        const map = await getMobileMapLocation(booking.propertyId, booking.id);

        return {
          id: booking.id,
          propertyId: booking.propertyId,
          propertyTitle: booking.property?.title ?? 'Property viewing',
          district: booking.property?.district,
          agentName: booking.agent?.fullName,
          agentPhone: booking.agent?.phone,
          scheduledFor: booking.scheduledFor,
          slot: booking.slot,
          status: booking.status,
          creditState: booking.creditState,
          address: map.address,
          latitude: map.location?.latitude,
          longitude: map.location?.longitude,
          isExact: map.precision === 'exact',
          navigationUrl: map.navigation?.webUrl ?? null,
          meetingPoint: map.meetingPoint
            ? {
                label: map.meetingPoint.label,
                instructions: map.meetingPoint.instructions,
              }
            : null,
        } satisfies MobileViewing;
      }),
    );
  } catch {
    return SAMPLE_VIEWINGS;
  }
}

/** One viewing. */
export async function getMobileViewing(id: string): Promise<MobileViewing | null> {
  const viewings = await getMobileViewings();
  return viewings.find((viewing) => viewing.id === id) ?? null;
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
  try {
    const map = await convexQuery<{
      precision: 'exact' | 'approximate';
      reason: string;
      address: string | null;
      location: { latitude: number; longitude: number } | null;
      navigation: { deepLink: string; webUrl: string } | null;
      meetingPoint: { label: string; instructions: string | null } | null;
    }>('maps:getMapLocation', { propertyId, bookingId });

    return map;
  } catch {
    return {
      precision: 'approximate',
      reason: 'no-booking',
      address: null,
      location: null,
      navigation: null,
      meetingPoint: null,
    };
  }
}

/** The listings the customer's pass reaches. */
export async function getMobileBookableProperties(): Promise<MobileProperty[]> {
  try {
    return await convexQuery<MobileProperty[]>('viewings:listBookableProperties');
  } catch {
    return [
      { id: 'sample-property-1', title: '3 Bedroom House for Rent', district: 'Kampala' },
      { id: 'sample-property-2', title: '2 Bedroom Apartment', district: 'Kampala' },
    ];
  }
}

/** The slots an agent offers on a date. */
export async function getMobileSlots(propertyId: string, date: string): Promise<MobileSlot[]> {
  try {
    const day = await convexQuery<{ slots: MobileSlot[] }>('viewings:listAvailableSlots', {
      propertyId,
      date,
    });

    return day?.slots ?? [];
  } catch {
    return [];
  }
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

/** Acknowledge an appointment. */
export async function acknowledgeMobileViewing(bookingId: string): Promise<void> {
  await convexMutation('viewings:acknowledgeViewing', { bookingId });
}

/** Cancel a viewing. */
export async function cancelMobileViewing(
  bookingId: string,
  reason?: string,
): Promise<void> {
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
