import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const reviewSchema = z.object({
  propertyId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, reviewSchema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) return unavailable('Property reviews are unavailable right now.');

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to submit a property review.' }, { status: 401 });
  }

  try {
    const result = await convexMutation<{ reviewId: string }>(
      'trust:submitPropertyReview',
      body.data,
      token,
    );
    return NextResponse.json({ ok: true, reviewId: result.reviewId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The review could not be submitted.' },
      { status: 400 },
    );
  }
}
