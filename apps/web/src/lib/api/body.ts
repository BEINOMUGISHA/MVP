import { NextResponse } from 'next/server';
import type { z } from 'zod';

/**
 * Reading and checking the body of a public form submission.
 *
 * The order matters: the body is checked *before* the deployment is consulted.
 * A malformed submission is the client's fault and must come back as 400 even
 * on a deployment where the database is not connected — otherwise the visitor
 * is told the site is offline for something that was wrong on their side.
 */

/** The outcome of reading a request body. */
export type BodyResult<S extends z.ZodType> =
  { ok: true; data: z.infer<S> } | { ok: false; response: NextResponse };

/**
 * Read a JSON body and check it against a schema.
 *
 * On success the parsed data is returned, so the route never has to re-check
 * a field. On failure a 400 response is returned with the first problem the
 * schema found, written for a person rather than for a developer.
 */
export async function readJsonBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<BodyResult<S>> {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid request.' }, { status: 400 }),
    };
  }

  const result = schema.safeParse(raw);

  if (!result.success) {
    const message = result.error.issues[0]?.message ?? 'Please check your details and try again.';

    return {
      ok: false,
      response: NextResponse.json({ error: message }, { status: 400 }),
    };
  }

  return { ok: true, data: result.data as z.infer<S> };
}

/**
 * The response used when the database is not connected.
 *
 * The site still works — every listing, every photograph and every agency
 * profile is readable — so the message says what is unavailable and what to
 * use instead, rather than pretending the request failed.
 */
export function unavailable(message: string): NextResponse {
  return NextResponse.json({ error: message }, { status: 503 });
}
