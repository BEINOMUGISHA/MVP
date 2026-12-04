import { NextResponse } from 'next/server';

import { createPropertySchema } from '@webinfo-net/validation';

import { getSessionToken } from '@/lib/auth/session';
import { unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Create a listing.
 *
 * The route authenticates the caller with the session cookie, hands the
 * listing to the backend, and lets the backend decide whether this account
 * may publish into that agency. The agency is never taken from the request
 * body alone — the backend checks the membership.
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { agencyId?: string; input?: unknown };

  if (!body.agencyId) {
    return NextResponse.json({ error: 'An agency is required.' }, { status: 400 });
  }

  const parsed = createPropertySchema.safeParse({ ...(body.input ?? {}), agencyId: body.agencyId });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Please check the listing and try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable(
      'Listings cannot be created on this deployment yet. The sample listings are read-only.',
    );
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const propertyId = await convexMutation<string>(
      'properties:createProperty',
      { agencyId: body.agencyId, input: parsed.data },
      token,
    );

    return NextResponse.json({ id: propertyId, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The listing could not be created. Please try again.',
      },
      { status: 400 },
    );
  }
}
