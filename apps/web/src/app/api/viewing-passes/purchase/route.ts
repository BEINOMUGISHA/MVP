import { NextResponse } from 'next/server';

import { purchasePassSchema } from '@webinfo-net/validation';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Buy a multi-property viewing pass.
 *
 * This records the payment and nothing else. **No credits are issued here.**
 *
 * Credits are issued when the payment is *verified* — that is the whole point
 * of the design, and it is why a purchase that never settles leaves the
 * customer with no credits to spend. The payment reference the client sends is
 * the idempotency key: buying twice with the same reference records one
 * payment, not two.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);

  const parsed = purchasePassSchema.safeParse(body);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Please check the details and try again.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return unavailable('Viewing passes cannot be bought on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const payment = await convexMutation<{
      id: string;
      paymentReference: string;
      status: string;
      amount: number;
      currency: string;
    }>('passPayments:purchasePass', { input: parsed.data }, token);

    return NextResponse.json({ payment, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The payment could not be recorded. Please try again.',
      },
      { status: 400 },
    );
  }
}
