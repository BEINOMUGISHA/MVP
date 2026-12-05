import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import type { ViewingBooking } from '@/lib/data/types';

/**
 * What an agent does with a viewing.
 *
 * Confirming is the moment the address is released: once the agent agrees,
 * the customer may be given the exact location of the listing and the
 * directions to it. Recording the attendance is the moment the credit is
 * spent.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { action?: string; attended?: boolean; note?: string };

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be changed on this deployment yet.');
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    if (body.action === 'confirm') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:confirmViewing',
        { bookingId: id },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.action === 'start') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:startViewing',
        { bookingId: id },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.action === 'attendance') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:recordAttendance',
        { input: { bookingId: id, attended: body.attended ?? true, note: body.note } },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.action === 'follow-up') {
      const followUp = await convexMutation<{ id: string; note: string }>(
        'viewings:addViewingFollowUp',
        { input: { bookingId: id, note: body.note ?? '' } },
        token,
      );
      return NextResponse.json({ ok: true, followUp });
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
