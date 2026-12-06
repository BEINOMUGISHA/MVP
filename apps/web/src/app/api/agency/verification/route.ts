import { NextResponse } from 'next/server';

import { AgencyWriteError, mutateAgency } from '@/lib/server/agency-mutations';

/**
 * Ask to be verified.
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
      { error: 'An agency and a set of documents are required.' },
      { status: 400 },
    );
  }

  try {
    const result = await mutateAgency<{ verificationId: string }>(
      'agencyAdmin:requestVerification',
      { agencyId: body.agencyId, input: body.input },
    );

    return NextResponse.json({ ok: true, verificationId: result.verificationId });
  } catch (error) {
    const status = error instanceof AgencyWriteError ? error.status : 400;

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The request could not be sent. Please try again.',
      },
      { status },
    );
  }
}
