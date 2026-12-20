import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';

import { MAX_IMAGE_BYTES } from '@webinfo-net/shared';

const PROPERTY_IMAGE_EDGE = 1920;
const THUMBNAIL_EDGE = 64;
const QUALITY_STEPS = [0.84, 0.76, 0.68] as const;

export interface PreparedPropertyPhoto {
  image: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
  thumbnailWidth: number;
  thumbnailHeight: number;
}

/** Re-encodes a public property photograph, normalising orientation and dropping EXIF. */
export async function preparePropertyPhoto(asset: {
  uri: string;
  width?: number;
  height?: number;
}): Promise<PreparedPropertyPhoto> {
  let imageResult: Awaited<ReturnType<typeof manipulateAsync>> | undefined;
  let image: Blob | undefined;

  for (const quality of QUALITY_STEPS) {
    imageResult = await manipulateAsync(
      asset.uri,
      resizeActions(asset.width, asset.height, PROPERTY_IMAGE_EDGE),
      { format: SaveFormat.WEBP, compress: quality },
    );
    image = await fileUriToBlob(imageResult.uri);
    if (image.size <= MAX_IMAGE_BYTES) break;
  }

  if (!imageResult || !image || image.size > MAX_IMAGE_BYTES) {
    throw new Error('This photograph is still larger than 2 MB after compression. Choose another.');
  }

  const actions = resizeActionsForDimensions(imageResult.width, imageResult.height, THUMBNAIL_EDGE);
  let thumbnailResult = await manipulateAsync(imageResult.uri, actions, {
    format: SaveFormat.WEBP,
    compress: 0.36,
  });
  let thumbnail = await fileUriToBlob(thumbnailResult.uri);

  if (thumbnail.size > 64 * 1024) {
    thumbnailResult = await manipulateAsync(imageResult.uri, actions, {
      format: SaveFormat.WEBP,
      compress: 0.18,
    });
    thumbnail = await fileUriToBlob(thumbnailResult.uri);
  }

  if (thumbnail.size > 64 * 1024) {
    throw new Error('The small image preview could not be prepared. Please try another photo.');
  }

  return {
    image,
    thumbnail,
    width: imageResult.width,
    height: imageResult.height,
    thumbnailWidth: thumbnailResult.width,
    thumbnailHeight: thumbnailResult.height,
  };
}

/** Resize square profile photos before uploading; re-encoding strips location metadata. */
export async function prepareAvatar(asset: {
  uri: string;
  width?: number;
  height?: number;
}): Promise<{ image: Blob; width: number; height: number }> {
  const result = await manipulateAsync(asset.uri, resizeActions(asset.width, asset.height, 512), {
    format: SaveFormat.WEBP,
    compress: 0.82,
  });
  const image = await fileUriToBlob(result.uri);
  if (image.size > 5 * 1024 * 1024) {
    throw new Error('Choose a profile photo smaller than 5 MB.');
  }
  return { image, width: result.width, height: result.height };
}

/** Compresses a private maintenance attachment before it leaves the device. */
export async function prepareMaintenancePhoto(asset: {
  uri: string;
  width?: number;
  height?: number;
}): Promise<Blob> {
  for (const quality of [0.8, 0.7, 0.6] as const) {
    const result = await manipulateAsync(
      asset.uri,
      resizeActions(asset.width, asset.height, 1600),
      { format: SaveFormat.WEBP, compress: quality },
    );
    const image = await fileUriToBlob(result.uri);
    if (image.size <= MAX_IMAGE_BYTES) return image;
  }

  throw new Error('This photograph is still larger than 2 MB after compression. Choose another.');
}

async function fileUriToBlob(uri: string): Promise<Blob> {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('The selected photograph could not be read.');
  return response.blob();
}

function resizeActions(width: number | undefined, height: number | undefined, maxEdge: number) {
  if (!width || !height || Math.max(width, height) <= maxEdge) return [];
  return width >= height ? [{ resize: { width: maxEdge } }] : [{ resize: { height: maxEdge } }];
}

function resizeActionsForDimensions(width: number, height: number, maxEdge: number) {
  if (Math.max(width, height) <= maxEdge) return [];
  return width >= height ? [{ resize: { width: maxEdge } }] : [{ resize: { height: maxEdge } }];
}
