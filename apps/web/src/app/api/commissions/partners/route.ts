import { NextResponse } from 'next/server';
import { z } from 'zod';

import { createReferralPartnerSchema, idSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The agency's referral partners.
 *
 * A partner is named on a rule when a share is given to them, so they have
 * to exist before the rule can be written.
 *
 * A new partner needs a name; an existing one may be given any part of its
 * details to change, and a part left out is left as it stands.
 */
const referralPartnerBodySchema = z
  .object({
    agencyId: idSchema,
    /** Present when the partner is being changed rather than made. */
    partnerId: idSchema.optional(),
    input: createReferralPartnerSchema
      .omit({ agencyId: true })
      .partial()
      .extend({
        /** Whether the partner is active, paused or finished with. */
        status: z.enum(['active', 'paused', 'ended']).optional(),
      }),
  })
  .superRefine((value, ctx) => {
    if (!value.partnerId && !value.input.name) {
      ctx.addIssue({
        code: 'custom',
        message: 'A partner needs a name.',
        path: ['input', 'name'],
      });
    }
  });

export async function POST(request: Request) {
  const body = await readJsonBody(request, referralPartnerBodySchema);

  if (!body.ok) return body.response;

  const { agencyId, partnerId, input } = body.data;

  try {
    if (partnerId) {
      await mutateDeal('commissions:updateReferralPartner', {
        partnerId,
        ...input,
      });
    } else {
      await mutateDeal('commissions:createReferralPartner', {
        agencyId,
        ...input,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const status = error instanceof DealWriteError ? error.status : 400;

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
