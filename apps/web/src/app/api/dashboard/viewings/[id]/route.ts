import { NextResponse } from 'next/server';
import { z } from 'zod';

import { addViewingFollowUpSchema, viewingAttendanceSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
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
 *
 * The body is checked against the action it names. The booking itself is in
 * the URL, so the client cannot record the attendance against one viewing
 * and ask about another.
 */
const viewingActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('confirm') }),
  z.object({ action: z.literal('start') }),
  z.object({
    action: z.literal('attendance'),
    ...viewingAttendanceSchema.omit({ bookingId: true }).shape,
  }),
  z.object({
    action: z.literal('follow-up'),
    ...addViewingFollowUpSchema.omit({ bookingId: true }).shape,
  }),
]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const body = await readJsonBody(request, viewingActionSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be changed on this deployment yet.');
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    if (body.data.action === 'confirm') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:confirmViewing',
        { bookingId: id },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.data.action === 'start') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:startViewing',
        { bookingId: id },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    if (body.data.action === 'attendance') {
      const booking = await convexMutation<ViewingBooking>(
        'viewings:recordAttendance',
        { input: { bookingId: id, attended: body.data.attended, note: body.data.note } },
        token,
      );
      return NextResponse.json({ ok: true, booking });
    }

    const followUp = await convexMutation<{ id: string; note: string }>(
      'viewings:addViewingFollowUp',
      { input: { bookingId: id, note: body.data.note, dueAt: body.data.dueAt } },
      token,
    );
    return NextResponse.json({ ok: true, followUp });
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
