import { NextResponse } from 'next/server';

import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Ask for an upload URL.
 *
 * The file bytes never pass through a Convex function. The client is given a
 * short-lived URL, sends the file straight to Convex storage, and then
 * registers the uploaded file against the listing. That keeps a six-megabyte
 * photograph off the function path.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  let raw: unknown;

  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  const body = raw as {
    kind?: 'image' | 'video';
    contentType?: string;
    sizeBytes?: number;
    fileName?: string;
    width?: number;
    height?: number;
  };

  if (body.kind !== 'image' && body.kind !== 'video') {
    return NextResponse.json({ error: 'A media kind is required.' }, { status: 400 });
  }

  if (!isConvexConfigured()) {
    return NextResponse.json(
      { error: 'Uploads are not available on this deployment yet.' },
      { status: 503 },
    );
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ error: 'Sign in to upload media.' }, { status: 401 });
  }

  try {
    const result = await convexMutation<{ uploadUrl: string }>(
      'propertyMedia:createUploadUrl',
      {
        propertyId: id,
        kind: body.kind,
        contentType: body.contentType ?? 'application/octet-stream',
        sizeBytes: body.sizeBytes ?? 0,
        fileName: body.fileName,
        width: body.width,
        height: body.height,
      },
      token,
    );

    return NextResponse.json({ uploadUrl: result.uploadUrl });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The upload could not be started. Please try again.',
      },
      { status: 400 },
    );
  }
}
