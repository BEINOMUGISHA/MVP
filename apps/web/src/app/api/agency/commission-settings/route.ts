import { NextResponse } from 'next/server';
import { z } from 'zod';

import { commissionSettingsSchema, idSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { AgencyWriteError, mutateAgency } from '@/lib/server/agency-mutations';

/**
 * Save the agency's commission rules.
 *
 * The agent's share may not be larger than the agency's own rate, and a
 * referral cut may not be enabled without a rate for it. Both rules are the
 * platform's, and both are checked here so the agency is told which one it
 * broke rather than being refused by the backend with a colder message.
 */
const commissionSettingsBodySchema = z.object({
  agencyId: idSchema,
  input: commissionSettingsSchema,
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, commissionSettingsBodySchema);

  if (!body.ok) return body.response;

  try {
    await mutateAgency('agencyAdmin:updateCommissionSettings', {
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
