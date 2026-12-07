import { NextResponse } from 'next/server';
import { z } from 'zod';

import { idSchema, updateAgencyBrandingSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { AgencyWriteError, mutateAgency } from '@/lib/server/agency-mutations';

/**
 * Save the agency's logo and branding.
 *
 * The colours are checked to be six hex digits, because they end up in a
 * `style` attribute and in the generated PDF headers — a colour that is not a
 * colour would either be dropped or let arbitrary text into an attribute.
 */
const brandingBodySchema = z.object({
  agencyId: idSchema,
  input: updateAgencyBrandingSchema,
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, brandingBodySchema);

  if (!body.ok) return body.response;

  try {
    await mutateAgency('agencyAdmin:updateAgencyBranding', {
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
