import { NextResponse } from 'next/server';
import { z } from 'zod';

import { CURRENCIES } from '@webinfo-net/shared';
import { recordSubscriptionPaymentSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { mutateSubscription, SubscriptionWriteError } from '@/lib/server/subscription-mutations';

/**
 * Record a payment against the subscription.
 *
 * The payment starts life as pending. It does not settle the invoice until
 * the provider's own confirmation arrives — a reference the agency typed in is
 * a claim, not a fact.
 *
 * The amount is checked to be a whole number of shillings, because that is
 * what the backend will store. The three defaults below are the ones the
 * route has always applied: an amount in shillings, a payment recorded by
 * hand, and a bank transfer unless the agency says otherwise.
 */
const paymentBodySchema = recordSubscriptionPaymentSchema.extend({
  currency: z.enum(CURRENCIES).default('UGX'),
  provider: z.string().trim().min(2).max(40).default('manual'),
  method: z.enum(['mobile-money', 'bank-transfer', 'card', 'manual']).default('bank-transfer'),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, paymentBodySchema);

  if (!body.ok) return body.response;

  const { agencyId, invoiceId, amount, currency, provider, providerReference, method } = body.data;

  try {
    const id = await mutateSubscription<string>('subscriptions:recordPayment', {
      input: {
        agencyId,
        invoiceId,
        amount,
        currency,
        provider,
        providerReference,
        method,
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
