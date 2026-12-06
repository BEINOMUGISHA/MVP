import { NextResponse } from 'next/server';

import { AgencyWriteError, mutateAgency } from '@/lib/server/agency-mutations';

/**
 * Save the agency's profile.
 *
 * The browser posts the fields it wants changed; the server attaches the
 * session and the backend decides whether the person may make the change.
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as { agencyId?: string; input?: Record<string, unknown> };

  if (!body.agencyId || !body.input) {
    return NextResponse.json(
      { error: 'An agency and a set of fields are required.' },
      { status: 400 },
    );
  }

  try {
    await mutateAgency('agencyAdmin:updateAgencyProfile', {
      agencyId: body.agencyId,
      input: body.input,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof AgencyWriteError ? error.status : 400;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The change could not be saved. Please try again.',
      },
      { status },
    );
  }
}
