import { NextResponse } from 'next/server';

import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const requestSchema = z.object({ reference: z.string().trim().min(8).max(120) });

/** Confirm a viewing payment through the signed provider sandbox callback. */
export async function POST(request: Request) {
  const body = await readJsonBody(request, requestSchema);
  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Sandbox payment confirmation is not available on this deployment.');
  }

  try {
    const result = await convexMutation<{ accepted: boolean; status: string }>(
      'viewingPayments:simulateSandboxViewingPayment',
      body.data,
    );
    return NextResponse.json({ ...result, ok: true });
  } catch {
    return NextResponse.json(
      { error: 'The sandbox payment could not be confirmed. Please try again.' },
      { status: 400 },
    );
  }
}
