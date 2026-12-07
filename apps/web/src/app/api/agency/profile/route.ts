import { NextResponse } from 'next/server';
import { z } from 'zod';

import { idSchema, updateAgencyProfileSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { AgencyWriteError, mutateAgency } from '@/lib/server/agency-mutations';

/**
 * Save the agency's profile.
 *
 * The browser posts the fields it wants changed; the server attaches the
 * session and the backend decides whether the person may make the change.
 *
 * The fields are checked against the schema the platform defines for them, so
 * a phone number that is not a phone number and a year that is not a year are
 * refused here rather than written to the agency's record.
 */
const profileBodySchema = z.object({
  agencyId: idSchema,
  input: updateAgencyProfileSchema,
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, profileBodySchema);

  if (!body.ok) return body.response;

  try {
    await mutateAgency('agencyAdmin:updateAgencyProfile', {
      agencyId: body.data.agencyId,
      input: body.data.input,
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
