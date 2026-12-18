import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const schema = z.object({
  contentType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(5 * 1024 * 1024),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, schema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) {
    return NextResponse.json({ error: 'Photo uploads are not available yet.' }, { status: 503 });
  }

  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in to change your photo.' }, { status: 401 });

  try {
    const result = await convexMutation<{ uploadUrl: string }>(
      'users:createAvatarUploadUrl',
      body.data,
      token,
    );
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The photo upload could not be started.' },
      { status: 400 },
    );
  }
}
