import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

import { getSessionToken } from '../auth/session';

/**
 * The server-side half of a deal write.
 *
 * The browser cannot read the session cookie — it is httpOnly, deliberately —
 * so a mutation made from the interface has to travel through the server,
 * which can read the cookie and attach the token to the Convex call.
 *
 * This module is the counterpart of `agency-mutations.ts`, for the
 * transaction and commission modules. They behave the same way: every write
 * fails with a message the interface can show, and never with the backend's
 * internal error text.
 */

/** The error thrown when a write cannot be made. */
export class DealWriteError extends Error {
  /** The HTTP status the route should answer with. */
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'DealWriteError';
    this.status = status;
  }
}

/** The backend functions the interface may call. */
export type DealMutationName =
  // Transactions
  | 'transactions:createOffer'
  | 'transactions:counterOffer'
  | 'transactions:acceptOffer'
  | 'transactions:respondToOffer'
  | 'transactions:commentOnOffer'
  | 'transactions:schedulePayment'
  | 'transactions:recordPayment'
  | 'transactions:completeTransaction'
  | 'transactions:cancelTransaction'
  // Agreements
  | 'agreements:generateAgreement'
  | 'agreements:addDocument'
  | 'agreements:sendAgreement'
  | 'agreements:requestSignature'
  | 'agreements:signAgreement'
  | 'agreements:declineSignature'
  // Commissions
  | 'commissions:createRule'
  | 'commissions:updateRule'
  | 'commissions:archiveRule'
  | 'commissions:createReferralPartner'
  | 'commissions:updateReferralPartner'
  | 'commissions:calculateCommission'
  | 'commissions:submitForApproval'
  | 'commissions:decideApproval'
  | 'commissions:reverseCommission'
  | 'commissions:createSettlement'
  | 'commissions:authorizeSettlement'
  | 'commissions:recordSettlementPayment'
  | 'commissions:voidSettlement';

/**
 * Make a transaction or commission mutation on behalf of the signed-in person.
 */
export async function mutateDeal<T>(
  name: DealMutationName,
  args: Record<string, unknown>,
): Promise<T> {
  if (!isConvexConfigured()) {
    throw new DealWriteError('Saving is not available on this deployment yet.', 503);
  }

  const token = await getSessionToken();

  if (!token) {
    throw new DealWriteError('Sign in to continue.', 401);
  }

  try {
    return await convexMutation<T>(name, args, token);
  } catch (error) {
    // The backend's own messages are written for people — "You do not have
    // permission to perform this action." — so they are passed through.
    throw new DealWriteError(
      error instanceof Error ? error.message : 'The change could not be saved. Please try again.',
    );
  }
}
