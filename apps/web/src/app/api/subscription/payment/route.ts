import { NextResponse } from 'next/server';

import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Record a payment against the subscription.
 *
 * The payment starts life as pending. It does not settle the invoice until
 * the provider's own confirmation arrives — a reference the agency typed in is
 * a claim, not a fact.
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
    invoiceId?: string;
    amount?: number;
    currency?: string;
    provider?: string;
    providerReference?: string;
    method?: 'mobile-money' | 'bank-transfer' | 'card' | 'manual';
  };

  if (!body.agencyId || body.amount === undefined || !body.providerReference) {
    return NextResponse.json(
      { error: 'An agency, an amount and a payment reference are required.' },
      { status: 400 },
    );
  }

  try {
    const id = await mutateSubscription<string>('subscriptions:recordPayment', {
      input: {
        agencyId: body.agencyId,
        invoiceId: body.invoiceId,
        amount: body.amount,
        currency: body.currency ?? 'UGX',
        provider: body.provider ?? 'manual',
        providerReference: body.providerReference,
        method: body.method ?? 'bank-transfer',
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
            : 'The payment could not be recorded. Please try again.',
      },
      { status },
    );
  }
}
