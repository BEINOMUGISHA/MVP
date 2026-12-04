import { NextResponse } from 'next/server';

import { signInRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Sign in.
 *
 * On success the session token is written to an httpOnly cookie, so it is
 * never readable from client-side JavaScript.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, signInRequestSchema);

  if (!body.ok) return body.response;

  const { input } = body.data;

  if (!isConvexConfigured()) {
    return unavailable(
      'Accounts are not available on this deployment yet. Browsing listings does not need an account.',
    );
  }

  try {
    const result = await convexMutation<{
      token: string;
      user: { id: string; email: string; fullName: string; role: string };
    }>('auth:signIn', { input });

    const response = NextResponse.json({ user: result.user, ok: true });
    response.cookies.set(SESSION_COOKIE, result.token, sessionCookieOptions);

    return response;
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'We could not sign you in. Please check your details and try again.',
      },
      { status: 401 },
    );
  }
}
