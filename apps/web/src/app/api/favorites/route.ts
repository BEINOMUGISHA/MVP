import { NextResponse } from 'next/server';
import { z } from 'zod';

import { toggleFavoriteSchema } from '@webinfo-net/validation';

import { getSessionToken } from '@/lib/auth/session';
import { readJsonBody } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Save or unsave a listing.
 *
 * The listing id is checked before the request reaches the backend, because
 * an id that is not a Convex id is a malformed request rather than a
 * permission problem.
 *
 * The `action` the client sends is accepted for the sake of the caller but
 * does not decide anything: the backend toggles, so saving a listing that is
 * already saved takes it off the list. The client is told which happened in
 * the answer.
 */
const favoriteBodySchema = toggleFavoriteSchema.extend({
  action: z.enum(['save', 'remove']).optional(),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, favoriteBodySchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return NextResponse.json(
      { error: 'Saving is not available on this deployment yet.' },
      { status: 503 },
    );
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to save properties.' }, { status: 401 });
  }

  try {
    const result = await convexMutation<{ isFavorite: boolean; favoriteCount: number }>(
      'favorites:toggleFavorite',
      { propertyId: body.data.propertyId },
      token,
    );

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The listing could not be saved. Please try again.',
      },
      { status: 400 },
    );
  }
}
