import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

import { getSessionToken } from '../auth/session';

/**
 * The server-side half of an agency write.
 *
 * The browser cannot read the session cookie — it is httpOnly, deliberately —
 * so a mutation made from the interface has to travel through the server,
 * which can read the cookie and attach the token to the Convex call.
 *
 * Every agency mutation goes through this function so that they all fail the
 * same way: with a message the interface can show, and without leaking the
 * token or the backend's internal error text.
 */

/** The error thrown when a write cannot be made. */
export class AgencyWriteError extends Error {
  /** The HTTP status the route should answer with. */
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'AgencyWriteError';
    this.status = status;
  }
}

/**
 * Make an agency mutation on behalf of the signed-in person.
 */
export async function mutateAgency<T>(
  name:
    | 'agencyAdmin:updateAgencyProfile'
    | 'agencyAdmin:updateAgencyBranding'
    | 'agencyAdmin:updateCommissionSettings'
    | 'agencyAdmin:requestVerification',
  args: Record<string, unknown>,
): Promise<T> {
  if (!isConvexConfigured()) {
    throw new AgencyWriteError('Saving is not available on this deployment yet.', 503);
  }

  const token = await getSessionToken();

  if (!token) {
    throw new AgencyWriteError('Sign in to continue.', 401);
  }

  try {
    return await convexMutation<T>(name, args, token);
  } catch (error) {
    // The backend's own messages are written for people — "You do not have
    // permission to perform this action." — so they are passed through.
    throw new AgencyWriteError(
      error instanceof Error ? error.message : 'The change could not be saved. Please try again.',
    );
  }
}
