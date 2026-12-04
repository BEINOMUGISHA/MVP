import { cookies } from 'next/headers';

import { convexQuery } from '@/lib/data/convex-client';

/**
 * The signed-in session.
 *
 * The session token is a random opaque string held in an httpOnly cookie.
 * The server exchanges it for the account on every request that needs it, so
 * the token is never exposed to client-side JavaScript.
 */

export const SESSION_COOKIE = 'win_session';

/** How long the cookie lives, in seconds. */
const SESSION_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;

/** The account a request belongs to, or null for an anonymous visitor. */
export interface SessionUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: string;
  isVerified: boolean;
  kycStatus: string;
  avatarUrl?: string;
}

/**
 * Read the session token from the request cookies.
 */
export async function getSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value;
}

/**
 * The account behind the current request, or null.
 *
 * Returns null when no backend is configured, so the pages that show a
 * signed-in state keep working in development.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<SessionUser | null>('auth:currentUser', { token });
  } catch {
    return null;
  }
}

/**
 * The cookie options used for the session cookie.
 */
export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: SESSION_COOKIE_MAX_AGE,
} as const;
