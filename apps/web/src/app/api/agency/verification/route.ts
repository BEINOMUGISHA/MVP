import { NextResponse } from 'next/server';
import { z } from 'zod';

import { idSchema, verificationRequestSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { AgencyWriteError, mutateAgency } from '@/lib/server/agency-mutations';

/**
 * Ask to be verified.
 *
 * Every document has to be named. A request missing its registration
 * certificate would only bounce later, and the agency would have to start
 * again — so it is refused now, where the reason can still be said.
 */
const verificationBodySchema = z.object({
  agencyId: idSchema,
  input: verificationRequestSchema,
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, verificationBodySchema);

  if (!body.ok) return body.response;

  try {
    const result = await mutateAgency<{ verificationId: string }>(
      'agencyAdmin:requestVerification',
      { agencyId: body.data.agencyId, input: body.data.input },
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
