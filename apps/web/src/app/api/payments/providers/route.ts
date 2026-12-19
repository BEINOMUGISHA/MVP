import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

export const dynamic = 'force-dynamic';

/** Return only payment methods that the connected deployment can actually take. */
export async function GET() {
  if (!isConvexConfigured()) {
    return unavailable('Payment methods are not available on this deployment yet.');
  }

  try {
    const result = await convexQuery<{
      providers: Array<{ key: string; label: string; available: boolean }>;
    }>('payments:listPaymentProviders');

    return NextResponse.json(
      { providers: result.providers.filter((provider) => provider.available) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Payment methods could not be loaded.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
