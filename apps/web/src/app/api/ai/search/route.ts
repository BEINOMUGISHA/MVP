import { NextResponse } from 'next/server';

import { assistantQuestionSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';
import { completeTurn, type PreparedTurn } from '@/lib/server/ai';

/**
 * Ask the customer assistant a question in your own words.
 *
 * The question is read against the published listings and the matching
 * listings are found. A visitor does not need an account to use it — the
 * platform does not put a login wall in front of a search.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, assistantQuestionSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable(
      'The assistant is not available on this deployment yet. You can still browse every listing.',
    );
  }

  const { query, conversationId } = body.data;
  const token = await getSessionToken();

  try {
    const prepared = await convexMutation<PreparedTurn>(
      'ai/assistant:prepareCustomerSearch',
      { query, conversationId },
      token,
    );

    const answer = await completeTurn(prepared, token);

    return NextResponse.json(answer);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The assistant could not answer that just now. Please try again.',
      },
      { status: 500 },
    );
  }
}
