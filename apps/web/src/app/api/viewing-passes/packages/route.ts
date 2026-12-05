import { NextResponse } from 'next/server';

import { viewingPackageInputSchema } from '@webinfo-net/validation';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Put a viewing pass package on sale.
 *
 * The route carries the administrator's session, hands the configuration to the
 * backend, and lets the backend decide whether this account may configure
 * packages for that agency. The agency is never taken from the request body
 * alone — the backend checks the membership.
 *
 * The price, the number of credits, the validity period, the agencies and
 * listings the pass reaches and the three policies all arrive as data. Nothing
 * about a package is fixed by the application.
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

  const parsed = viewingPackageInputSchema.safeParse({
    ...(body.input as Record<string, unknown>),
    agencyId: body.agencyId,
  });

  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? 'Please check the package and try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable(
      'Viewing pass packages cannot be configured on this deployment yet.',
    );
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const packageId = await convexMutation<string>(
      'viewingPackages:createPackage',
      { agencyId: body.agencyId, input: parsed.data },
      token,
    );

    return NextResponse.json({ id: packageId, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The package could not be created. Please try again.',
      },
      { status: 400 },
    );
  }
}
