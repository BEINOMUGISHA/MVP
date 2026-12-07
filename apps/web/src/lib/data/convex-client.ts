import { ConvexHttpClient } from 'convex/browser';
import { acceptsSessionToken, type ConvexFunctionName } from '@webinfo-net/shared';

/**
 * Server-side access to the Convex deployment.
 *
 * The web app talks to Convex over HTTP rather than the reactive client,
 * because every public page is rendered on the server and the data is read
 * once per request. The browser client in `@/providers/convex-provider` is
 * still there for the signed-in dashboard.
 */

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;

/**
 * Is a Convex deployment configured?
 *
 * When this is false the site runs on the development fixtures and says so,
 * clearly, on every page that shows data.
 */
export function isConvexConfigured(): boolean {
  return Boolean(CONVEX_URL);
}

/**
 * A Convex client for the current deployment, or `null` when none is set.
 */
export function getConvexClient(): ConvexHttpClient | null {
  if (!CONVEX_URL) return null;
  return new ConvexHttpClient(CONVEX_URL, { logger: false });
}

/**
 * Add the session token to a call, but only where it belongs.
 *
 * The backend refuses a call that carries an argument it did not ask for, so
 * a token sent to a function that does not take one fails the whole call. The
 * registry says which functions accept a token, and a mismatch is a mistake in
 * the calling code rather than something to discover at runtime.
 */
function withSession(
  name: ConvexFunctionName,
  args: Record<string, unknown>,
  token: string | undefined,
) {
  if (!token) return args;

  if (!acceptsSessionToken(name)) {
    throw new Error(`"${name}" does not take a session token.`);
  }

  return { ...args, token };
}

/**
 * Call a Convex query and return its result.
 *
 * The session token is passed through to the backend when there is one, so a
 * query that depends on who is asking — the saved listings, the recently
 * viewed rail, the comparison — resolves the right account.
 */
export async function convexQuery<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
  token?: string,
) {
  const client = getConvexClient();
  if (!client) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = withSession(name, args, token);

  return client.query(name as never, payload as never) as Promise<T>;
}

/**
 * Call a Convex mutation and return its result.
 */
export async function convexMutation<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
  token?: string,
) {
  const client = getConvexClient();
  if (!client) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = withSession(name, args, token);

  return client.mutation(name as never, payload as never) as Promise<T>;
}

/**
 * Call a Convex action and return its result.
 *
 * Actions are where the platform talks to something outside the database —
 * the language model, for one. They are called here rather than from the
 * browser, because the action holds the deployment's credentials and those
 * must never reach the client bundle.
 */
export async function convexAction<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
  token?: string,
) {
  const client = getConvexClient();
  if (!client) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = withSession(name, args, token);

  return client.action(name as never, payload as never) as Promise<T>;
}
