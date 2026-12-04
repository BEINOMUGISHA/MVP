/**
 * Cursor pagination.
 *
 * The public site pages through long result sets — listings, agencies, agents —
 * and the cursor travels between the browser and the server as an opaque
 * string. Keeping one implementation in the shared package means the web app
 * and the Convex backend agree on the format, so a cursor issued by one is
 * understood by the other.
 *
 * The encoding uses the platform's own base64 codec rather than the Web API
 * `btoa`/`atob`, because React Native's Hermes engine does not always provide
 * them.
 */
import { decodeBase64, encodeBase64 } from './base64.js';

/** Encode an offset as an opaque cursor. */
export function encodeCursor(offset: number): string {
  return encodeBase64(`offset:${offset}`)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Decode an offset from a cursor.
 *
 * Anything unreadable — a hand-edited URL, a cursor from a different query —
 * decodes to `0`, so a bad cursor restarts the list instead of throwing. A
 * visitor who pastes a stale link gets results, not an error page.
 */
export function decodeCursor(cursor: string | undefined): number {
  if (!cursor) return 0;

  try {
    const padded = cursor.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = decodeBase64(
      padded.padEnd(padded.length + ((4 - (padded.length % 4)) % 4), '='),
    );
    const [kind, value] = decoded.split(':');

    if (kind !== 'offset') return 0;

    const offset = Number.parseInt(value ?? '', 10);
    return Number.isFinite(offset) && offset >= 0 ? offset : 0;
  } catch {
    return 0;
  }
}
