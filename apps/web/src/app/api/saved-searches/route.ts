import { NextResponse } from 'next/server';
import { z } from 'zod';

import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import { readJsonBody, unavailable } from '@/lib/api/body';

const savedSearchSchema = z.object({
  name: z.string().trim().min(1).max(80),
  filters: z.record(z.string(), z.unknown()),
  resultCount: z.number().int().nonnegative().optional(),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, savedSearchSchema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) return unavailable('Saved searches are unavailable right now.');

  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in to save this search.' }, { status: 401 });

  try {
    const id = await convexMutation<string>('activity:saveSearch', body.data, token);
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The search could not be saved.' },
      { status: 400 },
    );
  }
}
