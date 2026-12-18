import { ConvexError, v } from 'convex/values';
import { makeFunctionReference } from 'convex/server';

import {
  APPROXIMATE_LOCATION_RADIUS_METERS,
  approximateCoordinate,
  directionsUrl,
  isEligibleForExactDirections,
  isEntitlementUsable,
  isGuestEntitledToExactDirections,
  isPlatformStaff,
  navigationHandoffUrl,
  resolveLocationPrecision,
} from '@webinfo-net/business-logic';
import type { MapLocation, MapLocationPrecision, RouteMode } from '@webinfo-net/shared';

import { getOptionalUser, now } from './lib/auth';
import { hasAgencyPermission } from './lib/authorization';
import { fetchDirections, googleMapsServerKey } from './lib/maps/google';
import { viewingPaymentState } from './lib/viewingBookings';
import { action, internalQuery, query, type Ctx, type Doc, type Id } from './lib/types';

/**
 * Maps â€” where a listing is, and how to get there.
 *
 * The rule this module exists to enforce is short: **the exact address of a
 * listing is shown only to the people who are entitled to it.** Everyone else
 * â€” a signed-out visitor, another customer, a customer whose booking was
 * cancelled or whose pass has expired â€” is shown an approximate point that is
 * near enough to be useful and far enough not to give the street away.
 *
 * ## How the gate works
 *
 * | Viewer                                  | What they see          |
 * | --------------------------------------- | ---------------------- |
 * | Staff of the agency that owns the listing | the exact location    |
 * | A customer with a confirmed viewing     | the exact location     |
 * | A customer with a requested viewing     | an approximate point   |
 * | A customer whose pass has expired        | an approximate point   |
 * | A customer whose payment has not arrived | an approximate point   |
 * | Anyone else, signed in or not           | an approximate point   |
 *
 * The gate is applied on the server, before any coordinate is written into a
 * response and before any request is made to Google. The browser key is
 * public, so a route to an exact address could not be protected there; the
 * server key is secret, and it is only used once the gate has passed.
 *
 * ## The approximate point
 *
 * The offset is derived from a hash of the listing id, so the same listing
 * always shows the same approximate point â€” a visitor who reloads the page
 * does not see the pin jump around the district. The distance the point was
 * moved is returned with it, so the map can draw the circle the point stands
 * for.
 */

/** A property document. */
type PropertyDoc = Doc<'properties'>;

/** A booking document. */
type BookingDoc = Doc<'viewingBookings'>;

/** How far, in metres, an approximate point is moved from the true location. */
export const APPROXIMATE_RADIUS_METERS = APPROXIMATE_LOCATION_RADIUS_METERS;

/**
 * Why a viewer is seeing what they are seeing.
 *
 * The reason travels with the response so that the application can explain
 * itself: "the address is hidden until your viewing is confirmed" is a better
 * answer than a pin in the wrong place.
 */
export type MapAccessReason =
  | 'agency-staff'
  | 'confirmed-viewing'
  | 'not-signed-in'
  | 'no-booking'
  | 'booking-not-confirmed'
  | 'booking-not-yours'
  | 'pass-expired'
  | 'payment-pending'
  | 'no-coordinates';

/** The decision the gate reached. */
export interface MapAccess {
  precision: MapLocationPrecision;
  reason: MapAccessReason;
  /** The booking that opened the gate, when one did. */
  booking?: BookingDoc;
}

/**
 * The map view of a listing.
 *
 * The shape is the same whatever the gate decided: a listing without
 * coordinates has a `null` location, and a viewer who is not entitled has an
 * approximate one. The application can therefore render one response without
 * asking which case it is in.
 */
