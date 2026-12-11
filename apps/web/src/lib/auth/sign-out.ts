/**
 * Ending the session in the browser.
 *
 * The server revokes the session and clears the cookie, so a copied cookie
 * is worthless afterwards. The browser's part is only to ask for that, which
 * is why it lives in a small module of its own: the account menu and the
 * sign-out button both need it, and neither should have to know how the
 * session is stored.
 *
 * A failure here is not a failure of the sign-out. The cookie is cleared by
 * the route whatever the backend says, so a session that cannot be revoked
 * server-side is still removed from this browser.
 */
export async function endWebSession(): Promise<void> {
  try {
    await fetch('/api/auth/sign-out', { method: 'POST' });
  } catch {
    // The cookie is cleared either way.
  }
}
