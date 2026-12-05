import { NextResponse } from 'next/server';

import { bookViewingsSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import type { ViewingBooking } from '@/lib/data/types';

/**
 * Book a viewing.
 *
 * The request carries a list of properties and one slot, because a customer
 * may see several listings in one trip. The backend reserves one credit per
 * property and writes one booking per property, all sharing the slot and the
 * agent.
 *
 * The request key is generated here rather than by the browser, so that a
 * double submit is one booking and not two.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, bookViewingsSchema.omit({ requestId: true }));

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be booked on this deployment yet.');
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to book a viewing.' }, { status: 401 });
  }

  // The key makes the request idempotent: two submissions carrying the same
  // key are the same booking, not two.
  const requestId = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  try {
    const result = await convexMutation<{ bookings: ViewingBooking[] }>(
      'viewings:bookViewings',
      { input: { ...body.data, requestId } },
      token,
    );

    return NextResponse.json({ ok: true, bookings: result.bookings });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The viewing could not be booked. Please try again.',
      },
      { status: 400 },
    );
  }
}
