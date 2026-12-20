/**
 * Media helpers: legacy URL compatibility and gallery geometry.
 *
 * Convex storage returns the same stored file for every URL. It does not
 * resize files in response to width/quality query parameters. New small
 * previews are stored as separate objects; web and mobile use the Next image
 * optimizer for responsive derivatives when its host is available.
 */

/** The widths the platform generates images at. */
export const THUMBNAIL_WIDTHS = [160, 320, 640, 960, 1280, 1920] as const;

export type ThumbnailWidth = (typeof THUMBNAIL_WIDTHS)[number];

/** The width used for listing cards in a results grid. */
export const CARD_WIDTH = 640;

/** The width used for the cover photograph on a listing page. */
export const COVER_WIDTH = 1280;

/** The width used inside the full-screen lightbox. */
export const LIGHTBOX_WIDTH = 1920;

/**
 * Legacy compatibility helper. Convex file URLs are immutable object URLs;
 * adding `width` or `quality` does not create a resized image.
 *
 * New code should use a stored thumbnail URL or the Next image optimizer.
 */
export function thumbnailUrl(url: string, width: number, quality = 80): string {
  void width;
  void quality;
  return url;
}

/**
 * Backwards-compatible fallback for records that do not yet have a stored
 * thumbnail. It intentionally returns the source rather than adding query
 * parameters Convex does not understand.
 */
export function placeholderUrl(url: string): string {
  return url;
}

/**
 * The aspect ratio of a gallery frame.
 *
 * Every photograph is cropped to the same shape in the grid so a row of cards
 * lines up whatever the source photograph looked like.
 */
export const GALLERY_ASPECT_RATIO = 16 / 10;

/**
 * The height a gallery frame takes for a given width.
 */
export function galleryHeight(width: number): number {
  return Math.round(width / GALLERY_ASPECT_RATIO);
}

/**
 * Whether a URL points at a video rather than a still image.
 *
 * Used to decide whether a gallery tile should show a play button.
 */
export function isVideoUrl(url: string): boolean {
  const withoutQuery = url.split('?')[0]?.toLowerCase() ?? '';
  return (
    withoutQuery.endsWith('.mp4') ||
    withoutQuery.endsWith('.webm') ||
    withoutQuery.endsWith('.mov') ||
    withoutQuery.endsWith('.m3u8')
  );
}

/**
 * The maximum number of images a single listing may carry.
 */
export const MAX_IMAGES_PER_PROPERTY = 20;

/**
 * The maximum number of videos a single listing may carry.
 */
export const MAX_VIDEOS_PER_PROPERTY = 5;

/**
 * The maximum size, in bytes, of an uploaded image before compression kicks in.
 *
 * Anything larger is compressed in the browser before it is uploaded, so a
 * phone camera's 6 MB photograph does not become a 6 MB storage object.
 */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/**
 * The maximum size, in bytes, of an uploaded video.
 */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
