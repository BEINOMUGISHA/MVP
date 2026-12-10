import { NextResponse } from 'next/server';

import { clientAddress } from '@/lib/api/client-address';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Record that a visitor opened a listing.
 *
 * Two things happen: the public view counter goes up, and — for a signed-in
 * visitor — the listing joins their recently-viewed history.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  if (!isConvexConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const token = await getSessionToken();

  try {
    await convexMutation<string>('properties:recordPropertyView', {
      propertyId: id,
      ipAddress: clientAddress(request),
    });
  } catch {
    // The counter is a nicety; a failure must not interrupt the page.
  }

  if (token) {
    try {
      await convexMutation<string>('activity:recordPropertyViewed', { propertyId: id }, token);
    } catch {
      // The history is a nicety too.
    }
  }

  return NextResponse.json({ ok: true });
}
