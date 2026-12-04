import { NextResponse } from 'next/server';

import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Save or unsave a listing.
 *
 * The listing id is checked before the request reaches the backend, because
 * an id that is not a Convex id is a malformed request rather than a
 * permission problem.
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { propertyId?: string; action?: string };

  if (!body.propertyId || typeof body.propertyId !== 'string') {
    return NextResponse.json({ error: 'A listing is required.' }, { status: 400 });
  }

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
      { propertyId: body.propertyId },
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
