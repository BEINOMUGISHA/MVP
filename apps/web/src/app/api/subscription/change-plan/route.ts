import { NextResponse } from 'next/server';

import { changePlanSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Change the agency's plan.
 *
 * One route serves every plan change — subscribing for the first time,
 * upgrading, downgrading — because the backend works out which it is from the
 * two plans' ranks. The client does not get to say.
 *
 * The body is checked against the schema the backend checks it with, so the
 * plan code is known to be a plan code before anything is written.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, changePlanSchema);

  if (!body.ok) return body.response;

  const { agencyId, planCode, billingCycle, force } = body.data;

  try {
    const result = await mutateSubscription<{ kind: string; effective: string }>(
      'subscriptions:changePlan',
      {
        input: {
          agencyId,
          planCode,
          billingCycle,
          force,
        },
      },
    );

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    const status = error instanceof SubscriptionWriteError ? error.status : 400;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The change could not be saved. Please try again.',
      },
      { status },
    );
  }
}
