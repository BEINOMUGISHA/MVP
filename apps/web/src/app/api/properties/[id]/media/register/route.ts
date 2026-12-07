import { NextResponse } from 'next/server';

import { registerMediaSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Register an uploaded file against a listing.
 *
 * The client calls this once the file has reached storage. The media row
 * keeps the position in the gallery and the caption, and the listing's cover
 * array is brought back into step.
 *
 * The listing is named by the URL, so the client cannot attach a file to a
 * different listing by putting a different id in the body.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const body = await readJsonBody(request, registerMediaSchema);

  if (!body.ok) return body.response;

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
        storageId: body.data.storageId,
        kind: body.data.kind,
        contentType: body.data.contentType,
        sizeBytes: body.data.sizeBytes,
        width: body.data.width,
        height: body.data.height,
        caption: body.data.caption,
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
