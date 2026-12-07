import { NextResponse } from 'next/server';

import { unavailable } from '@/lib/api/body';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';
import { getSessionToken } from '@/lib/auth/session';

/**
 * The agency's approval queue.
 *
 * Every request the assistant has raised and nobody has decided on yet.
 */
export async function GET(request: Request) {
  if (!isConvexConfigured()) {
    return unavailable('Approvals are not available on this deployment yet.');
  }

  const { searchParams } = new URL(request.url);
  const agencyId = searchParams.get('agencyId');
  const status = searchParams.get('status') ?? 'pending';

  if (!agencyId) {
    return NextResponse.json({ error: 'An agency is required.' }, { status: 400 });
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });
  }

  try {
    const approvals = await convexQuery<unknown[]>(
      'ai/approvals:listApprovals',
      { agencyId, status },
      token,
    );

    return NextResponse.json({ approvals });
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'The approval queue could not be loaded.',
      },
      { status: 400 },
    );
  }
}
