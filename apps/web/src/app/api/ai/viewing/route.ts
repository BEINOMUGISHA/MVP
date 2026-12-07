import { NextResponse } from 'next/server';
import { z } from 'zod';

import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

const requestSchema = z.object({
  propertyId: z.string().trim().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(40).optional(),
  message: z.string().trim().max(2000).optional(),
  contactPreference: z.enum(['phone', 'email', 'whatsapp']).optional(),
  context: z.string().trim().max(300).optional(),
});

/**
 * Arrange a viewing for a listing the customer chose.
 *
 * The assistant cannot book the viewing itself — a viewing needs a time, an
 * agent and the customer's entitlement to the address. This starts the
 * conversation: an enquiry is written with what the customer was looking
 * for, and the agent arranges the viewing.
 */
export async function POST(request: Request) {
  const body = await requestSchema.safeParse(await request.json().catch(() => null));

  if (!body.success) {
    return NextResponse.json(
      { error: 'We need a name and an email address before an agent can arrange a viewing.' },
      { status: 400 },
    );
  }

  if (!isConvexConfigured()) {
    return NextResponse.json(
      { error: 'The assistant is not available on this deployment yet.' },
      { status: 503 },
    );
  }

  const token = await getSessionToken();

  try {
    const inquiryId = await convexMutation<string>(
      'ai/assistant:requestViewing',
      {
        propertyId: body.data.propertyId,
        input: {
          name: body.data.name,
          email: body.data.email,
          phone: body.data.phone,
          message: body.data.message,
          contactPreference: body.data.contactPreference,
        },
        context: body.data.context,
      },
      token,
    );

    return NextResponse.json({ ok: true, inquiryId });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The request could not be sent. Please try again.',
      },
      { status: 400 },
    );
  }
}
