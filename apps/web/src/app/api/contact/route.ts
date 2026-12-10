import { NextResponse } from 'next/server';

import { contactMessageRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { clientAddress } from '@/lib/api/client-address';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Send a message from one of the public contact forms.
 *
 * Used by the contact page, the support centre and the agency application
 * form. The kind of form decides where the message is filed.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, contactMessageRequestSchema);

  if (!body.ok) return body.response;

  const { input } = body.data;

  if (!isConvexConfigured()) {
    return unavailable(
      'Messages are not being accepted on this deployment yet. Please email hello@webinfo-net.ug.',
    );
  }

  try {
    const messageId = await convexMutation<string>('contactMessages:createContactMessage', {
      input,
      ipAddress: clientAddress(request),
    });

    return NextResponse.json({ id: messageId, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Your message could not be sent. Please try again.',
      },
      { status: 400 },
    );
  }
}
