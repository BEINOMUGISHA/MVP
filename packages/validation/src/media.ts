/**
 * Media, favourite, comparison and saved-search schemas.
 *
 * These cover the visitor-facing interactions that hang off a listing:
 * saving it, comparing it, uploading its photographs and remembering a
 * search.
 */
import { z } from 'zod';

import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '@webinfo-net/shared';

import { idSchema, shortTextSchema } from './common.js';

/** The content types the platform accepts for a listing photograph. */
export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
] as const;

/** The content types the platform accepts for a video tour. */
export const ACCEPTED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'] as const;

/**
 * The metadata an upload is registered with.
 *
 * The file itself is uploaded straight to Convex storage through a
 * short-lived upload URL, so the server never proxies the bytes.
 */
export const uploadMediaSchema = z.object({
  propertyId: idSchema,
  kind: z.enum(['image', 'video']),
  contentType: z.string().min(1, 'Content type is required'),
  sizeBytes: z.number().int().positive('File is empty').max(MAX_VIDEO_BYTES),
  /** The original file name, kept so the download keeps a sensible name. */
  fileName: z.string().trim().max(200).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
});

export type UploadMediaInput = z.infer<typeof uploadMediaSchema>;

/**
 * Register a file that has already been uploaded.
 *
 * The bytes go straight to Convex storage through the short-lived URL the
 * upload route hands out; this is the second half — the call that says the
 * file has arrived and which listing it belongs to.
 *
 * The listing itself is named by the caller of the route, so it is not part
 * of this schema.
 */
export const registerMediaSchema = z.object({
  /** The storage id the upload was given. */
  storageId: z.string().trim().min(1, 'The uploaded file is missing.').max(200),
  kind: z.enum(['image', 'video']),
  contentType: z.string().trim().max(120).optional(),
  sizeBytes: z.number().int().nonnegative().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  /** The caption shown under the picture. */
  caption: z.string().trim().max(200).optional(),
});

export type RegisterMediaInput = z.infer<typeof registerMediaSchema>;

/**
 * The limits a single upload has to respect.
 *
 * Kept as a function so the client and the server agree on the numbers
 * without the client importing a server module.
 */
export function mediaLimits(kind: 'image' | 'video'): {
  maxBytes: number;
  acceptedTypes: readonly string[];
} {
  return kind === 'image'
    ? { maxBytes: MAX_IMAGE_BYTES, acceptedTypes: ACCEPTED_IMAGE_TYPES }
    : { maxBytes: MAX_VIDEO_BYTES, acceptedTypes: ACCEPTED_VIDEO_TYPES };
}

/** Attach an uploaded file to a listing, or reorder the gallery. */
export const attachMediaSchema = z.object({
  propertyId: idSchema,
  mediaId: idSchema,
  caption: z.string().trim().max(200).optional(),
  position: z.number().int().min(0).max(100).optional(),
});

export type AttachMediaInput = z.infer<typeof attachMediaSchema>;

/** Remove a piece of media from a listing. */
export const detachMediaSchema = z.object({
  propertyId: idSchema,
  mediaId: idSchema,
});

export type DetachMediaInput = z.infer<typeof detachMediaSchema>;

/** Reorder the gallery of a listing. */
export const reorderMediaSchema = z.object({
  propertyId: idSchema,
  /** The media ids in the order they should appear. */
  mediaIds: z.array(idSchema).min(1).max(50),
});

export type ReorderMediaInput = z.infer<typeof reorderMediaSchema>;

/**
 * The listings in a comparison.
 *
 * Two is the useful minimum — one listing cannot be compared with anything —
 * and four is the most the comparison table can show legibly.
 */
export const comparisonSchema = z.object({
  propertyIds: z.array(idSchema).min(2, 'Pick at least two listings to compare').max(4),
  name: z.string().trim().max(120).optional(),
});

export type ComparisonInput = z.infer<typeof comparisonSchema>;

/** Remember a search so the visitor can come back to it. */
export const savedSearchSchema = z.object({
  name: shortTextSchema,
  /** The filters that were in force when the search was saved. */
  filters: z.record(z.string(), z.unknown()),
  resultCount: z.number().int().nonnegative().optional(),
});

export type SavedSearchInput = z.infer<typeof savedSearchSchema>;

/**
 * How many listings a single comparison may hold.
 *
 * Exported so the compare tray in the interface can limit itself the same way
 * the backend does.
 */
export const MAX_COMPARISON_SIZE = 4;
