import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const reportSchema = z.object({
  propertyId: z.string().min(1),
  category: z.enum([
    'fraud',
    'duplicate',
    'wrong-location',
    'wrong-price',
    'sold-or-rented',
    'offensive',
    'other',
  ]),
  description: z.string().trim().min(10).max(2000),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, reportSchema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) return unavailable('Listing reports are unavailable right now.');

  const token = await getSessionToken();

  try {
    const result = await convexMutation<{ reportId: string }>(
      'trust:submitListingReport',
      body.data,
      token,
    );
    return NextResponse.json({ ok: true, reportId: result.reportId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The report could not be submitted.' },
      { status: 400 },
    );
  }
}
