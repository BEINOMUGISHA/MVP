import { NextResponse } from 'next/server';

import { workflowRequestSchema } from '@webinfo-net/validation';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

/**
 * Create or change an automation workflow.
 *
 * The workflow decides what wakes it up; the configuration decides how far it
 * looks and whether a person signs off before anything reaches a customer.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, workflowRequestSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Automation is not available on this deployment yet.');
  }

  const { agencyId, workflowId, kind, isEnabled, limit, withinDays, requireApproval, notifyAgent } =
    body.data;
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const id = await convexMutation<string>(
      'automation:upsertWorkflow',
      {
        agencyId,
        workflowId,
        kind,
        isEnabled,
        config: {
          limit,
          withinDays,
          requireApproval,
          notifyAgent,
        },
      },
      token,
    );

    return NextResponse.json({ id, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'That workflow could not be saved.',
      },
      { status: 400 },
    );
  }
}