export interface MapLocationResponse {
  /** Whether the listing can be put on a map at all. */
  available: boolean;
  precision: MapLocationPrecision;
  reason: MapAccessReason;
  /** The point to put a pin on. */
  location: MapLocation | null;
  /** The street address, when the viewer may see it. */
  address: string | null;
  district: string | null;
  city: string | null;
  title: string | null;
  /** Where the agent will meet the customer. */
  meetingPoint: (MapLocation & { label: string; instructions: string | null }) | null;
  /** The links that hand the route to the Google Maps app. */
  navigation: { deepLink: string; webUrl: string } | null;
  /** The Google Maps directions link. */
  directionsUrl: string | null;
}

/* -------------------------------------------------------------------------- */
/* The gate                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The booking that entitles a viewer to the exact location, if any.
 *
 * A booking counts only when it is live, belongs to the viewer, and the pass
 * behind it is still usable â€” an expired pass releases the exact address, the
 * same way it stops a new booking.
 */
async function findEntitlingBooking(
  ctx: Ctx,
  viewer: Doc<'users'> | null,
  propertyId: Id<'properties'>,
  bookingId?: Id<'viewingBookings'>,
  accessCode?: string,
): Promise<{ booking?: BookingDoc; reason: MapAccessReason }> {
  // A reference code stands in for the booking, whether or not the viewer has
  // an account. A customer who paid without signing in has no account to prove
  // themselves with, and a customer who signed in afterwards still holds the
  // code they were given. It is looked up rather than guessed at, so a wrong
  // reference finds nothing at all.
  const byCode = accessCode
    ? await ctx.db
        .query('viewingBookings')
        .withIndex('by_access_code', (q) => q.eq('accessCode', accessCode))
        .first()
    : undefined;

  if (byCode && byCode.propertyId === propertyId) {
    if (isGuestEntitledToExactDirections(byCode, accessCode, now())) {
      return { booking: byCode, reason: 'confirmed-viewing' };
    }

    // The reference is right, but the viewing is not confirmed yet. With
    // nobody else to ask, that is the answer.
    if (!viewer) return { booking: byCode, reason: 'booking-not-confirmed' };
  }

  if (!viewer) return { reason: 'not-signed-in' };

  if (bookingId) {
    const booking = await ctx.db.get(bookingId);
    if (!booking) return { reason: 'no-booking' };
    if (booking.userId !== viewer._id) return { reason: 'booking-not-yours' };
    if (!isEligibleForExactDirections(booking, viewer._id as string, now())) {
      return { booking, reason: 'booking-not-confirmed' };
    }
    return { booking, reason: 'confirmed-viewing' };
  }

  // No booking named: look for one of the viewer's own live viewings of this
  // listing.
  const bookings = await ctx.db
    .query('viewingBookings')
    .withIndex('by_user', (q) => q.eq('userId', viewer._id))
    .collect();

  const match = bookings
    .filter((booking) => booking.propertyId === propertyId)
    .filter((booking) => isEligibleForExactDirections(booking, viewer._id as string, now()))
    .sort((a, b) => b.scheduledFor - a.scheduledFor)[0];

  if (!match) {
    const anyBooking = bookings.find((booking) => booking.propertyId === propertyId);
    if (!anyBooking) return { reason: 'no-booking' };
    return { booking: anyBooking, reason: 'booking-not-confirmed' };
  }

  return { booking: match, reason: 'confirmed-viewing' };
}

/**
 * Decide what a viewer may be told about a listing's location.
 */
