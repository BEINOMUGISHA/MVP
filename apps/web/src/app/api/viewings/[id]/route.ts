import { NextResponse } from 'next/server';

import { moveViewingSchema } from '@webinfo-net/validation';

import { unavailable } from '@/lib/api/body';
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

  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as {
    action?: string;
    scheduledFor?: number;
    slotEnd?: number;
    slot?: string;
    reason?: string;
  };

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be changed on this deployment yet.');
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    if (body.action === 'acknowledge') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:acknowledgeViewing',
        { bookingId: id },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.action === 'cancel') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:cancelBooking',
        { input: { bookingId: id, reason: body.reason } },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.action === 'reschedule') {
      const parsed = moveViewingSchema.safeParse({
        bookingId: id,
        scheduledFor: body.scheduledFor,
        slotEnd: body.slotEnd,
        slot: body.slot ?? 'afternoon',
        reason: body.reason,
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
    }

    return NextResponse.json({ error: 'That action is not supported.' }, { status: 400 });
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
