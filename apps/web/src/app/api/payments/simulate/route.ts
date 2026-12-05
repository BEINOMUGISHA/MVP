import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/** The body of a simulation request. */
const simulateSchema = z.object({
  reference: z.string().trim().min(4, 'The payment reference is too short').max(120),
  status: z.enum(['succeeded', 'failed', 'processing', 'cancelled']),
  amount: z.number().int().positive().optional(),
});

/**
 * Simulate a provider callback.
 *
 * This exists so the whole callback path can be exercised on a deployment
 * that has no live credentials. The backend refuses it for a provider that is
 * running live — a live provider's callbacks come from the provider.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, simulateSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Payments cannot be simulated on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const result = await convexMutation<{ accepted: boolean; status: string }>(
      'paymentReconciliation:simulateProviderCallback',
      body.data,
      token,
    );

    return NextResponse.json({ ...result, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The callback could not be simulated.',
      },
      { status: 400 },
    );
  }
}
