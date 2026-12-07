import { NextResponse } from 'next/server';
import { z } from 'zod';

import { idSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Start the next period and bill for it.
 *
 * Only the agency is named: the plan, the cycle and the price are worked out
 * by the backend from the subscription that already exists, so the client
 * cannot bill itself a different price.
 */
const renewBodySchema = z.object({
  agencyId: idSchema,
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, renewBodySchema);

  if (!body.ok) return body.response;

  try {
    const invoiceId = await mutateSubscription<string>('subscriptions:renew', {
      agencyId: body.data.agencyId,
    });

    return NextResponse.json({ ok: true, invoiceId });
  } catch (error) {
    const status = error instanceof SubscriptionWriteError ? error.status : 400;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The renewal could not be started. Please try again.',
      },
      { status },
    );
  }
}
