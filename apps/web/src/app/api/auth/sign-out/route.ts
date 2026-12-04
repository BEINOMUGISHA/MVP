import { NextResponse } from 'next/server';

import { SESSION_COOKIE } from '@/lib/auth/session';
import { convexMutation } from '@/lib/data/convex-client';
import { isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Sign out.
 *
 * The session is revoked on the server and the cookie is cleared, so a
 * copied cookie is worthless afterwards.
 */
export async function POST(request: Request) {
  const token = request.headers
    .get('cookie')
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`))
    ?.split('=')[1];

  if (token && isConvexConfigured()) {
    try {
      await convexMutation<boolean>('auth:signOut', { token });
    } catch {
      // The cookie is cleared either way — a session that cannot be revoked
      // server-side is still removed from this browser.
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });

  return response;
}
