import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';
import type { ViewingSlotDay } from '@/lib/data/types';

/**
 * The slots an agent offers on a date.
 *
 * The list comes from the backend, because the backend is what knows which
 * slots another booking already holds. The customer is never offered a slot
 * that is taken.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);

  const propertyId = url.searchParams.get('propertyId');
  const date = url.searchParams.get('date');

  if (!propertyId || !date) {
    return NextResponse.json({ error: 'A property and a date are required.' }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be booked on this deployment yet.');
  }

  try {
    const day = await convexQuery<ViewingSlotDay>('viewings:listAvailableSlots', {
      propertyId,
      date,
    });

    return NextResponse.json({ ok: true, slots: day?.slots ?? [] });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The slots could not be loaded. Please try again.',
      },
      { status: 400 },
    );
  }
}
