import { NextResponse } from 'next/server';

import { updatePropertySchema } from '@webinfo-net/validation';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Edit a listing, and move it through its lifecycle.
 *
 * `PATCH` edits the listing. `POST` changes what the listing is doing —
 * publishing it, withdrawing it, archiving it — which is a different decision
 * and a different permission.
 */

/** Edit the listing. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { input?: unknown };

  const parsed = updatePropertySchema.safeParse({ ...(body.input ?? {}), propertyId: id });

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Please check the listing and try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable(
      'Listings cannot be edited on this deployment yet. The sample listings are read-only.',
    );
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    await convexMutation<string>(
      'properties:updateProperty',
      { propertyId: id, input: parsed.data },
      token,
    );

    return NextResponse.json({ ok: true });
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

/** Change what the listing is doing. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { action?: string; status?: string };

  const action = body.action ?? 'status';

  if (!isConvexConfigured()) {
    return unavailable(
      'Listings cannot be changed on this deployment yet. The sample listings are read-only.',
    );
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    if (action === 'archive') {
      await convexMutation<string>('properties:archiveProperty', { propertyId: id }, token);
      return NextResponse.json({ ok: true });
    }

    if (action === 'restore') {
      await convexMutation<string>('properties:restoreProperty', { propertyId: id }, token);
      return NextResponse.json({ ok: true });
    }

    if (action === 'verify') {
      await convexMutation<string>(
        'properties:setPropertyVerification',
        { propertyId: id, isVerified: body.status === 'verified' },
        token,
      );
      return NextResponse.json({ ok: true });
    }

    if (action === 'status' && typeof body.status === 'string') {
      await convexMutation<string>(
        'properties:changePropertyStatus',
        { propertyId: id, status: body.status },
        token,
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'That action is not supported.' }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The listing could not be changed. Please try again.',
      },
      { status: 400 },
    );
  }
}
