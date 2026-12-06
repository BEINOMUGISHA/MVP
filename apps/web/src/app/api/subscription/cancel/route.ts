import { NextResponse } from 'next/server';

import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Cancel the agency's subscription.
 *
 * The agency may choose to stop at the end of the period it has paid for, or
 * to stop at once. Either way nothing is deleted — the agency's records stay
 * exactly where they are.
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
    atPeriodEnd?: boolean;
    reason?: string;
  };

  if (!body.agencyId) {
    return NextResponse.json({ error: 'An agency is required.' }, { status: 400 });
  }

  try {
    const id = await mutateSubscription<string>('subscriptions:cancel', {
      input: {
        agencyId: body.agencyId,
        atPeriodEnd: body.atPeriodEnd ?? true,
        reason: body.reason,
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
