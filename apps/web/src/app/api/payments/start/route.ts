import { NextResponse } from 'next/server';
import { z } from 'zod';

import { CURRENCIES } from '@webinfo-net/shared';
import { initiatePaymentSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexAction, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Start a payment.
 *
 * This is the only way money enters the platform. The client says what it
 * wants to pay for and how it wants to pay; the **server** says how much that
 * is, and the client's own amount is ignored for everything the platform can
 * price for itself — a pass, a bill, a subscription. Only an authorised
 * transaction, which the platform has no record of, is priced by the client,
 * and even that needs the agency permission that allows an agency to take
 * money at all.
 *
 * What comes back is the payment and the instruction the payer must follow:
 * a number to dial, a checkout to go to, or the details of a transfer. The
 * payer follows it on their own phone — the money never leaves the app's
 * world, and the platform learns that it arrived from the provider rather
 * than from anybody's word.
 */
const startPaymentSchema = initiatePaymentSchema.extend({
  /** Uganda is the only country the platform operates in, so the default holds. */
  currency: z.enum(CURRENCIES).default('UGX'),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, startPaymentSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Payments cannot be taken on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const payment = await convexAction<unknown>(
      'payments:initiatePayment',
      { input: body.data },
      token,
    );

    return NextResponse.json({ ok: true, payment });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The payment could not be started. Please try again.',
      },
      { status: 400 },
    );
  }
}
