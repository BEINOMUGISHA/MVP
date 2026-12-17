import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

/** Read the system-issued receipt for a payment the caller may access. */
export async function GET(request: Request) {
  if (!isConvexConfigured())
    return unavailable('Receipts are not available on this deployment yet.');

  const reference = new URL(request.url).searchParams.get('reference')?.trim();
  if (!reference)
    return NextResponse.json({ error: 'A payment reference is required.' }, { status: 400 });

  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in to view this receipt.' }, { status: 401 });

  try {
    const receipt = await convexQuery('payments:getPaymentReceipt', { reference }, token);
    return NextResponse.json({ ok: true, receipt });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The receipt could not be loaded.' },
      { status: 404 },
    );
  }
}
