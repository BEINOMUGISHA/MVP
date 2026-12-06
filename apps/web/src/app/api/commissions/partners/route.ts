import { NextResponse } from 'next/server';

import { DealWriteError, mutateDeal } from '@/lib/server/deal-mutations';

/**
 * The agency's referral partners.
 *
 * A partner is named on a rule when a share is given to them, so they have
 * to exist before the rule can be written.
 */
export async function POST(request: Request) {
  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as {
    agencyId?: string;
    input?: Record<string, unknown>;
    partnerId?: string;
  };

  if (!body.agencyId || !body.input) {
    return NextResponse.json(
      { error: 'An agency and a set of details are required.' },
      { status: 400 },
    );
  }

  try {
    if (body.partnerId) {
      await mutateDeal('commissions:updateReferralPartner', {
        partnerId: body.partnerId,
        ...body.input,
      });
    } else {
      await mutateDeal('commissions:createReferralPartner', {
        agencyId: body.agencyId,
        ...body.input,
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
