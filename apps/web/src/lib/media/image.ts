'use client';

/**
 * Image compression.
 *
 * A modern phone camera produces a six-megabyte photograph. Uploading that
 * straight to storage would fill an agency's quota in a dozen uploads and
 * make the listing page slow to load on the visitor's connection.
 *
 * The photograph is therefore resized and re-encoded in the browser before it
 * is uploaded. The original file never leaves the device.
 */

/** The longest edge, in pixels, of a compressed photograph. */
export const MAX_IMAGE_EDGE = 2000;

/** The quality used when the file is re-encoded as JPEG. */
export const JPEG_QUALITY = 0.82;

/** The quality used for a PNG that has to stay a PNG. */
export const PNG_QUALITY = 0.92;


/** The result of compressing a photograph. */
export interface CompressedImage {
  /** The file to upload. */
  file: File;
  width: number;
  height: number;
  /** The size of the file before compression. */
  originalBytes: number;
  /** The size of the file after compression. */
  compressedBytes: number;
}

/**
 * Read a file's dimensions.
 *
 * The image is decoded off the page so the dimensions are known before the
 * file is drawn onto a canvas.
 */
export async function readImageSize(file: File): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

/**
 * The size the photograph should be drawn at.
 *
 * The longest edge is capped so a very large photograph does not have to be
 * scaled up on a display that cannot show the detail anyway.
 */
export function targetSize(
  width: number,
  height: number,
  maxEdge = MAX_IMAGE_EDGE,
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };

  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Compress a photograph for upload.
 *
 * The photograph is scaled down to the target size and re-encoded. A
 * photograph that is already small enough — and is not wasting space — is
 * returned untouched, so an agency's own optimised file is not degraded a
 * second time.
 */
export async function compressImage(
  file: File,
  options: { maxEdge?: number; quality?: number } = {},
): Promise<CompressedImage> {
  const maxEdge = options.maxEdge ?? MAX_IMAGE_EDGE;
  const quality = options.quality ?? JPEG_QUALITY;

  const original = await readImageSize(file);
  const target = targetSize(original.width, original.height, maxEdge);

  // A PNG keeps its format, because photographs flattened onto a transparent
  // background lose their edges when they are turned into a JPEG.
  const keepFormat = file.type === 'image/png';

  const canvas = document.createElement('canvas');
  canvas.width = target.width;
  canvas.height = target.height;

  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('This browser cannot process the image.');
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  const bitmap = await createImageBitmap(file);
  context.drawImage(bitmap, 0, 0, target.width, target.height);
  bitmap.close();

  const mimeType = keepFormat ? 'image/png' : 'image/jpeg';
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, mimeType, keepFormat ? PNG_QUALITY : quality);
  });

  if (!blob) {
    throw new Error('The image could not be compressed.');
  }

  const name = keepFormat
    ? file.name.replace(/\.png$/i, '.png')
    : file.name.replace(/\.[^.]+$/, '') + '.webp';

  return {
    file: new File([blob], name, { type: mimeType, lastModified: file.lastModified }),
    width: target.width,
    height: target.height,
    originalBytes: file.size,
    compressedBytes: blob.size,
  };
}

/**
 * A short description of what compression did, for the agency to read.
 */
export function describeCompression(result: CompressedImage): string {
  if (result.compressedBytes >= result.originalBytes) {
    return 'Kept as uploaded';
  }

  const saved = Math.round((1 - result.compressedBytes / result.originalBytes) * 100);
  return `Reduced by ${saved}%`;
}
