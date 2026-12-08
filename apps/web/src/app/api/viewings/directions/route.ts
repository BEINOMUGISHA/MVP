import { NextResponse } from 'next/server';

import { directionsRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import type { RouteSummary } from '@/lib/data/types';

/**
 * The route to a viewing.
 *
 * The route is worked out on the server, with the secret Google Maps key,
 * because the destination is the thing being protected. A viewer who is not
 * entitled to the exact address is routed to the approximate point instead —
 * the same journey, with the last few hundred metres of it withheld.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, directionsRequestSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Directions are not available on this deployment yet.');
  }

  const token = await getSessionToken();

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

  try {
    const route = await convexMutation<
      RouteSummary & { navigation: { deepLink: string; webUrl: string } }
    >('maps:getDirections', { propertyId, bookingId, accessCode, ...body.data }, token);

    return NextResponse.json({ ok: true, route });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The directions could not be worked out. Please try again.',
      },
      { status: 400 },
    );
  }
}
