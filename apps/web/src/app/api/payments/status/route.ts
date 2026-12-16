import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Where a payment has got to.
 *
 * The payer may ask about their own payment, and so may the agency it is for.
 * Nobody else gets an answer — the backend decides that, not this route.
 *
 * This exists as a route rather than a direct call because the browser
 * sometimes has no session of its own to offer: a customer who paid on their
 * phone and then opened the page on a laptop still needs to be told whether
 * the money arrived.
 */
export async function GET(request: Request) {
  if (!isConvexConfigured()) {
    return unavailable('Payments cannot be taken on this deployment yet.');
  }

  const reference = new URL(request.url).searchParams.get('reference');

  if (!reference) {
    return NextResponse.json({ error: 'Which payment?' }, { status: 400 });
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const status = await convexQuery<{ status: string }>(
      'payments:getPaymentStatus',
      { reference },
      token,
    );

    return NextResponse.json({ ok: true, status });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'The payment could not be checked. Try again.',
      },
      { status: 400 },
    );
  }
}