export async function resolveMapAccess(
  ctx: Ctx,
  property: PropertyDoc,
  viewer: Doc<'users'> | null,
  bookingId?: Id<'viewingBookings'>,
  accessCode?: string,
): Promise<MapAccess> {
  // Staff of the agency always see the truth about their own listings.
  if (viewer) {
    const isStaff =
      isPlatformStaff(viewer.role) ||
      (await hasAgencyPermission(ctx, viewer, property.agencyId, 'viewing:manage'));

    if (isStaff) {
      return { precision: 'exact', reason: 'agency-staff' };
    }
  }

  const { booking, reason } = await findEntitlingBooking(
    ctx,
    viewer,
    property._id,
    bookingId,
    accessCode,
  );

  // The pass behind a confirmed viewing must still be usable. An expired pass
  // releases the address exactly as it stops a new booking.
  if (booking && reason === 'confirmed-viewing' && booking.entitlementId) {
    const entitlement = await ctx.db.get(booking.entitlementId);
    if (!entitlement) {
      return { precision: 'approximate', reason: 'pass-expired', booking };
    }

    const usable = isEntitlementUsable(
      {
        status: entitlement.status,
        expiresAt: entitlement.expiresAt,
        creditsTotal: entitlement.creditsTotal,
        creditsReserved: entitlement.creditsReserved,
        creditsConsumed: entitlement.creditsConsumed,
      },
      now(),
    );

    if (!usable.allowed) {
      return { precision: 'approximate', reason: 'pass-expired', booking };
    }
  }

  // The money has to have arrived. A booking is written before the payment
  // moves, so a paid viewing whose payment is still in flight is not a paid
  // viewing — and the address stays behind the gate until the money settles.
  if (booking && reason === 'confirmed-viewing') {
    const paymentState = await viewingPaymentState(ctx, booking);

    if (paymentState === 'unpaid') {
      return { precision: 'approximate', reason: 'payment-pending', booking };
    }
  }

  const precision = resolveLocationPrecision({
    isAgencyStaff: false,
    isOwner: Boolean(booking && reason === 'confirmed-viewing'),
    bookingStatus: booking?.status ?? null,
    hasValidEntitlement: reason === 'confirmed-viewing',
  });

  return { precision, reason, booking };
}

/**
 * The point on the map the viewer is allowed to see.
 */
function resolveMapLocation(property: PropertyDoc, access: MapAccess): MapLocation {
  if (access.precision === 'exact') {
    return {
      latitude: property.latitude!,
      longitude: property.longitude!,
      precision: 'exact',
      address: property.address,
      district: property.district,
    };
  }

  const approximate = approximateCoordinate(
    property.latitude!,
    property.longitude!,
    property._id as string,
    APPROXIMATE_RADIUS_METERS,
  );

  return {
    latitude: approximate.latitude,
    longitude: approximate.longitude,
    precision: 'approximate',
    radiusMeters: approximate.radiusMeters,
    district: property.district,
  };
}

/**
 * The meeting point, held to the same gate as the listing itself.
 */
