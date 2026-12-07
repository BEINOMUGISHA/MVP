import { NextResponse } from 'next/server';
import { z } from 'zod';

import { billingCycleSchema, registerSubscriptionSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Subscribe the agency to a plan.
 *
 * The body is checked against the same schema the backend checks it with, so a
 * plan code that is not a plan code, or a billing cycle that is neither
 * monthly nor annual, is refused here rather than half way through a
 * subscription.
 *
 * The two defaults below are the ones the route has always applied: an agency
 * that does not say how it wants to pay pays monthly, and an agency that does
 * not ask for a trial does not get one.
 */
const registerBodySchema = registerSubscriptionSchema.extend({
  billingCycle: billingCycleSchema.default('monthly'),
  startTrial: z.boolean().default(false),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, registerBodySchema);

  if (!body.ok) return body.response;

  const { agencyId, planCode, billingCycle, startTrial } = body.data;

  try {
    const id = await mutateSubscription<string>('subscriptions:register', {
      input: {
        agencyId,
        planCode,
        billingCycle,
        startTrial,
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
            : 'The subscription could not be started. Please try again.',
      },
      { status },
    );
  }
}
