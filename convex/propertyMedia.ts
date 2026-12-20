import { ConvexError, v } from 'convex/values';

import {
  attachMediaSchema,
  detachMediaSchema,
  mediaLimits,
  reorderMediaSchema,
  uploadMediaSchema,
} from '@webinfo-net/validation';
import { isPlatformStaff } from '@webinfo-net/business-logic';

import {
  buildAccessContext,
  getOptionalUser,
  requirePropertyAccess,
  requireUser,
} from './lib/auth';
import { mutation, query } from './lib/types';

interface PropertyMediaEntry {
  kind: 'image' | 'video';
  url: string;
  thumbnailUrl?: string;
  position: number;
}

function realThumbnailUrl(url?: string) {
  if (!url) return undefined;
  if (
    url.includes('/api/storage/') &&
    /[?&](?:width|height|quality)=\d+/i.test(url)
  ) {
    return undefined;
  }
  return url;
}

/** Keep pre-media legacy URLs while syncing newly managed media in gallery order. */
function denormalizedMedia(
  property: {
    imageUrls: string[];
    imageThumbnailUrls?: string[];
    videoUrls: string[];
  },
  gallery: PropertyMediaEntry[],
  removedUrl?: string,
) {
  const images = gallery
    .filter((item) => item.kind === 'image')
    .sort((a, b) => a.position - b.position);
  const videos = gallery
    .filter((item) => item.kind === 'video')
    .sort((a, b) => a.position - b.position);
  const managedImageUrls = new Set(images.map((item) => item.url));
  const managedVideoUrls = new Set(videos.map((item) => item.url));
  const legacyImages = property.imageUrls
    .map((url, index) => ({ url, thumbnailUrl: property.imageThumbnailUrls?.[index] ?? url }))
    .filter((item) => item.url !== removedUrl && !managedImageUrls.has(item.url));
  const legacyVideos = property.videoUrls.filter(
    (url) => url !== removedUrl && !managedVideoUrls.has(url),
  );
  const allImages = [...legacyImages, ...images.map((item) => ({
    url: item.url,
    thumbnailUrl: realThumbnailUrl(item.thumbnailUrl) ?? item.url,
  }))];

  return {
    imageUrls: allImages.map((item) => item.url),
    imageThumbnailUrls: allImages.map((item) => item.thumbnailUrl),
    videoUrls: [...legacyVideos, ...videos.map((item) => item.url)],
  };
}

/**
 * Listing media: photographs and video tours.
 *
 * The file bytes never pass through a Convex function. The client asks for a
 * short-lived upload URL, sends the file straight to Convex storage, and then
 * registers the uploaded file against the listing. This keeps large uploads
 * off the function path and makes the storage the single source of truth for
 * the file.
 */

/**
 * Register an upload and get a URL to send the file to.
 *
 * The URL is short-lived and single-purpose, so a client cannot use it to
 * write into a listing it is not authorised to manage.
 */
export const createUploadUrl = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    kind: v.union(v.literal('image'), v.literal('video')),
    contentType: v.string(),
    sizeBytes: v.number(),
    fileName: v.optional(v.string()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    await requirePropertyAccess(ctx, user, property, 'property:update');

    const input = uploadMediaSchema.parse(args);
    const limits = mediaLimits(input.kind);

    if (!limits.acceptedTypes.includes(input.contentType)) {
      throw new ConvexError({
        code: 'validation-failed',
        message: `A ${input.kind} must be one of: ${limits.acceptedTypes.join(', ')}`,
      });
    }

    if (input.sizeBytes > limits.maxBytes) {
      throw new ConvexError({
        code: 'validation-failed',
        message: `That file is too large. A ${input.kind} can be up to ${Math.round(
          limits.maxBytes / (1024 * 1024),
        )} MB.`,
      });
    }

    const uploadUrl = await ctx.storage.generateUploadUrl();

    return { uploadUrl, propertyId: args.propertyId, kind: input.kind };
  },
});

/**
 * Attach an uploaded file to a listing.
 *
 * The client calls this once the upload has finished. The media row keeps the
 * position in the gallery and the caption, and the listing's denormalised
 * `imageUrls` array is kept in step so cards render without a second query.
 */
export const attachMedia = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    mediaId: v.id('propertyMedia'),
    caption: v.optional(v.string()),
    position: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    await requirePropertyAccess(ctx, user, property, 'property:update');

    // The shared schema types ids as plain strings because it also runs on the
    // client; the arguments are already typed ids, so they are used directly.
    attachMediaSchema.parse(args);

    const media = await ctx.db.get(args.mediaId);
    if (!media || media.propertyId !== args.propertyId) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That media does not belong to this listing.',
      });
    }

    const timestamp = Date.now();

    await ctx.db.patch(args.mediaId, {
      caption: args.caption ?? media.caption,
      position: args.position ?? media.position,
    });

    // Keep the listing's cover array in step with the gallery.
    const gallery = await ctx.db
      .query('propertyMedia')
      .withIndex('by_property_position', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    await ctx.db.patch(args.propertyId, {
      ...denormalizedMedia(property, gallery),
      updatedAt: timestamp,
    });

    return args.mediaId;
  },
});

/**
 * Register an uploaded file that has already been sent to storage.
 *
 * This is the step that creates the media row; `attachMedia` only reorders
 * media that already exists.
 */
