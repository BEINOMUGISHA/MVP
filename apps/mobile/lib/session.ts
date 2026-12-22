import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import {
  acceptsSessionToken,
  requiresSessionToken,
  type ConvexFunctionName,
} from '@webinfo-net/shared';

import { convexClient } from './convex';

/**
 * The session on the device.
 *
 * The website keeps the session token in an httpOnly cookie, where the
 * browser's own code cannot reach it. A phone has no such thing, so the token
 * lives in the platform's secure store — the keychain on a handset, which is
 * encrypted and which the operating system keeps out of ordinary backups.
 *
 * The token is also kept in memory for the life of the app, because a call
 * that needs to know who is asking should not have to read from disk first.
 */

const TOKEN_KEY = 'webinfo-net.session-token';

let sessionToken: string | null = null;
let restored = false;

/** The token of the signed-in account, if there is one. */
export function getSessionToken(): string | null {
  return sessionToken;
}

/** Whether somebody is signed in. */
export function isSignedIn(): boolean {
  return sessionToken !== null;
}

/**
 * Restore the session that was saved when the app was last closed.
 *
 * A token the platform no longer recognises is discarded. Network failures
 * are rethrown, leaving the saved token intact so a temporary outage does not
 * sign the person out.
 */
export async function restoreSession(): Promise<string | null> {
  if (restored) return sessionToken;

  try {
    // Keep browser sessions in memory so web never tries to use the native
    // keychain API and never writes an auth token to localStorage.
    const stored = Platform.OS === 'web' ? null : await SecureStore.getItemAsync(TOKEN_KEY);
    sessionToken = stored ?? null;
  } catch {
    sessionToken = null;
  }

  restored = true;

  if (!sessionToken) return null;

  const user = await convexQuery('auth:currentUser');
  if (!user) await clearSession();

  return sessionToken;
}

/** Remember the token of a signed-in account. */
export async function persistSession(token: string): Promise<void> {
  sessionToken = token;
  restored = true;

  try {
    if (Platform.OS !== 'web') await SecureStore.setItemAsync(TOKEN_KEY, token);
  } catch {
    // A device that will not keep the token still works for this session.
  }
}

/** Forget the signed-in account. */
export async function clearSession(): Promise<void> {
  sessionToken = null;
  restored = true;

  try {
    if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Nothing to delete, or the store is unavailable. Either way the token
    // is gone from memory, which is what matters for this session.
  }
}

/**
 * Add the session token to a call, but only where it belongs.
 *
 * The backend checks the arguments a function was given, and it refuses a
 * call that carries one it did not ask for. Most public functions do not take
 * a token at all, so sending one to them would fail the call. The registry
 * says which functions accept one, so the token travels exactly where it is
 * wanted — which is why a signed-in visitor sees the same listings as
 * everybody else, and a signed-in agent sees their own unpublished ones.
 */
function withSession(name: ConvexFunctionName, args: Record<string, unknown>) {
  if (!sessionToken) {
    if (requiresSessionToken(name)) {
      throw new Error('You need to sign in to do that.');
    }

    return args;
  }

  if (!acceptsSessionToken(name)) return args;

  return { ...args, token: sessionToken };
}

/**
 * Call a Convex query by name.
 *
 * The generated function reference is not available in this app yet, so the
 * function is addressed by name — the same way the web application does it.
 */
export async function convexQuery<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!convexClient) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = withSession(name, args);

  return (await convexClient.query(name as never, payload as never)) as T;
}

/**
 * Call a Convex mutation by name.
 */
export async function convexMutation<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!convexClient) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = withSession(name, args);

  return (await convexClient.mutation(name as never, payload as never)) as T;
}

/**
 * Call a Convex action by name.
 *
 * The actions are the ones that talk to something outside the database. The
 * ones that hold the platform's credentials stay on the server, so the phone
 * never calls them.
 */
export async function convexAction<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!convexClient) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = withSession(name, args);

  return (await convexClient.action(name as never, payload as never)) as T;
}
