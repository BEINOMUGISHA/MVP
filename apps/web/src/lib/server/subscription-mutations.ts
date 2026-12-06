import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

import { getSessionToken } from '../auth/session';

/**
 * The server-side half of a subscription write.
 *
 * The browser cannot read the session cookie — it is httpOnly, deliberately —
 * so a change made from the interface has to travel through the server, which
 * can read the cookie and attach the token to the Convex call.
 *
 * The backend's refusals are written for people: "Your plan allows 25
 * properties. You have 25. Upgrade your plan to add more." Those messages are
 * the whole point of the check, so they are passed through rather than
 * replaced with a generic apology.
 */

/** The error thrown when a write cannot be made. */
export class SubscriptionWriteError extends Error {
  /** The HTTP status the route should answer with. */
  readonly status: number;
  /** The backend's own code, when it gave one. */
  readonly code: string | undefined;

  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.name = 'SubscriptionWriteError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Pull the message out of a backend refusal.
 *
 * A Convex error carries its payload on `data`, and the payload holds the
 * code and the message the backend wrote for the person reading it. The
 * generic `message` on the thrown error is a transport-level description and
 * is not what should reach the screen.
 */
function explain(error: unknown): { message: string; code?: string } {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = (error as { data?: unknown }).data;

    if (data && typeof data === 'object') {
      const payload = data as { message?: unknown; code?: unknown };

      if (typeof payload.message === 'string') {
        return {
          message: payload.message,
          code: typeof payload.code === 'string' ? payload.code : undefined,
        };
      }
    }
  }

  return {
    message:
      error instanceof Error ? error.message : 'The change could not be saved. Please try again.',
  };
}

/**
 * Make a subscription mutation on behalf of the signed-in person.
 */
export async function mutateSubscription<T>(
  name:
    | 'subscriptions:register'
    | 'subscriptions:changePlan'
    | 'subscriptions:cancel'
    | 'subscriptions:resume'
    | 'subscriptions:renew'
    | 'subscriptions:recordPayment',
  args: Record<string, unknown>,
): Promise<T> {
  if (!isConvexConfigured()) {
    throw new SubscriptionWriteError('Saving is not available on this deployment yet.', 503);
  }

  const token = await getSessionToken();

  if (!token) {
    throw new SubscriptionWriteError('Sign in to continue.', 401);
  }

  try {
    return await convexMutation<T>(name, args, token);
  } catch (error) {
    const { message, code } = explain(error);

    // A refusal because the subscription has lapsed is a 402: the request was
    // understood, the service is simply not paid for. Everything else is a
    // 400.
    const status = code === 'subscription-lapsed' ? 402 : 400;

    throw new SubscriptionWriteError(message, status, code);
  }
}
