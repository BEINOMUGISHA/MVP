import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

import { getSessionToken } from '../auth/session';

/**
 * The server-side half of a platform administrator's write.
 *
 * The same rules as an agency write apply: the browser cannot read the
 * session cookie, so the change travels through the server, and the backend
 * re-checks that the caller is platform staff on every call regardless of
 * what the interface decided to show.
 */

/** The error thrown when a write cannot be made. */
export class AdminWriteError extends Error {
  /** The HTTP status the route should answer with. */
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'AdminWriteError';
    this.status = status;
  }
}

/**
 * Pull the message out of a backend refusal.
 */
function explain(error: unknown): string {
  if (error && typeof error === 'object' && 'data' in error) {
    const data = (error as { data?: unknown }).data;

    if (data && typeof data === 'object') {
      const payload = data as { message?: unknown };

      if (typeof payload.message === 'string') return payload.message;
    }
  }

  return error instanceof Error
    ? error.message
    : 'The change could not be saved. Please try again.';
}

/**
 * Make a platform mutation on behalf of the signed-in person.
 */
export async function mutateAsPlatform<T>(
  name:
    | 'plans:createPlan'
    | 'plans:updatePlan'
    | 'plans:archivePlan'
    | 'plans:reinstatePlan'
    | 'plans:seedDefaultPlans'
    | 'saas:provisionMissing'
    | 'subscriptions:sweep'
    | 'subscriptions:verifyPayment',
  args: Record<string, unknown> = {},
): Promise<T> {
  if (!isConvexConfigured()) {
    throw new AdminWriteError('Saving is not available on this deployment yet.', 503);
  }

  const token = await getSessionToken();

  if (!token) {
    throw new AdminWriteError('Sign in to continue.', 401);
  }

  try {
    return await convexMutation<T>(name, { ...args, token }, token);
  } catch (error) {
    throw new AdminWriteError(explain(error));
  }
}
