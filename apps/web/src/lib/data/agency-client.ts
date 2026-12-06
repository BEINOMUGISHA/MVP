/**
 * Writing agency settings from the browser.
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
 * Save the agency's profile.
 */
export async function saveAgencyProfile(
  agencyId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/agency/profile', { agencyId, input });
}

/**
 * Save the agency's logo and branding.
 */
export async function saveAgencyBranding(
  agencyId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/agency/branding', { agencyId, input });
}

/**
 * Save the agency's commission rules.
 */
export async function saveCommissionSettings(
  agencyId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/agency/commission-settings', { agencyId, input });
}

/**
 * Ask to be verified.
 */
export async function submitVerificationRequest(
  agencyId: string,
  input: Record<string, unknown>,
): Promise<WriteResult> {
  return post('/api/agency/verification', { agencyId, input });
}
