import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * The provider's webhook.
 *
 * A payment provider posts here when a payment settles. The route does three
 * things, in this order:
 *
 *  1. it reads the body **as text**, untouched, because the signature covers
 *     the bytes and a re-serialised object is different bytes;
 *  2. it hands those bytes and the headers to the backend;
 *  3. the backend checks the provider's signature and decides what the
 *     notification means.
 *
 * The route itself trusts nothing. A caller can post anything it likes to this
 * URL: unless the body carries a signature made with the provider's secret,
 * the backend refuses it and records the attempt. That is why the check lives
 * in the backend rather than here — a route on the web server is one more
 * thing that could be got wrong, and the rule should be in one place.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;

  // The body is read as text on purpose. See the note above.
  const rawBody = await request.text();

  const headers: Record<string, string> = {};
  request.headers.forEach((value, name) => {
    headers[name.toLowerCase()] = value;
  });

  if (!isConvexConfigured()) {
    return unavailable('Payments cannot be confirmed on this deployment yet.');
  }

  try {
    const result = await convexMutation<{
      accepted: boolean;
      duplicate: boolean;
      reference: string;
      status: string;
      reason?: string;
    }>('payments:handleProviderCallback', { provider, rawBody, headers });

    // A provider that sent a notification the platform cannot use is told so
    // with a 400 rather than a 200, because a 200 would stop it retrying a
    // notification that was never going to be understood.
    if (!result.accepted && result.reason === 'unknown-payment') {
      return NextResponse.json(
        { error: 'That payment is not known to this platform.' },
        { status: 404 },
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The notification could not be accepted.',
      },
      { status: 400 },
    );
  }
}
