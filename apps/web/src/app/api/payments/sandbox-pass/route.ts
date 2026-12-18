import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const requestSchema = z.object({
  reference: z.string().trim().min(4).max(120),
});

/** Complete an owned viewing-pass payment through the backend sandbox callback. */
export async function POST(request: Request) {
  const body = await readJsonBody(request, requestSchema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured())
    return unavailable('Sandbox payments are not available on this deployment yet.');

  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  try {
    const result = await convexMutation<{ accepted: boolean; status: string }>(
      'payments:simulateSandboxPassPayment',
      body.data,
      token,
    );
    return NextResponse.json({ ...result, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The test payment could not be completed.',
      },
      { status: 400 },
    );
  }
}
