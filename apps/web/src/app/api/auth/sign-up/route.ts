import { NextResponse } from 'next/server';

import type { DashboardDestination } from '@webinfo-net/shared';
import { registerRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Create an account.
 *
 * The account is created and signed in at the same time, so a new customer
 * lands straight on the site with a session.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, registerRequestSchema);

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
      dashboard?: DashboardDestination | null;
    }>('auth:signUp', { input });

    const response = NextResponse.json({
      user: result.user,
      dashboard: result.dashboard ?? null,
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
            : 'We could not create your account. Please check your details and try again.',
      },
      { status: 400 },
    );
  }
}
