/**
 * Media helpers: thumbnail URLs and gallery geometry.
 *
 * The platform serves listing photos through Convex storage, which can resize
 * an image on the fly. Every consumer therefore needs to ask for the size it
 * is going to render rather than loading a full-resolution photograph into a
 * 320-pixel card.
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
 * The URL of a resized copy of a stored image.
 *
 * Convex's storage endpoint accepts `width`, `height` and `quality` query
 * parameters. A URL that does not point at Convex storage is returned
 * unchanged, because the platform cannot resize an image it does not host.
 */
export function thumbnailUrl(url: string, width: number, quality = 80): string {
  if (!url || !url.includes('/api/storage/')) return url;

  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}width=${Math.round(width)}&quality=${quality}`;
}

/**
 * The URL of the small placeholder shown while a full image loads.
 *
 * A blurred, low-quality copy arrives far sooner than the full photograph, so
 * the layout never jumps and the gallery never shows an empty frame.
 */
export function placeholderUrl(url: string): string {
  return thumbnailUrl(url, 32, 30);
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
