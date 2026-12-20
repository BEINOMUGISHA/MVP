import { convexMutation } from '@/lib/session';

import { preparePropertyPhoto } from './image-processing';

interface UploadUrlResponse {
  uploadUrl: string;
}

interface UploadResponse {
  storageId?: string;
}

/** Compresses, uploads and registers one public listing photo with its preview. */
export async function uploadPropertyPhoto(
  propertyId: string,
  asset: { uri: string; width?: number; height?: number },
) {
  const prepared = await preparePropertyPhoto(asset);
  const storageId = await uploadBlob(propertyId, prepared.image, {
    width: prepared.width,
    height: prepared.height,
  });

  // The full image remains usable if a poor connection drops only the tiny
  // preview request. The gallery falls back to the original URL in that case.
  let thumbnailStorageId: string | undefined;
  try {
    thumbnailStorageId = await uploadBlob(propertyId, prepared.thumbnail, {
      width: prepared.thumbnailWidth,
      height: prepared.thumbnailHeight,
    });
  } catch {
    thumbnailStorageId = undefined;
  }

  await convexMutation('propertyMedia:registerMedia', {
    propertyId,
    storageId,
    kind: 'image',
    contentType: 'image/webp',
    sizeBytes: prepared.image.size,
    width: prepared.width,
    height: prepared.height,
    thumbnailStorageId,
  });
}

async function uploadBlob(
  propertyId: string,
  blob: Blob,
  dimensions: { width: number; height: number },
): Promise<string> {
  const { uploadUrl } = await convexMutation<UploadUrlResponse>('propertyMedia:createUploadUrl', {
    propertyId,
    kind: 'image',
    contentType: 'image/webp',
    sizeBytes: blob.size,
    width: dimensions.width,
    height: dimensions.height,
  });

  const upload = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'image/webp' },
    body: blob,
  });
  const result = (await upload.json().catch(() => ({}))) as UploadResponse;
  if (!upload.ok || !result.storageId) {
    throw new Error('The photograph could not be uploaded. Check your connection and retry.');
  }
  return result.storageId;
}
