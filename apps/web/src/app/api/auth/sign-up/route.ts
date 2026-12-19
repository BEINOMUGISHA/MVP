import { NextResponse } from 'next/server';
import { ConvexError } from 'convex/values';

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
    if (error instanceof ConvexError) {
      const details = error.data;
      if (
        details &&
        typeof details === 'object' &&
        !Array.isArray(details) &&
        typeof details.message === 'string'
      ) {
        const status =
          details.code === 'conflict' ? 409 : details.code === 'rate-limited' ? 429 : 400;
        return NextResponse.json({ error: details.message }, { status });
      }
    }

    return NextResponse.json(
      {
        error: 'We could not create your account. Please try again in a moment.',
      },
      { status: 500 },
    );
  }
}
