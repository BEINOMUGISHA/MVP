import { NextResponse } from 'next/server';

import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Change the agency's plan.
 *
 * One route serves every plan change — subscribing for the first time,
 * upgrading, downgrading — because the backend works out which it is from the
 * two plans' ranks. The client does not get to say.
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as {
    agencyId?: string;
    planCode?: string;
    billingCycle?: 'monthly' | 'annual';
    startTrial?: boolean;
    force?: boolean;
  };

  if (!body.agencyId || !body.planCode) {
    return NextResponse.json({ error: 'An agency and a plan are required.' }, { status: 400 });
  }

  try {
    const result = await mutateSubscription<{ kind: string; effective: string }>(
      'subscriptions:changePlan',
      {
        input: {
          agencyId: body.agencyId,
          planCode: body.planCode,
          billingCycle: body.billingCycle,
          force: body.force,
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
