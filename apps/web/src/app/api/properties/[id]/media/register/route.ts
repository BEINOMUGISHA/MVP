import { NextResponse } from 'next/server';

import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Register an uploaded file against a listing.
 *
 * The client calls this once the file has reached storage. The media row
 * keeps the position in the gallery and the caption, and the listing's cover
 * array is brought back into step.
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
    storageId?: string;
    kind?: 'image' | 'video';
    contentType?: string;
    sizeBytes?: number;
    width?: number;
    height?: number;
    caption?: string;
  };

  if (!body.storageId || !body.kind) {
    return NextResponse.json({ error: 'The uploaded file is missing.' }, { status: 400 });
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
    const mediaId = await convexMutation<string>(
      'propertyMedia:registerMedia',
      {
        propertyId: id,
        storageId: body.storageId,
        kind: body.kind,
        contentType: body.contentType,
        sizeBytes: body.sizeBytes,
        width: body.width,
        height: body.height,
        caption: body.caption,
      },
      token,
    );

    return NextResponse.json({ id: mediaId, ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : 'The file could not be attached to the listing.',
      },
      { status: 400 },
    );
  }
}
