import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * What an agent does with an enquiry.
 *
 * Telling the landlord is the one action that reaches outside the agency, so
 * it is the one the agent has to choose to take. The enquiry is in the URL, so
 * the client cannot tell one landlord about a different enquiry.
 */
const enquiryActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('notify-landlord') }),
  z.object({ action: z.literal('resolve') }),
  z.object({ action: z.literal('mark-read') }),
]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const body = await readJsonBody(request, enquiryActionSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Enquiries cannot be changed on this deployment yet.');
  }

  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    if (body.data.action === 'notify-landlord') {
      const result = await convexMutation<{ landlordName: string }>(
        'inquiries:notifyLandlordOfInquiry',
        { inquiryId: id },
        token,
      );

      return NextResponse.json({ ok: true, ...result });
    }

    if (body.data.action === 'resolve') {
      await convexMutation<string>('inquiries:resolveInquiry', { inquiryId: id }, token);
      return NextResponse.json({ ok: true });
    }

    await convexMutation<string>('inquiries:markInquiryRead', { inquiryId: id }, token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'That did not work. Please try again.',
      },
      { status: 400 },
    );
  }
}
