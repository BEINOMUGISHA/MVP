import { NextResponse } from 'next/server';

import type { DashboardDestination } from '@webinfo-net/shared';
import { signInRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';
import { convexMutation, convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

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
      token?: string;
      user?: { id: string; email: string; fullName: string; role: string };
      dashboard?: DashboardDestination | null;
      error?: { code: string; message: string };
    }>('auth:signIn', { input });

    // A refused sign-in comes back as a value rather than as a thrown error,
    // because the backend has to record the failed attempt before refusing —
    // and a mutation that throws loses everything it wrote.
    if (result.error || !result.token) {
      return NextResponse.json(
        {
          error:
            result.error?.message ??
            'We could not sign you in. Please check your details and try again.',
        },
        { status: 401 },
      );
    }

    const response = NextResponse.json({
      user: result.user,
      dashboard: result.dashboard ?? null,
      preferredLanguage:
        (
          await convexQuery<{ profile?: { preferredLanguage?: string } | null }>(
            'users:me',
            {},
            result.token,
          )
        ).profile?.preferredLanguage ?? null,
      ok: true,
    });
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
