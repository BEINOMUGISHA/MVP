import { NextResponse } from 'next/server';

import { uploadMediaSchema } from '@webinfo-net/validation';

import { readJsonBody } from '@/lib/api/body';
import { getSessionToken } from '@/lib/auth/session';
import { convexMutation, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * Ask for an upload URL.
 *
 * The file bytes never pass through a Convex function. The client is given a
 * short-lived URL, sends the file straight to Convex storage, and then
 * registers the uploaded file against the listing. That keeps a six-megabyte
 * photograph off the function path.
 *
 * The listing is named by the URL, so the client cannot ask for an upload
 * against a different listing by putting a different id in the body.
 */
const uploadBodySchema = uploadMediaSchema.omit({ propertyId: true });

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;

  const body = await readJsonBody(request, uploadBodySchema);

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
    const result = await convexMutation<{ uploadUrl: string }>(
      'propertyMedia:createUploadUrl',
      {
        propertyId: id,
        kind: body.data.kind,
        contentType: body.data.contentType,
        sizeBytes: body.data.sizeBytes,
        fileName: body.data.fileName,
        width: body.data.width,
        height: body.data.height,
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