function resolveMeetingPoint(
  meetingPoint: Doc<'viewingMeetingPoints'> | null,
  access: MapAccess,
): MapLocation | null {
  if (!meetingPoint) return null;

  if (access.precision === 'exact') {
    return {
      latitude: meetingPoint.latitude,
      longitude: meetingPoint.longitude,
      precision: 'exact',
    };
  }

  const approximate = approximateCoordinate(
    meetingPoint.latitude,
    meetingPoint.longitude,
    `${meetingPoint._id}`,
    APPROXIMATE_RADIUS_METERS,
  );

  return {
    latitude: approximate.latitude,
    longitude: approximate.longitude,
    precision: 'approximate',
    radiusMeters: approximate.radiusMeters,
  };
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The map view of a listing.
 *
 * This is what the application renders: the point to put a pin on, the
 * address when the viewer may see it, the meeting point the agent has set,
 * and the links that hand the route to the Google Maps app.
 */
export const getMapLocation = query({
  args: {
    propertyId: v.id('properties'),
    /** The booking the viewer is asking about. */
    bookingId: v.optional(v.id('viewingBookings')),
    /**
     * The reference a customer with no account was given.
     *
     * It stands in for the booking: a customer who paid without signing in has
     * no account to prove themselves with, but they have this.
     */
    accessCode: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<MapLocationResponse> => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    if (property.latitude === undefined || property.longitude === undefined) {
      return {
        available: false,
        precision: 'approximate',
        reason: 'no-coordinates',
        location: null,
        address: null,
        district: property.district,
        city: property.city ?? null,
        title: property.title,
        meetingPoint: null,
        navigation: null,
        directionsUrl: null,
      };
    }

    const viewer = await getOptionalUser(ctx, args.token);
    const access = await resolveMapAccess(ctx, property, viewer, args.bookingId, args.accessCode);

    const location = resolveMapLocation(property, access);

    const meetingPointDoc = await ctx.db
      .query('viewingMeetingPoints')
      .withIndex('by_property', (q) => q.eq('propertyId', property._id))
      .first();

    const meetingPoint = resolveMeetingPoint(meetingPointDoc, access);

    return {
      available: true as const,
      precision: access.precision,
      reason: access.reason,
      location,
      address: location.precision === 'exact' ? (property.address ?? null) : null,
      district: property.district,
      city: property.city ?? null,
      title: property.title,
      meetingPoint: meetingPoint
        ? {
            ...meetingPoint,
            label: meetingPointDoc!.label,
            instructions:
              access.precision === 'exact' ? (meetingPointDoc!.instructions ?? null) : null,
          }
        : null,
      navigation: {
        deepLink: navigationHandoffUrl(location).deepLink,
        webUrl: navigationHandoffUrl(location).webUrl,
      },
      directionsUrl: directionsUrl(
        { latitude: location.latitude, longitude: location.longitude },
        { latitude: location.latitude, longitude: location.longitude },
      ),
    };
  },
});

/**
 * The route from the customer to the viewing.
 *
 * The route is computed on the server, with the secret key, because the
 * destination is the thing being protected. A viewer who is not entitled to
 * the exact address is routed to the approximate point instead â€” the same
 * journey, with the last four hundred metres of it withheld.
 */
export const resolveDirectionsContextRef = makeFunctionReference<'query'>(
  'maps:resolveDirectionsContext',
);

/**
 * Resolve the protected destination coordinates and access level for
 * `getDirections` inside a pure database query.
 */
export const resolveDirectionsContext = internalQuery({
  args: {
    propertyId: v.id('properties'),
    bookingId: v.optional(v.id('viewingBookings')),
    accessCode: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    if (property.latitude === undefined || property.longitude === undefined) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That property does not have a location on the map yet.',
      });
    }

    const viewer = await getOptionalUser(ctx, args.token);
    const access = await resolveMapAccess(ctx, property, viewer, args.bookingId, args.accessCode);
    const location = resolveMapLocation(property, access);

    return {
      location,
      precision: access.precision,
      reason: access.reason,
    };
  },
});

export const getDirections = action({
  args: {
    propertyId: v.id('properties'),
    /** The booking the viewer is asking about. */
    bookingId: v.optional(v.id('viewingBookings')),
    /** The reference a customer with no account was given. */
    accessCode: v.optional(v.string()),
    /** Where the customer starts from. */
    origin: v.object({
      latitude: v.number(),
      longitude: v.number(),
    }),
    /** How the customer wants to travel. */
    mode: v.optional(v.union(v.literal('driving'), v.literal('walking'), v.literal('boda-boda'))),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const context = (await ctx.runQuery(resolveDirectionsContextRef, {
      propertyId: args.propertyId,
      bookingId: args.bookingId,
      accessCode: args.accessCode,
      token: args.token,
    })) as {
      location: { latitude: number; longitude: number; area?: string; address?: string };
      precision: MapLocationPrecision;
      reason: string;
    };

    const apiKey = googleMapsServerKey();
    if (!apiKey) {
      throw new ConvexError({
        code: 'maps-unconfigured',
        message:
          'Turn-by-turn directions are not configured on this deployment. The address is still shown for confirmed viewings.',
      });
    }

    const mode: RouteMode = args.mode ?? 'driving';

    try {
      const route = await fetchDirections({
        origin: args.origin,
        destination: { latitude: context.location.latitude, longitude: context.location.longitude },
        mode,
        apiKey,
      });

      const handoff = navigationHandoffUrl(
        { latitude: context.location.latitude, longitude: context.location.longitude },
        mode,
      );

      return {
        ...route,
        precision: context.precision,
        reason: context.reason,
        destination: context.location,
        navigation: {
          deepLink: handoff.deepLink,
          webUrl: handoff.webUrl,
        },
      };
    } catch (error) {
      throw new ConvexError({
        code: 'maps-unavailable',
        message:
          error instanceof Error
            ? error.message
            : 'The directions service could not be reached. Please try again.',
      });
    }
  },
});