export const registerMedia = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    storageId: v.string(),
    kind: v.union(v.literal('image'), v.literal('video')),
    contentType: v.optional(v.string()),
    sizeBytes: v.optional(v.number()),
    width: v.optional(v.number()),
    height: v.optional(v.number()),
    thumbnailStorageId: v.optional(v.id('_storage')),
    caption: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    await requirePropertyAccess(ctx, user, property, 'property:update');

    const existing = await ctx.db
      .query('propertyMedia')
      .withIndex('by_storage', (q) => q.eq('storageId', args.storageId))
      .first();

    if (existing) return existing._id;

    const url = await ctx.storage.getUrl(args.storageId);
    if (!url) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That upload could not be found in storage.',
      });
    }

    let storedThumbnailUrl: string | undefined;
    let storedThumbnailSizeBytes: number | undefined;
    if (args.thumbnailStorageId) {
      const thumbnailMetadata = await ctx.storage.getMetadata(args.thumbnailStorageId);
      if (
        args.kind !== 'image' ||
        !thumbnailMetadata ||
        !['image/webp', 'image/jpeg', 'image/png'].includes(thumbnailMetadata.contentType ?? '') ||
        thumbnailMetadata.size > 64 * 1024
      ) {
        throw new ConvexError({
          code: 'validation-failed',
          message: 'The image preview must be a valid image smaller than 64 KB.',
        });
      }
      storedThumbnailUrl = await ctx.storage.getUrl(args.thumbnailStorageId) ?? undefined;
      storedThumbnailSizeBytes = thumbnailMetadata.size;
      if (!storedThumbnailUrl) {
        throw new ConvexError({
          code: 'storage-unavailable',
          message: 'The image preview could not be saved.',
        });
      }
    }

    const timestamp = Date.now();

    const gallery = await ctx.db
      .query('propertyMedia')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    const position = gallery.length;

    const mediaId = await ctx.db.insert('propertyMedia', {
      agencyId: property.agencyId,
      propertyId: args.propertyId,
      kind: args.kind,
      storageId: args.storageId,
      url,
      thumbnailUrl: storedThumbnailUrl,
      thumbnailStorageId: args.thumbnailStorageId,
      thumbnailSizeBytes: storedThumbnailSizeBytes,
      width: args.width,
      height: args.height,
      sizeBytes: args.sizeBytes,
      mimeType: args.contentType,
      caption: args.caption,
      position,
      isCover: position === 0 && args.kind === 'image',
      createdAt: timestamp,
    });

    await ctx.db.patch(args.propertyId, {
      ...denormalizedMedia(property, [
        ...gallery,
        {
          kind: args.kind,
          url,
          thumbnailUrl: storedThumbnailUrl,
          position,
        },
      ]),
      updatedAt: timestamp,
    });

    return mediaId;
  },
});

/**
 * Remove a piece of media from a listing.
 */
export const detachMedia = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    mediaId: v.id('propertyMedia'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    await requirePropertyAccess(ctx, user, property, 'property:update');

    detachMediaSchema.parse(args);

    const media = await ctx.db.get(args.mediaId);
    if (!media || media.propertyId !== args.propertyId) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That media does not belong to this listing.',
      });
    }

    await ctx.db.delete(args.mediaId);

    // A generated preview belongs to this media row and can be removed with it.
    // The original object lifecycle is unchanged for compatibility with legacy uploads.
    if (media.thumbnailStorageId) await ctx.storage.delete(media.thumbnailStorageId);

    const gallery = await ctx.db
      .query('propertyMedia')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    await ctx.db.patch(args.propertyId, {
      ...denormalizedMedia(property, gallery, media.url),
      updatedAt: Date.now(),
    });

    return args.mediaId;
  },
});

/**
 * Reorder the gallery of a listing.
 */
export const reorderMedia = mutation({
  args: {
    token: v.optional(v.string()),
    propertyId: v.id('properties'),
    mediaIds: v.array(v.id('propertyMedia')),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    await requirePropertyAccess(ctx, user, property, 'property:update');

    reorderMediaSchema.parse(args);

    for (const [position, mediaId] of args.mediaIds.entries()) {
      await ctx.db.patch(mediaId, { position });
    }

    const gallery = await ctx.db
      .query('propertyMedia')
      .withIndex('by_property_position', (q) => q.eq('propertyId', args.propertyId))
      .collect();
    await ctx.db.patch(args.propertyId, {
      ...denormalizedMedia(property, gallery),
      updatedAt: Date.now(),
    });

    return args.propertyId;
  },
});

/**
 * The gallery of a listing, in order.
 *
 * The photographs of a published listing are public — they are what the
 * listing page shows. The photographs of a listing that has not been
 * published are not: they are shown only to the agency's own staff, on the
 * same rule as the listing itself.
 */
export const listMedia = query({
  args: {
    propertyId: v.id('properties'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) return [];

    if (property.status !== 'published' || property.isArchived) {
      const viewer = await getOptionalUser(ctx, args.token);
      if (!viewer) return [];

      const access = await buildAccessContext(ctx, viewer, property.agencyId);
      if (access.membership?.agencyId !== property.agencyId && !isPlatformStaff(viewer.role)) {
        return [];
      }
    }

    const media = await ctx.db
      .query('propertyMedia')
      .withIndex('by_property_position', (q) => q.eq('propertyId', args.propertyId))
      .collect();

    return media
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        _id: item._id,
        kind: item.kind,
        url: item.url,
        thumbnailUrl: realThumbnailUrl(item.thumbnailUrl),
        width: item.width,
        height: item.height,
        sizeBytes: item.sizeBytes,
        caption: item.caption,
        position: item.position,
        isCover: item.isCover,
      }));
  },
});
