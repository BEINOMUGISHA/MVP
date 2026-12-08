import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';
import type { MapLocation } from '@/lib/data/types';

/**
 * The map view of a listing.
 *
 * The point that comes back is the one the viewer is allowed to see: the
 * exact location for the people entitled to it, and an approximate point for
 * everybody else. The decision is made on the server, before the coordinate
 * is written into the response, so there is nothing on this side to get
 * wrong.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);

  const propertyId = url.searchParams.get('propertyId');
  const bookingId = url.searchParams.get('bookingId') ?? undefined;
  /**
   * The reference a customer with no account was given.
   *
   * It stands in for the booking: a customer who paid without signing in has
   * no account to prove themselves with, but they have this.
   */
  const accessCode = url.searchParams.get('accessCode') ?? undefined;

  if (!propertyId) {
    return NextResponse.json({ error: 'A property is required.' }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable('The map is not available on this deployment yet.');
  }

  const token = await getSessionToken();

  try {
    const location = await convexQuery<MapLocation>(
      'maps:getMapLocation',
      { propertyId, bookingId, accessCode },
      token,
    );

    return NextResponse.json({ ok: true, location });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'The map could not be loaded. Please try again.',
      },
      { status: 400 },
    );
  }
}