/**
 * The Google Maps link that hands a route to the app on a phone.
 *
 * The deep link opens turn-by-turn navigation where the platform supports it;
 * the web link is the fallback for a browser.
 */
export const getNavigationHandoff = query({
  args: {
    propertyId: v.id('properties'),
    bookingId: v.optional(v.id('viewingBookings')),
    /** The reference a customer with no account was given. */
    accessCode: v.optional(v.string()),
    mode: v.optional(v.union(v.literal('driving'), v.literal('walking'), v.literal('boda-boda'))),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    if (property.latitude === undefined || property.longitude === undefined) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That property does not have a location on the map yet.',
      });
    }

    const viewer = await getOptionalUser(ctx, args.token);
    const access = await resolveMapAccess(ctx, property, viewer, args.bookingId, args.accessCode);
    const location = resolveMapLocation(property, access);
    const mode: RouteMode = args.mode ?? 'driving';

    const handoff = navigationHandoffUrl(
      { latitude: location.latitude, longitude: location.longitude },
      mode,
    );

    return {
      precision: access.precision,
      reason: access.reason,
      ...handoff,
      directionsUrl: directionsUrl(
        { latitude: location.latitude, longitude: location.longitude },
        { latitude: location.latitude, longitude: location.longitude },
        mode,
      ),
    };
  },
});

/**
 * The shape of a meeting point response.
 */
export interface MapMeetingPointResponse {
  available: boolean;
  precision: MapLocationPrecision;
  reason: MapAccessReason;
  meetingPoint: (MapLocation & { label: string; instructions: string | null }) | null;
}

/**
 * The meeting point an agent has set for a listing.
 *
 * A meeting point is where the customer is asked to wait when they are not
 * cleared for the address, so it is held to the same gate.
 */
export const getMeetingPoint = query({
  args: {
    propertyId: v.id('properties'),
    bookingId: v.optional(v.id('viewingBookings')),
    /** The reference a customer with no account was given. */
    accessCode: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<MapMeetingPointResponse> => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    const meetingPoint = await ctx.db
      .query('viewingMeetingPoints')
      .withIndex('by_property', (q) => q.eq('propertyId', property._id))
      .first();

    if (!meetingPoint) {
      return {
        available: false,
        precision: 'approximate',
        reason: 'no-booking',
        meetingPoint: null,
      };
    }

    const viewer = await getOptionalUser(ctx, args.token);
    const access = await resolveMapAccess(ctx, property, viewer, args.bookingId, args.accessCode);
    const resolved = resolveMeetingPoint(meetingPoint, access);

    return {
      available: true,
      precision: access.precision,
      reason: access.reason,
      meetingPoint: resolved
        ? {
            ...resolved,
            label: meetingPoint.label,
            instructions: access.precision === 'exact' ? (meetingPoint.instructions ?? null) : null,
          }
        : null,
    };
  },
});

/**
 * Check that the caller may see the exact location of a listing.
 *
 * Used by the backend's own screens and by the test suite to assert that the
 * gate holds, without having to parse a whole map response.
 */
export const checkMapAccess = query({
  args: {
    propertyId: v.id('properties'),
    bookingId: v.optional(v.id('viewingBookings')),
    /** The reference a customer with no account was given. */
    accessCode: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That property does not exist.' });
    }

    const viewer = await getOptionalUser(ctx, args.token);
    const access = await resolveMapAccess(ctx, property, viewer, args.bookingId, args.accessCode);

    return {
      precision: access.precision,
      reason: access.reason,
      isExact: access.precision === 'exact',
    };
  },
});
