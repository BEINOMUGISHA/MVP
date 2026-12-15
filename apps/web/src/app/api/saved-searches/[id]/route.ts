import { NextResponse } from 'next/server';

import { getSessionToken } from '@/lib/auth/session';
import { convexMutation } from '@/lib/data/convex-client';

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const token = await getSessionToken();
  if (!token)
    return NextResponse.json({ error: 'Sign in to manage saved searches.' }, { status: 401 });

  try {
    await convexMutation('activity:deleteSavedSearch', { savedSearchId: id }, token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'The saved search could not be removed.' },
      { status: 400 },
    );
  }
}
