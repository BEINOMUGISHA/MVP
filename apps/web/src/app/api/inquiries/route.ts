import { NextResponse } from 'next/server';

import { publicInquiryRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { clientAddress } from '@/lib/api/client-address';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Send an enquiry about a listing.
 *
 * No account is required. The visitor gives a name, a way to be contacted and
 * a message; the agency receives it against the listing.
 *
 * The body is checked first: a submission that is missing a name or a message
 * is the visitor's mistake and comes back as 400, not as an outage.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, publicInquiryRequestSchema);

  if (!body.ok) return body.response;

  const { propertyId, input } = body.data;

  if (!isConvexConfigured()) {
    return unavailable(
      'Enquiries are not being accepted on this deployment yet. Please contact the agency directly.',
    );
  }

  try {
    const inquiryId = await convexMutation<string>('inquiries:createPublicInquiry', {
      propertyId,
      input,
      ipAddress: clientAddress(request),
    });

    return NextResponse.json({ id: inquiryId, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Your enquiry could not be sent. Please try again.',
      },
      { status: 400 },
    );
  }
}
