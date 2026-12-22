import { convexMutation } from '@/lib/session';
import { MAX_VIDEO_BYTES } from '@webinfo-net/shared';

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

/** Upload and register one video tour from the device library. */
export async function uploadPropertyVideo(
  propertyId: string,
  asset: { uri: string; mimeType?: string; fileSize?: number; fileName?: string },
): Promise<void> {
  const contentType = asset.mimeType ?? inferVideoType(asset.fileName);
  if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(contentType)) {
    throw new Error('Use an MP4, WebM or QuickTime video tour.');
  }

  const response = await fetch(asset.uri);
  if (!response.ok) throw new Error('The video could not be read from your device.');
  const blob = await response.blob();
  const sizeBytes = asset.fileSize ?? blob.size;
  if (sizeBytes > MAX_VIDEO_BYTES) throw new Error('A video tour can be up to 50 MB.');

  const { uploadUrl } = await convexMutation<UploadUrlResponse>('propertyMedia:createUploadUrl', {
    propertyId,
    kind: 'video',
    contentType,
    sizeBytes,
    ...(asset.fileName ? { fileName: asset.fileName } : {}),
  });
  const upload = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body: blob,
  });
  const result = (await upload.json().catch(() => ({}))) as UploadResponse;
  if (!upload.ok || !result.storageId) {
    throw new Error('The video could not be uploaded. Check your connection and try again.');
  }

  await convexMutation('propertyMedia:registerMedia', {
    propertyId,
    storageId: result.storageId,
    kind: 'video',
    contentType,
    sizeBytes,
  });
}

function inferVideoType(fileName?: string): string {
  const extension = fileName?.split('.').pop()?.toLowerCase();
  if (extension === 'webm') return 'video/webm';
  if (extension === 'mov' || extension === 'qt') return 'video/quicktime';
  return 'video/mp4';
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
