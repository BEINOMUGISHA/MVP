import { NextResponse } from 'next/server';
import { z } from 'zod';

import { idSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Undo a cancellation.
 *
 * Only the agency is named — the subscription that was cancelled is found by
 * the backend, so the client cannot bring back a different one.
 */
const resumeBodySchema = z.object({
  agencyId: idSchema,
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, resumeBodySchema);

  if (!body.ok) return body.response;

  try {
    const id = await mutateSubscription<string>('subscriptions:resume', {
      agencyId: body.data.agencyId,
    });

    return NextResponse.json({ ok: true, id });
  } catch (error) {
    const status = error instanceof SubscriptionWriteError ? error.status : 400;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The subscription could not be resumed. Please try again.',
      },
      { status },
    );
  }
}
