import { NextResponse } from 'next/server';

import { startViewingSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Arrange a viewing, and pay for it where the listing charges a fee.
 *
 * This is the whole of the customer's journey in one request, and it works
 * without an account: a visitor who has never signed in gets a reference code
 * instead, and the code is what they show at the gate and what unlocks the
 * directions.
 *
 * The amount is never taken from the request. The backend reads the fee from
 * the listing, so a customer cannot ask for a cheaper appointment than the one
 * that is on offer.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, startViewingSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be booked on this deployment yet.');
  }

  const token = await getSessionToken();

  try {
    const journey = await convexMutation('viewingPayments:startViewing', {
      input: body.data,
      token,
    });

    return NextResponse.json({ ok: true, journey });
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
