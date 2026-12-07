import { NextResponse } from 'next/server';
import { z } from 'zod';

import { cancelSubscriptionSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Cancel the agency's subscription.
 *
 * The agency may choose to stop at the end of the period it has paid for, or
 * to stop at once. Either way nothing is deleted — the agency's records stay
 * exactly where they are.
 *
 * The default below is the one the route has always applied: an agency that
 * does not say when it wants to stop waits for the period it has paid for.
 */
const cancelBodySchema = cancelSubscriptionSchema.extend({
  atPeriodEnd: z.boolean().default(true),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, cancelBodySchema);

  if (!body.ok) return body.response;

  const { agencyId, atPeriodEnd, reason } = body.data;

  try {
    const id = await mutateSubscription<string>('subscriptions:cancel', {
      input: {
        agencyId,
        atPeriodEnd,
        reason,
      },
    });

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    const status = error instanceof SubscriptionWriteError ? error.status : 400;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The subscription could not be cancelled. Please try again.',
      },
      { status },
    );
  }
}
