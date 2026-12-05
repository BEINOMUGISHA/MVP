import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/** The body of a settlement-recording request. */
const settlementSchema = z.object({
  reference: z.string().trim().min(4, 'The payment reference is too short').max(120),
  amount: z.number().int().positive('Enter a valid amount').max(50_000_000_000),
  currency: z.enum(['UGX', 'USD', 'EUR', 'GBP', 'KES', 'TZS']).optional(),
  providerReference: z.string().trim().max(200).optional(),
  settledAt: z.number().int().nonnegative().optional(),
});

/**
 * Record a settlement by hand.
 *
 * This is how a bank transfer is confirmed and how a statement line the
 * platform has not seen before enters the reconciliation. The line is matched
 * to a payment by its reference; a line that matches nothing is still
 * recorded, and the dashboard shows it as money the platform cannot place.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, settlementSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Payments cannot be reconciled on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const result = await convexMutation<{
      settlementId: string;
      reference: string;
      matched: boolean;
    }>('paymentReconciliation:recordSettlement', { input: body.data }, token);

    return NextResponse.json({ ...result, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The settlement could not be recorded.',
      },
      { status: 400 },
    );
  }
}
