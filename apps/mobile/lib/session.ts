import { convexClient } from './convex';

/**
 * The session on the device.
 *
 * The token is held in memory for the life of the app. The mobile app does
 * not yet have a sign-in screen, so the token is set by whatever signs the
 * user in; until then every call that needs an account fails cleanly and the
 * screens fall back to their sample data.
 *
 * The token is never written to disk here on purpose: a session that lives in
 * a plain file on the device is a session that can be read off it.
 */
let sessionToken: string | null = null;

/** The token of the signed-in account, if there is one. */
export function getSessionToken(): string | null {
  return sessionToken;
}

/** Record the token of a signed-in account. */
export function setSessionToken(token: string | null): void {
  sessionToken = token;
}

/** Whether somebody is signed in. */
export function isSignedIn(): boolean {
  return sessionToken !== null;
}

/**
 * Call a Convex query by name.
 *
 * The generated function reference is not available in this app yet, so the
 * function is addressed by name — the same way the web application does it.
 */
export async function convexQuery<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!convexClient) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = sessionToken ? { ...args, token: sessionToken } : args;

  return (await convexClient.query(name as never, payload as never)) as T;
}

/**
 * Call a Convex mutation by name.
 */
export async function convexMutation<T>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!convexClient) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = sessionToken ? { ...args, token: sessionToken } : args;

  return (await convexClient.mutation(name as never, payload as never)) as T;
}
