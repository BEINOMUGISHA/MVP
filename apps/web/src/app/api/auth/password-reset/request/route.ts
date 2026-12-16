import { NextResponse } from 'next/server';

import { passwordResetRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexAction, isConvexConfigured } from '@/lib/data/convex-client';

export async function POST(request: Request) {
  const body = await readJsonBody(request, passwordResetRequestSchema);
  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Password recovery is not available on this deployment yet.');
  }

  try {
    await convexAction('auth:requestPasswordResetLink', { input: body.data });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'We could not send a reset link right now. Please try again later.' },
      { status: 502 },
    );
  }
}
