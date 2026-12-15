import { NextResponse } from 'next/server';
import { z } from 'zod';

import { readJsonBody, unavailable } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

const verificationSchema = z.object({
  propertyId: z.string().min(1),
  evidenceReferences: z.array(z.string().min(1)).max(20).default([]),
  inspectionRequired: z.boolean(),
});

export async function POST(request: Request) {
  const body = await readJsonBody(request, verificationSchema);
  if (!body.ok) return body.response;
  if (!isConvexConfigured()) return unavailable('Property verification is unavailable right now.');

  const token = await getSessionToken();
  if (!token)
    return NextResponse.json({ error: 'Sign in to submit verification.' }, { status: 401 });

  try {
    const result = await convexMutation<{ verificationId: string }>(
      'trust:submitPropertyVerification',
      body.data,
      token,
    );
    return NextResponse.json({ ok: true, verificationId: result.verificationId });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Verification could not be submitted.' },
      { status: 400 },
    );
  }
}
