import { NextResponse } from 'next/server';

import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Subscribe the agency to a plan.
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
  };

  if (!body.agencyId || !body.planCode) {
    return NextResponse.json({ error: 'An agency and a plan are required.' }, { status: 400 });
  }

  try {
    const id = await mutateSubscription<string>('subscriptions:register', {
      input: {
        agencyId: body.agencyId,
        planCode: body.planCode,
        billingCycle: body.billingCycle ?? 'monthly',
        startTrial: body.startTrial ?? false,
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
