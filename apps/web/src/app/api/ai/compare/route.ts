import { NextResponse } from 'next/server';
import { z } from 'zod';

import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

const compareSchema = z.object({
  propertyIds: z.array(z.string().trim().min(1)).min(2).max(3),
});

/**
 * Compare two or three listings.
 *
 * The comparison is made from the listings themselves. It says where they
 * differ and where they agree, and it does not recommend — a recommendation
 * depends on what the customer values, which the listings do not know.
 */
export async function POST(request: Request) {
  const body = await compareSchema.safeParse(await request.json().catch(() => null));

  if (!body.success) {
    return NextResponse.json(
      { error: 'Choose two or three listings to compare.' },
      { status: 400 },
    );
  }

  if (!isConvexConfigured()) {
    return NextResponse.json(
      { error: 'The assistant is not available on this deployment yet.' },
      { status: 503 },
    );
  }

  const token = await getSessionToken();

  try {
    const comparison = await convexQuery<{ answer: string; results: unknown[] }>(
      'ai/assistant:compareListings',
      { propertyIds: body.data.propertyIds },
      token,
    );

    return NextResponse.json(comparison);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The listings could not be compared.',
      },
      { status: 400 },
    );
  }
}
