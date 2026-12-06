/**
 * Writing deals from the browser.
 *
 * The session cookie is httpOnly, so the browser cannot call the backend
 * directly — it cannot prove who it is. Every write therefore goes through
 * the server, which reads the cookie, attaches the session and calls the
 * backend on the caller's behalf.
 *
 * This module is the client half of that arrangement. It is safe to import
 * from a client component because it touches nothing but `fetch`.
 */

/** The answer a write gives back. */
export interface WriteResult {
  /** Whether the change was saved. */
  ok: boolean;
  /** The message to show the reader, when there is one. */
  error?: string;
}

/**
 * Post a change to the server.
 *
 * The server's own message is passed through, because it is written for
 * people — "The final payment has not been received yet." — and it is more
 * useful than anything the browser could invent.
 */
async function post(path: string, body: Record<string, unknown>): Promise<WriteResult> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const payload = (await response.json().catch(() => null)) as { error?: string } | null;

    if (!response.ok) {
      return {
        ok: false,
        error: payload?.error ?? 'The change could not be saved. Please try again.',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'We could not reach the server. Check your connection and try again.',
    };
  }
}

/* -------------------------------------------------------------------------- */
/* Offers                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * Make the first offer on a listing, or add one to a negotiation already
 * under way.
 */
export async function createOffer(
  agencyId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/transactions', { action: 'create-offer', agencyId, ...input });
}

/**
 * Answer an offer with a different figure.
 */
export async function counterOffer(
  agencyId: string,
  offerId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/transactions', { action: 'counter-offer', agencyId, offerId, ...input });
}

/**
 * Accept an offer, which opens the deal.
 */
export async function acceptOffer(
  agencyId: string,
  offerId: string,
  note?: string,
): Promise<WriteResult> {
  return post('/api/transactions', { action: 'accept-offer', agencyId, offerId, note });
}

/**
 * Refuse or withdraw an offer.
 */
export async function respondToOffer(
  agencyId: string,
  offerId: string,
  response: 'rejected' | 'withdrawn',
  reason?: string,
): Promise<WriteResult> {
  return post('/api/transactions', {
    action: 'respond-to-offer',
    agencyId,
    offerId,
    response,
    reason,
  });
}

/**
 * Write a note on a negotiation.
 */
export async function commentOnOffer(
  agencyId: string,
  offerId: string,
  note: string,
): Promise<WriteResult> {
  return post('/api/transactions', { action: 'comment-on-offer', agencyId, offerId, note });
}

/* -------------------------------------------------------------------------- */
/* Payments                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Schedule a payment on a deal.
 */
export async function schedulePayment(
  agencyId: string,
  transactionId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/transactions', {
    action: 'schedule-payment',
    agencyId,
    transactionId,
    ...input,
  });
}

/**
 * Record money received against a scheduled payment.
 */
export async function recordPayment(
  agencyId: string,
  transactionId: string,
  paymentId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'record-payment',
    agencyId,
    paymentId,
    ...input,
  });
}

/* -------------------------------------------------------------------------- */
/* The deal itself                                                             */
/* -------------------------------------------------------------------------- */

/**
 * Complete a deal, which earns its commission.
 */
export async function completeTransaction(
  agencyId: string,
  transactionId: string,
  input: Record<string, unknown> = {},
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'complete-deal',
    agencyId,
    ...input,
  });
}

/**
 * Cancel a deal, keeping its history.
 */
export async function cancelTransaction(
  agencyId: string,
  transactionId: string,
  reason: string,
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'cancel-deal',
    agencyId,
    reason,
  });
}

/* -------------------------------------------------------------------------- */
/* The agreement                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Generate the agreement for an accepted offer.
 */
export async function generateAgreement(
  agencyId: string,
  transactionId: string,
  offerId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'generate-agreement',
    agencyId,
    offerId,
    ...input,
  });
}

/**
 * Attach a document to an agreement.
 */
export async function addDocument(
  agencyId: string,
  agreementId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/transactions', { action: 'add-document', agencyId, agreementId, ...input });
}

/**
 * Send the agreement to the parties who have to sign it.
 */
export async function sendAgreement(
  agencyId: string,
  transactionId: string,
  agreementId: string,
  documentId?: string,
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'send-agreement',
    agencyId,
    agreementId,
    documentId,
  });
}

/**
 * Ask a party to sign.
 */
export async function requestSignature(
  agencyId: string,
  transactionId: string,
  agreementId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'request-signature',
    agencyId,
    agreementId,
    ...input,
  });
}

/**
 * Sign the agreement on a party's behalf.
 */
export async function signAgreement(
  agencyId: string,
  transactionId: string,
  agreementId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'sign-agreement',
    agencyId,
    agreementId,
    ...input,
  });
}

/**
 * Record that a party declined to sign.
 */
export async function declineSignature(
  agencyId: string,
  transactionId: string,
  agreementId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post(`/api/transactions/${transactionId}`, {
    action: 'decline-signature',
    agencyId,
    agreementId,
    ...input,
  });
}
