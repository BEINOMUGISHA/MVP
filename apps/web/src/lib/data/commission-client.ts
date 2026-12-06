/**
 * Writing commission rules, approvals and settlements from the browser.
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
 * people — "You do not have permission to perform this action." — and it is
 * more useful than anything the browser could invent.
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

/**
 * Write a rule.
 *
 * Creating and changing a rule go to the same place: the server tells them
 * apart by whether an id was given.
 */
export async function saveCommissionRule(
  agencyId: string,
  input: Record<string, unknown>,
  ruleId?: string,
): Promise<WriteResult> {
  return post('/api/commissions/rules', { agencyId, input, ruleId });
}

/**
 * Switch a rule off.
 */
export async function archiveCommissionRule(ruleId: string): Promise<WriteResult> {
  return post('/api/commissions/rules', { action: 'archive', ruleId });
}

/**
 * Move a commission through its lifecycle.
 *
 * The action is one of `submit`, `approve`, `reject` or `reverse`, and the
 * backend decides whether the move is allowed — a commission cannot be
 * approved before it has been submitted, and a settled commission can only be
 * reversed.
 */
export async function decideCommission(
  agencyId: string,
  commissionId: string,
  action: 'submit' | 'approve' | 'reject' | 'reverse',
  notes?: string,
): Promise<WriteResult> {
  return post('/api/commissions', { agencyId, commissionId, action, notes });
}

/**
 * Add or change a referral partner.
 */
export async function saveReferralPartner(
  agencyId: string,
  input: Record<string, unknown>,
  partnerId?: string,
): Promise<WriteResult> {
  return post('/api/commissions/partners', { agencyId, input, partnerId });
}

/**
 * Build, authorise or pay a settlement statement.
 */
export async function runSettlementAction(
  agencyId: string,
  action: 'create' | 'authorize' | 'pay' | 'void',
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/commissions/settlements', { agencyId, action, ...input });
}
