import { NextResponse } from 'next/server';

import { bookViewingRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Request a viewing pass.
 *
 * This is the public site's key conversion: a visitor arranges to see a
 * property without creating an account, and gets a reference code back.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, bookViewingRequestSchema);

  if (!body.ok) return body.response;

  const { input } = body.data;

  if (!isConvexConfigured()) {
    return unavailable(
      'Viewing passes are not being issued on this deployment yet. Please contact the agency directly.',
    );
  }

  try {
    const result = await convexMutation<{ id: string; code: string; status: string }>(
      'viewingPasses:requestViewingPass',
      { input },
    );

    return NextResponse.json({ ...result, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Your viewing pass could not be requested. Please try again.',
      },
      { status: 400 },
    );
  }
}
