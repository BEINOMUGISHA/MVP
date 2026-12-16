import { NextResponse } from 'next/server';

import { passwordResetLinkCompleteSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

export async function POST(request: Request) {
  const body = await readJsonBody(request, passwordResetLinkCompleteSchema);
  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Password recovery is not available on this deployment yet.');
  }

  try {
    await convexMutation('auth:resetPasswordWithToken', body.data);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: 'This reset link is invalid or has expired. Request a new link and try again.' },
      { status: 400 },
    );
  }
}
