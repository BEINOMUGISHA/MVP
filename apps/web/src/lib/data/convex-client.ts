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

/**
 * The backend the site talks to.
 *
 * It is read when it is asked for rather than once when the module loads,
 * because the value that matters is the one in force at the moment the site
 * is answering — and because a value that is read once cannot be told apart
 * from a value that was never set.
 */
function convexUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_CONVEX_URL;
}

/**
 * Is a Convex deployment configured?
 *
 * When this is false the site runs on the development fixtures and says so,
 * clearly, on every page that shows data.
 */
export function isConvexConfigured(): boolean {
  return Boolean(convexUrl());
}

/**
 * May the site serve the development fixtures?
 *
 * The fixtures are a thousand invented properties. They are the right answer
 * on a developer's machine and the wrong answer everywhere else, so the two
 * cases are told apart deliberately:
 *
 *  - **A backend is configured.** The site serves live records, and this is
 *    never true.
 *  - **The variable is set to an empty string.** That is the explicit "run on
 *    the fixtures" switch. The browser test harness builds the site with it,
 *    because a site with no backend is the most deterministic site to test.
 *  - **The variable is missing entirely.** Nobody asked for the fixtures, so
 *    this is a mistake rather than a choice. A development machine may still
 *    render without a backend, but a production build refuses at the build
 *    step (see `next.config.ts`), and at run time the site fails loudly
 *    instead of quietly serving made-up listings to a real customer.
 */
export function mayUseSampleData(): boolean {
  const url = convexUrl();

  if (url) return false;
  if (url === '') return true;

  return process.env.NODE_ENV !== 'production';
}

/**
 * A Convex client for the current deployment, or `null` when none is set.
 */
export function getConvexClient(): ConvexHttpClient | null {
  const url = convexUrl();

  if (!url) return null;
  return new ConvexHttpClient(url, { logger: false });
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
