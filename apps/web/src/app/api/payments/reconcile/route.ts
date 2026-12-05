import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/** The body of a sign-off request. */
const reconcileSchema = z.object({
  reference: z.string().trim().min(4, 'The payment reference is too short').max(120),
});

/**
 * Sign a payment off.
 *
 * Signing off says "I have seen this payment in the provider's books and it
 * matches". It is a platform operation, and the backend refuses anybody who
 * is not platform staff — the route only carries the signed-in session.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, reconcileSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Payments cannot be reconciled on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const result = await convexMutation<{ reference: string; reconciled: boolean }>(
      'paymentReconciliation:markReconciled',
      { reference: body.data.reference },
      token,
    );

    return NextResponse.json({ ...result, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The payment could not be signed off.',
      },
      { status: 400 },
    );
  }
}
