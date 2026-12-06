import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

const runSchema = z.object({
  agencyId: z.string().trim().min(1),
});

/**
 * Run the agency's workflows now.
 *
 * The same sweep the schedule runs. It reads the agency's records, drafts
 * what it wants to say and puts it in the approval queue.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request, runSchema);

  if (!body.ok) return body.response;

  if (!isConvexConfigured()) {
    return unavailable('Automation is not available on this deployment yet.');
  }

  const { agencyId } = body.data;
  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const results = await convexMutation<Array<{ acted: number }>>(
      'automation:runDueWorkflows',
      { agencyId },
      token,
    );

    const acted = results.reduce((total, result) => total + result.acted, 0);

    return NextResponse.json({ acted, results });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The workflows could not be run.',
      },
      { status: 400 },
    );
  }
}
