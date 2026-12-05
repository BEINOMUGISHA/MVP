import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Confirm that a payment has settled.
 *
 * This is the only route that issues credits, and the backend guards it: the
 * caller must have `viewing:manage` in the agency that sold the pass, and a
 * payment that has already been settled issues nothing further.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  if (!isConvexConfigured()) {
    return unavailable('Payments cannot be confirmed on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const result = await convexMutation<{
      entitlementId: string;
      credits: number;
      alreadyIssued: boolean;
    }>('passPayments:verifyPayment', { paymentId: id }, token);

    return NextResponse.json({ ...result, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The payment could not be confirmed. Please try again.',
      },
      { status: 400 },
    );
  }
}
