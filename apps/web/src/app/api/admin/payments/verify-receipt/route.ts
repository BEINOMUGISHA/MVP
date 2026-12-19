import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

/** Admin-only receipt check. The backend enforces the audit:read permission. */
export async function GET(request: Request) {
  if (!isConvexConfigured()) return unavailable('Receipt verification is unavailable.');
  const receiptNumber = new URL(request.url).searchParams.get('receiptNumber')?.trim();
  if (!receiptNumber)
    return NextResponse.json({ error: 'A receipt number is required.' }, { status: 400 });
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in as an administrator.' }, { status: 401 });
  try {
    const result = await convexQuery('payments:verifyPaymentReceipt', { receiptNumber }, token);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Receipt verification failed.' },
      { status: 403 },
    );
  }
}
