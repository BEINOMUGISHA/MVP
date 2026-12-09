import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * The link that hands the route to Google Maps.
 *
 * This is the last click of the journey: the customer has paid, the address
 * is known to them, and one tap opens turn-by-turn navigation on their phone.
 *
 * The destination is worked out on the server, because the exact address is
 * the thing being protected. A customer who is not entitled to it is handed the
 * approximate point instead, and never learns that it was approximate.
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
    return unavailable('Directions are not available on this deployment yet.');
  }

  const token = await getSessionToken();

  const mode = url.searchParams.get('mode') ?? undefined;

  try {
    const handoff = await convexQuery<{
      deepLink?: string;
      webUrl?: string;
      navigation?: { deepLink: string; webUrl: string };
      directionsUrl: string | null;
      precision?: string;
      reason?: string;
    }>('maps:getNavigationHandoff', { propertyId, bookingId, accessCode, mode }, token);

    const navigation =
      handoff.navigation ??
      (handoff.deepLink || handoff.webUrl
        ? {
            deepLink: handoff.deepLink ?? handoff.webUrl ?? '',
            webUrl: handoff.webUrl ?? handoff.deepLink ?? '',
          }
        : null);

    return NextResponse.json({ ok: true, navigation, ...handoff });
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
