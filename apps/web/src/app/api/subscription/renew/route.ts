import { NextResponse } from 'next/server';

import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Start the next period and bill for it.
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { agencyId?: string };

  if (!body.agencyId) {
    return NextResponse.json({ error: 'An agency is required.' }, { status: 400 });
  }

  try {
    const invoiceId = await mutateSubscription<string>('subscriptions:renew', {
      agencyId: body.agencyId,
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
