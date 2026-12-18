import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const schema = z.object({ storageId: z.string().min(1).nullable() }).strict();

export async function POST(request: Request) {
  const body = await readJsonBody(request, schema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) {
    return NextResponse.json({ error: 'Profile updates are not available yet.' }, { status: 503 });
  }

  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in to change your photo.' }, { status: 401 });

  try {
    const result = await convexMutation<{ avatarUrl: string | null }>(
      'users:setAvatar',
      { storageId: body.data.storageId },
      token,
    );
    return NextResponse.json({ ok: true, avatarUrl: result.avatarUrl });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The profile photo could not be saved.' },
      { status: 400 },
    );
  }
}
