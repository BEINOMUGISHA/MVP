import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { readJsonBody } from '@/lib/api/body';
import { SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const verifySchema = z.object({ code: z.string().trim().min(4).max(10) });
const CHALLENGE_COOKIE = 'win_mfa_challenge';

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request, verifySchema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) {
    return NextResponse.json({ error: 'Sign-in is unavailable right now.' }, { status: 503 });
  }

  const challengeToken = request.cookies.get(CHALLENGE_COOKIE)?.value;
  if (!challengeToken) {
    return NextResponse.json(
      { error: 'Your sign-in challenge expired. Please sign in again.' },
      { status: 401 },
    );
  }

  try {
    const result = await convexMutation<{
      token?: string;
      user?: { role: string };
      dashboard?: unknown;
      error?: { message: string };
    }>('auth:verifyPrivilegedMfa', { challengeToken, code: body.data.code });
    if (result.error || !result.token) {
      return NextResponse.json(
        { error: result.error?.message ?? 'The sign-in code is invalid or expired.' },
        { status: 401 },
      );
    }

    const response = NextResponse.json({
      ok: true,
      user: result.user,
      dashboard: result.dashboard,
    });
    response.cookies.set(SESSION_COOKIE, result.token, {
      ...sessionCookieOptions,
      maxAge: 12 * 60 * 60,
    });
    response.cookies.set(CHALLENGE_COOKIE, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth/mfa',
      maxAge: 0,
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'The sign-in code is invalid or expired.' }, { status: 401 });
  }
}
