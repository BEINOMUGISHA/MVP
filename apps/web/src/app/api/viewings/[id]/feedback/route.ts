import { NextResponse } from 'next/server';

import { viewingFeedbackSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Leave feedback on a viewing that has happened.
 *
 * The backend checks that the caller is the customer who booked the viewing,
 * that the viewing was completed, and that no feedback has been left on it
 * already.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const body = await readJsonBody(request, viewingFeedbackSchema.omit({ bookingId: true }));

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Feedback cannot be left on this deployment yet.');
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to leave feedback.' }, { status: 401 });
  }

  try {
    const feedback = await convexMutation<{ id: string; rating: number }>(
      'viewings:submitViewingFeedback',
      { input: { ...body.data, bookingId: id } },
      token,
    );

    return NextResponse.json({ ok: true, feedback });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'The feedback was not saved. Please try again.',
      },
      { status: 400 },
    );
  }
}
