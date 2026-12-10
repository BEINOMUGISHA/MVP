import { NextResponse } from 'next/server';

import { moveViewingSchema, viewingActionRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import type { ViewingBooking } from '@/lib/data/types';

/**
 * What a customer does with their own viewing.
 *
 * Three things: acknowledge the appointment, move it, or cancel it. The
 * backend checks that the caller is the customer who booked it — and that the
 * move is to a slot nobody else holds.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  // The body is checked before the deployment is consulted, and before the
  // session is read, so a request that names an action nobody supports is
  // answered as a mistake in the request rather than as an outage.
  const body = await readJsonBody(request, viewingActionRequestSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be changed on this deployment yet.');
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    if (body.data.action === 'acknowledge') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:acknowledgeViewing',
        { bookingId: id },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.data.action === 'cancel') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:cancelBooking',
        { input: { bookingId: id, reason: body.data.reason } },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    const parsed = moveViewingSchema.safeParse({
      bookingId: id,
      scheduledFor: body.data.scheduledFor,
      slotEnd: body.data.slotEnd,
      slot: body.data.slot ?? 'afternoon',
      reason: body.data.reason,
    });

    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? 'Please choose another time.';
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const booking = await convexMutation<ViewingBooking>(
      'viewings:moveViewing',
      { input: parsed.data },
      token,
    );
    return NextResponse.json({ ok: true, booking });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The viewing could not be changed. Please try again.',
      },
      { status: 400 },
    );
  }
}
