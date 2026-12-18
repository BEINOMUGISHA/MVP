import { NextResponse } from 'next/server';

import { viewingAccessSchema } from '@webinfo-net/validation';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Look up a viewing by the reference the customer was given.
 *
 * A customer who paid without signing in has no account to sign into, so the
 * reference is what they have. This is what turns it back into the booking,
 * the receipt and the directions.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);

  const parsed = viewingAccessSchema.safeParse({
    code: url.searchParams.get('code') ?? undefined,
    paymentReference: url.searchParams.get('paymentReference') ?? undefined,
    propertyId: url.searchParams.get('propertyId') ?? undefined,
  });

  if (!parsed.success) {
    const message =
      parsed.error.issues[0]?.message ?? 'Enter the viewing code or payment reference.';

    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable('Viewings cannot be looked up on this deployment yet.');
  }

  const token = await getSessionToken();

  try {
    const journey = await convexQuery('viewingPayments:getViewingAccess', {
      input: parsed.data,
      token,
    });

    return NextResponse.json({ ok: true, journey });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'That reference could not be found. Please check it and try again.',
      },
      { status: 404 },
    );
  }
}
