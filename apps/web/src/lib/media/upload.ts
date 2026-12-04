'use client';

import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '@webinfo-net/shared';

import { compressImage, readImageSize, type CompressedImage } from './image';

/**
 * The upload flow for listing media.
 *
 * A photograph is compressed in the browser, sent straight to Convex storage
 * through a short-lived upload URL, and then registered against the listing.
 * The file bytes never pass through a Convex function or the Next.js server.
 */

/** The result of an upload. */
export interface UploadedMedia {
  /** The identifier of the media row. */
  id: string;
  /** The URL the file is served from. */
  url: string;
}

/** The limits the client enforces before it asks the server for anything. */
export function uploadLimits(kind: 'image' | 'video'): {
  maxBytes: number;
  acceptedTypes: readonly string[];
} {
  return kind === 'image'
    ? {
        maxBytes: MAX_IMAGE_BYTES,
        acceptedTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
      }
    : {
        maxBytes: MAX_VIDEO_BYTES,
        acceptedTypes: ['video/mp4', 'video/webm', 'video/quicktime'],
      };
}

/**
 * Upload one file to a listing.
 *
 * An image is compressed first; a video is sent as it is, because re-encoding
 * a video in the browser is neither fast nor worth the battery.
 */
export async function uploadMedia(
  propertyId: string,
  file: File,
  kind: 'image' | 'video',
): Promise<UploadedMedia> {
  const limits = uploadLimits(kind);

  if (!limits.acceptedTypes.includes(file.type)) {
    throw new Error(`That file type is not accepted. Use ${limits.acceptedTypes.join(', ')}.`);
  }

  let payload = file;
  let width: number | undefined;
  let height: number | undefined;

  if (kind === 'image') {
    const compressed: CompressedImage = await compressImage(file);
    payload = compressed.file;
    width = compressed.width;
    height = compressed.height;

    if (payload.size > limits.maxBytes) {
      throw new Error('That photograph is still too large after compression.');
    }
  }

  // 1. Ask the server for an upload URL.
  const urlResponse = await fetch(`/api/properties/${propertyId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind,
      contentType: payload.type,
      sizeBytes: payload.size,
      fileName: payload.name,
      width,
      height,
    }),
  });

  const urlBody = (await urlResponse.json().catch(() => ({}))) as {
    uploadUrl?: string;
    error?: string;
  };

  if (!urlResponse.ok || !urlBody.uploadUrl) {
    throw new Error(urlBody.error ?? 'The upload could not be started.');
  }

  // 2. Send the file straight to storage.
  const uploadResponse = await fetch(urlBody.uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': payload.type },
    body: payload,
  });

  if (!uploadResponse.ok) {
    throw new Error('The file could not be uploaded. Please try again.');
  }

  // 3. Register the uploaded file against the listing.
  const registerResponse = await fetch(`/api/properties/${propertyId}/media/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      storageId: urlBody.uploadUrl,
      kind,
      contentType: payload.type,
      sizeBytes: payload.size,
      width,
      height,
    }),
  });

  const registerBody = (await registerResponse.json().catch(() => ({}))) as {
    id?: string;
    error?: string;
  };

  if (!registerResponse.ok || !registerBody.id) {
    throw new Error(registerBody.error ?? 'The file could not be attached to the listing.');
  }

  return { id: registerBody.id, url: urlBody.uploadUrl };
}

/** The dimensions of a photograph, for the width and height the listing keeps. */
export async function dimensionsOf(file: File): Promise<{ width: number; height: number }> {
  return readImageSize(file);
}
