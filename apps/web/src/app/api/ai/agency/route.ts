import { NextResponse } from 'next/server';

import { agencyAssistantRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';
import { completeTurn, type PreparedTurn } from '@/lib/server/ai';

/**
 * Ask the agency assistant to do something.
 *
 * Every answer comes from the agency's own records. Nothing is sent to a
 * customer and no money moves.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, agencyAssistantRequestSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('The assistant is not available on this deployment yet.');
  }

  const { agencyId, task, payload, conversationId } = body.data;
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const prepared = await convexMutation<PreparedTurn>(
      'ai/assistant:prepareAgencyTask',
      {
        agencyId,
        task,
        payload: payload ?? {},
        conversationId,
      },
      token,
    );

    const answer = await completeTurn(prepared, token);

    return NextResponse.json(answer);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The assistant could not do that just now.',
      },
      { status: 500 },
    );
  }
}
