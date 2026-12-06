import { NextResponse } from 'next/server';

import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Undo a cancellation.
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
    const id = await mutateSubscription<string>('subscriptions:resume', {
      agencyId: body.agencyId,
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
