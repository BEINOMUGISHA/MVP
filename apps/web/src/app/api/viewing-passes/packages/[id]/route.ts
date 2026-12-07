import { NextResponse } from 'next/server';

import { viewingPackagePatchSchema } from '@webinfo-net/validation';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Change a viewing pass package, or take it off sale.
 *
 * The change is validated by the same schema that created the package, so a
 * package can never be edited into a state the form would not have allowed.
 */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { input?: unknown; action?: 'publish' | 'retire' };

  // Publishing and retiring are actions rather than edits, so they are
  // handled separately from the configuration.
  if (body.action === 'publish' || body.action === 'retire') {
    if (!isConvexConfigured()) {
      return unavailable('Viewing pass packages cannot be changed on this deployment yet.');
    }

    const token = await getSessionToken();

    if (!token) {
      return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
    }

    try {
      await convexMutation<string>(
        'viewingPackages:setPackageState',
        {
          packageId: id,
          isActive: body.action === 'publish',
          isPublished: body.action === 'publish',
        },
        token,
      );

      return NextResponse.json({ ok: true });
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error
              ? error.message
              : 'The package could not be changed. Please try again.',
        },
        { status: 400 },
      );
    }
  }

  const parsed = viewingPackagePatchSchema.safeParse(body.input);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Please check the package and try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable('Viewing pass packages cannot be changed on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    await convexMutation<string>(
      'viewingPackages:updatePackage',
      { packageId: id, input: parsed.data },
      token,
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The package could not be changed. Please try again.',
      },
      { status: 400 },
    );
  }
}
