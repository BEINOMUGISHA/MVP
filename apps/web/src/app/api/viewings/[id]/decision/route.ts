import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const postViewingDecisionSchema = z.object({
  decision: z.enum(['ready-to-pay', 'view-another']),
  accessCode: z.string().trim().min(4).max(40).optional(),
  notes: z.string().trim().max(1000).optional(),
});

/**
 * Record the customer's decision after viewing a property:
 * - `ready-to-pay`: notifies both the agent and landlord, and prepares the
 *   agreed deal / final-payment checkout when the customer has an account.
 * - `view-another`: checks pass credits so the customer can tour another
 *   property without paying another viewing fee when covered.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await readJsonBody(request, postViewingDecisionSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Post-viewing decisions cannot be saved on this deployment yet.');
  }

  const token = await getSessionToken();

  if (!token && !body.data.accessCode) {
    return NextResponse.json(
      { error: 'Sign in or provide your viewing reference code to continue.' },
      { status: 401 },
    );
  }

  try {
    const result = await convexMutation<{
      decision: 'ready-to-pay' | 'view-another';
      notifiedAgent: boolean;
      landlordNotified: boolean;
      landlordName: string | null;
      transactionId: string | null;
      creditsRemaining: number;
      noExtraFeeEligible: boolean;
      browseUrl: string;
    }>(
      'viewings:submitPostViewingDecision',
      {
        bookingId: id,
        decision: body.data.decision,
        accessCode: body.data.accessCode,
        notes: body.data.notes,
      },
      token,
    );

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'Your decision could not be recorded. Please try again.',
      },
      { status: 400 },
    );
  }
}
