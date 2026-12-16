import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

const preferenceSchema = z
  .object({
    emailNotifications: z.boolean(),
    smsNotifications: z.boolean(),
    pushNotifications: z.boolean(),
  })
  .strict();

export async function GET() {
  if (!isConvexConfigured()) return unavailable('Profile preferences are unavailable.');

  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  try {
    const result = await convexQuery<{
      profile: {
        emailNotifications: boolean;
        smsNotifications: boolean;
        pushNotifications: boolean;
      } | null;
    }>('users:me', {}, token);
    return NextResponse.json({ ok: true, profile: result.profile });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Preferences could not be loaded.' },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const body = await readJsonBody(request, preferenceSchema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) return unavailable('Profile preferences are unavailable.');

  const token = await getSessionToken();
  if (!token) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 });

  try {
    await convexMutation('users:updateProfile', { input: body.data }, token);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Preferences could not be saved.' },
      { status: 400 },
    );
  }
}
