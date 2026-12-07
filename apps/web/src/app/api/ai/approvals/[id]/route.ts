import { NextResponse } from 'next/server';

import { approvalDecisionSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

/**
 * Decide an approval request.
 *
 * Only a person with the approval permission may do this, and the backend
 * checks that. Approving a price change applies it; approving a message
 * clears it for the agent to send; approving a legal change records the
 * decision without touching any contract.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, approvalDecisionSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Approvals are not available on this deployment yet.');
  }

  const { approvalId, decision, note } = body.data;
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const id = await convexMutation<string>(
      'ai/approvals:decideApproval',
      {
        approvalId,
        decision,
        note,
      },
      token,
    );

    return NextResponse.json({ id, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'That decision could not be recorded.',
      },
      { status: 400 },
    );
  }
}
