import { cookies } from 'next/headers';

import type { DashboardDestination, SessionUser } from '@webinfo-net/shared';

import { convexQuery } from '@/lib/data/convex-client';

export type { SessionUser };

/**
 * The signed-in account, with the dashboard it belongs to.
 *
 * The dashboard is worked out by the backend from the role and the
 * memberships in the database, and travels with the account. The browser is
 * told where to go; it never decides for itself.
 */
export interface SessionAccount extends SessionUser {
  /** The dashboard this account belongs to. */
  dashboard?: DashboardDestination;
}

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
export async function getCurrentUser(): Promise<SessionAccount | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<SessionAccount | null>('auth:currentUser', { token });
  } catch {
    return null;
  }
}

/**
 * The dashboard the signed-in account belongs to.
 *
 * `null` when nobody is signed in, when the backend cannot be reached, or
 * when the account carries no destination — which is the case when the
 * deployment is running a build of the backend that predates this rule. The
 * callers treat that as "send them to their own account", which is the
 * answer that never shows somebody else's work.
 */
export async function getCurrentDashboard(): Promise<DashboardDestination | null> {
  const user = await getCurrentUser();

  return user?.dashboard ?? null;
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
