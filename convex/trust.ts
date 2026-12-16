import { ConvexError, v } from 'convex/values';

import { writeAudit } from './lib/audit';
import { now, requirePropertyAccess, requireUser } from './lib/auth';
import { platformActorId } from './lib/sweeps';
import { requirePlatformDecider } from './platform/lib';
import { mutation, query } from './lib/types';

export const submitListingReport = mutation({
  args: {
    propertyId: v.id('properties'),
    token: v.optional(v.string()),
    category: v.union(
      v.literal('fraud'),
      v.literal('duplicate'),
      v.literal('wrong-location'),
      v.literal('wrong-price'),
      v.literal('sold-or-rented'),
      v.literal('offensive'),
      v.literal('other'),
    ),
    description: v.string(),
    evidenceStorageIds: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    if (args.description.trim().length < 10) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'Describe the problem in at least 10 characters.',
      });
    }

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    const user = await requireUser(ctx, args.token).catch(() => null);
    const timestamp = now();
    const reportId = await ctx.db.insert('listingReports', {
      propertyId: property._id,
      agencyId: property.agencyId,
      reporterUserId: user?._id,
      category: args.category,
      description: args.description.trim(),
      evidenceStorageIds: args.evidenceStorageIds ?? [],
      status: 'open',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const actorId = user?._id ?? (await platformActorId(ctx));
    await writeAudit(ctx, {
      actorUserId: actorId,
      agencyId: property.agencyId,
      action: 'listing.report',
      entityType: 'listingReport',
      entityId: reportId,
      metadata: { propertyId: property._id, category: args.category },
      severity: 'notice',
    });

    return { reportId: reportId as string };
  },
});

export const submitPropertyReview = mutation({
  args: {
    propertyId: v.id('properties'),
    token: v.optional(v.string()),
    rating: v.number(),
    comment: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    if (!Number.isInteger(args.rating) || args.rating < 1 || args.rating > 5) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'The rating must be a whole number from 1 to 5.',
      });
    }

    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    const completedViewing = await ctx.db
      .query('viewingBookings')
      .withIndex('by_property', (q) => q.eq('propertyId', property._id))
      .filter((q) => q.and(q.eq(q.field('userId'), user._id), q.eq(q.field('status'), 'completed')))
      .first();

    if (!completedViewing) {
      throw new ConvexError({
        code: 'forbidden',
        message: 'Only customers who completed a viewing may review this property.',
      });
    }

    const existing = await ctx.db
      .query('propertyReviews')
      .withIndex('by_reviewer', (q) => q.eq('reviewerUserId', user._id))
      .filter((q) => q.eq(q.field('propertyId'), property._id))
      .first();

    if (existing) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'You have already reviewed this property.',
      });
    }

    const timestamp = now();
    const reviewId = await ctx.db.insert('propertyReviews', {
      propertyId: property._id,
      agencyId: property.agencyId,
      reviewerUserId: user._id,
      viewingBookingId: completedViewing._id,
      rating: args.rating,
      comment: args.comment?.trim(),
      moderationStatus: 'pending',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: property.agencyId,
      action: 'property.review.submit',
      entityType: 'propertyReview',
      entityId: reviewId,
      metadata: { propertyId: property._id, rating: args.rating },
    });

    return { reviewId: reviewId as string };
  },
});

export const getListingFreshness = query({
  args: { propertyId: v.id('properties') },
  handler: async (ctx, args) => {
    const property = await ctx.db.get(args.propertyId);
    if (!property) return null;

    const check = await ctx.db
      .query('listingAvailabilityChecks')
      .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
      .order('desc')
      .first();

    if (!check) {
      return {
        status: property.availabilityStatus,
        confirmedAt: undefined,
        nextConfirmationDueAt: undefined,
        fresh: false,
      };
    }

    return {
      status: check.availabilityStatus,
      confirmedAt: check.confirmedAt,
      nextConfirmationDueAt: check.nextConfirmationDueAt,
      fresh: check.nextConfirmationDueAt > now(),
    };
  },
});

export const getPublicPropertyReviews = query({
  args: { propertyId: v.id('properties') },
  handler: async (ctx, args) => {
    const reviews = await ctx.db
      .query('propertyReviews')
      .withIndex('by_property_status', (q) =>
        q.eq('propertyId', args.propertyId).eq('moderationStatus', 'approved'),
      )
      .collect();

    return reviews
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((review) => ({
        id: review._id as string,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
      }));
  },
});

export const confirmListingAvailability = mutation({
  args: {
    propertyId: v.id('properties'),
    token: v.optional(v.string()),
    availabilityStatus: v.union(
      v.literal('available-now'),
      v.literal('available-from-a-date'),
      v.literal('let-agreed'),
      v.literal('sold'),
      v.literal('occupied'),
      v.literal('unknown'),
    ),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    await requirePropertyAccess(ctx, user, property, 'property:update');

    const timestamp = now();
    await ctx.db.insert('listingAvailabilityChecks', {
      propertyId: property._id,
      agencyId: property.agencyId,
      confirmedByUserId: user._id,
      availabilityStatus: args.availabilityStatus,
      confirmedAt: timestamp,
      nextConfirmationDueAt: timestamp + 30 * 24 * 60 * 60 * 1000,
      notes: args.notes,
    });

    await ctx.db.patch(property._id, {
      availabilityStatus:
        args.availabilityStatus === 'available-from-a-date'
          ? 'available-from'
          : args.availabilityStatus === 'let-agreed'
            ? 'let-agreed'
            : args.availabilityStatus === 'sold'
              ? 'occupied'
              : args.availabilityStatus === 'occupied'
                ? 'occupied'
                : 'available-now',
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: property.agencyId,
      action: 'listing.availability.confirm',
      entityType: 'property',
      entityId: property._id,
      metadata: { availabilityStatus: args.availabilityStatus },
    });

    return { propertyId: property._id as string, availabilityStatus: args.availabilityStatus };
  },
});

export const submitPropertyVerification = mutation({
  args: {
    propertyId: v.id('properties'),
    token: v.optional(v.string()),
    evidenceReferences: v.optional(v.array(v.string())),
    inspectionRequired: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const property = await ctx.db.get(args.propertyId);
    if (!property) {
      throw new ConvexError({ code: 'not-found', message: 'That listing no longer exists.' });
    }

    await requirePropertyAccess(ctx, user, property, 'property:publish');

    const existing = await ctx.db
      .query('propertyVerifications')
      .withIndex('by_property', (q) => q.eq('propertyId', property._id))
      .order('desc')
      .first();

    if (
      existing &&
      [
        'submitted',
        'under_review',
        'identity_verified',
        'documents_reviewed',
        'inspection_completed',
      ].includes(existing.status)
    ) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'A verification request is already awaiting review.',
      });
    }

    const timestamp = now();
    const checkTypes = [
      'listing_information',
      'identity',
      'ownership_document',
      'photographs',
      'location',
      'inspection',
      'duplicate_check',
    ] as const;
    const recordId = await ctx.db.insert('propertyVerifications', {
      propertyId: property._id,
      agencyId: property.agencyId,
      submittedByUserId: user._id,
      status: 'submitted',
      checks: checkTypes.map((type) => ({
        type,
        status: type === 'inspection' && args.inspectionRequired ? 'pending' : 'not_checked',
        evidenceStorageIds: [],
      })),
      evidenceReferences: args.evidenceReferences ?? [],
      inspectionRequired: args.inspectionRequired ?? false,
      inspectionStatus: args.inspectionRequired ? 'pending' : 'not_required',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: property.agencyId,
      action: 'property.verification.submit',
      entityType: 'propertyVerification',
      entityId: recordId,
      metadata: { propertyId: property._id },
    });

    return { verificationId: recordId as string };
  },
});

export const decidePropertyVerification = mutation({
  args: {
    verificationId: v.id('propertyVerifications'),
    token: v.optional(v.string()),
    decision: v.union(v.literal('verified'), v.literal('rejected'), v.literal('under_review')),
    reviewNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);
    const verification = await ctx.db.get(args.verificationId);
    if (!verification) {
      throw new ConvexError({ code: 'not-found', message: 'That verification no longer exists.' });
    }

    if (args.decision === 'rejected' && !args.reviewNotes?.trim()) {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'A rejection reason is required.',
      });
    }

    const timestamp = now();
    await ctx.db.patch(verification._id, {
      status: args.decision,
      reviewedByUserId: actor._id,
      reviewedAt: timestamp,
      reviewNotes: args.reviewNotes?.trim(),
      rejectionReason: args.decision === 'rejected' ? args.reviewNotes?.trim() : undefined,
      updatedAt: timestamp,
    });

    const property = await ctx.db.get(verification.propertyId);
    if (property) {
      await ctx.db.patch(property._id, {
        isVerified: args.decision === 'verified',
        verificationStatus:
          args.decision === 'verified'
            ? 'verified'
            : args.decision === 'rejected'
              ? 'rejected'
              : 'pending',
        moderatedAt: timestamp,
        moderationNotes: args.reviewNotes?.trim(),
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: actor._id,
      agencyId: verification.agencyId,
      action: `property.verification.${args.decision}`,
      entityType: 'propertyVerification',
      entityId: verification._id,
      metadata: { propertyId: verification.propertyId, reviewNotes: args.reviewNotes },
      severity: 'notice',
    });

    return { verificationId: verification._id as string, status: args.decision };
  },
});

export const listPropertyVerificationQueue = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformDecider(ctx, args.token);
    return ctx.db
      .query('propertyVerifications')
      .withIndex('by_status_created', (q) => q.eq('status', 'submitted'))
      .collect();
  },
});

export const listListingReports = query({
  args: {
    token: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal('open'),
        v.literal('investigating'),
        v.literal('resolved'),
        v.literal('dismissed'),
      ),
    ),
  },
  handler: async (ctx, args) => {
    await requirePlatformDecider(ctx, args.token);
    const status = args.status;
    if (status) {
      return ctx.db
        .query('listingReports')
        .withIndex('by_status_created', (q) => q.eq('status', status))
        .order('desc')
        .collect();
    }
    return ctx.db.query('listingReports').withIndex('by_status_created').order('desc').collect();
  },
});

export const decideListingReport = mutation({
  args: {
    reportId: v.id('listingReports'),
    token: v.optional(v.string()),
    status: v.union(v.literal('investigating'), v.literal('resolved'), v.literal('dismissed')),
    resolution: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);
    const report = await ctx.db.get(args.reportId);
    if (!report) {
      throw new ConvexError({ code: 'not-found', message: 'That report no longer exists.' });
    }

    const timestamp = now();
    await ctx.db.patch(report._id, {
      status: args.status,
      assignedReviewerUserId: actor._id,
      resolution: args.resolution?.trim(),
      resolvedAt: args.status === 'resolved' || args.status === 'dismissed' ? timestamp : undefined,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: actor._id,
      agencyId: report.agencyId,
      action: `listing.report.${args.status}`,
      entityType: 'listingReport',
      entityId: report._id,
      metadata: { propertyId: report.propertyId, resolution: args.resolution },
      severity: 'notice',
    });

    return { reportId: report._id as string, status: args.status };
  },
});

export const listPropertyReviewsForModeration = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requirePlatformDecider(ctx, args.token);
    return ctx.db
      .query('propertyReviews')
      .withIndex('by_property_status')
      .collect()
      .then((reviews) => reviews.filter((review) => review.moderationStatus === 'pending'));
  },
});

export const moderatePropertyReview = mutation({
  args: {
    reviewId: v.id('propertyReviews'),
    token: v.optional(v.string()),
    decision: v.union(v.literal('approved'), v.literal('rejected')),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);
    const review = await ctx.db.get(args.reviewId);
    if (!review) {
      throw new ConvexError({ code: 'not-found', message: 'That review no longer exists.' });
    }

    await ctx.db.patch(review._id, {
      moderationStatus: args.decision,
      updatedAt: now(),
    });

    await writeAudit(ctx, {
      actorUserId: actor._id,
      agencyId: review.agencyId,
      action: `property.review.${args.decision}`,
      entityType: 'propertyReview',
      entityId: review._id,
      metadata: { propertyId: review.propertyId, rating: review.rating },
      severity: 'notice',
    });

    return { reviewId: review._id as string, status: args.decision };
  },
});

/** Compare published listings and raise human-review duplicate signals. */
export const scanDuplicateListings = mutation({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);
    const properties = await ctx.db
      .query('properties')
      .withIndex('by_status', (q) => q.eq('status', 'published'))
      .collect();

    const timestamp = now();
    let flagsCreated = 0;

    for (let left = 0; left < properties.length; left += 1) {
      const property = properties[left];
      if (!property) continue;

      for (let right = left + 1; right < properties.length; right += 1) {
        const candidate = properties[right];
        if (!candidate || property._id === candidate._id) continue;

        const signals: string[] = [];
        let score = 0;

        if (property.title.trim().toLowerCase() === candidate.title.trim().toLowerCase()) {
          signals.push('exact-title');
          score += 40;
        }

        if (
          property.area &&
          candidate.area &&
          property.area.trim().toLowerCase() === candidate.area.trim().toLowerCase()
        ) {
          signals.push('same-area');
          score += 20;
        }

        if (
          property.address &&
          candidate.address &&
          property.address.trim().toLowerCase() === candidate.address.trim().toLowerCase()
        ) {
          signals.push('same-address');
          score += 35;
        }

        if (
          property.propertyType === candidate.propertyType &&
          property.transactionType === candidate.transactionType
        ) {
          signals.push('same-type');
          score += 10;
        }

        if (
          (property.price !== undefined &&
            candidate.price !== undefined &&
            property.price === candidate.price) ||
          (property.rentAmount !== undefined &&
            candidate.rentAmount !== undefined &&
            property.rentAmount === candidate.rentAmount)
        ) {
          signals.push('same-price');
          score += 15;
        }

        if (score < 55) continue;

        const existingFlags = await ctx.db
          .query('duplicateListingFlags')
          .withIndex('by_property', (q) => q.eq('propertyId', property._id))
          .collect();
        const existing = existingFlags.find((flag) => flag.candidatePropertyId === candidate._id);

        if (existing) continue;

        await ctx.db.insert('duplicateListingFlags', {
          propertyId: property._id,
          candidatePropertyId: candidate._id,
          agencyId: property.agencyId,
          similarityScore: Math.min(score, 100),
          signals,
          status: 'open',
          createdAt: timestamp,
          updatedAt: timestamp,
        });
        flagsCreated += 1;
      }
    }

    await writeAudit(ctx, {
      actorUserId: actor._id,
      action: 'listing.duplicates.scan',
      entityType: 'duplicateListingFlags',
      entityId: 'scan',
      metadata: { flagsCreated, listingsChecked: properties.length },
      severity: 'notice',
    });

    return { flagsCreated, listingsChecked: properties.length };
  },
});

export const listDuplicateListingFlags = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requirePlatformDecider(ctx, args.token);
    const flags = await ctx.db
      .query('duplicateListingFlags')
      .withIndex('by_status_created', (q) => q.eq('status', 'open'))
      .collect();

    return flags
      .sort((a, b) => b.similarityScore - a.similarityScore)
      .map((flag) => ({
        id: flag._id as string,
        propertyId: flag.propertyId as string,
        candidatePropertyId: flag.candidatePropertyId as string,
        agencyId: flag.agencyId as string,
        similarityScore: flag.similarityScore,
        signals: flag.signals,
        status: flag.status,
        createdAt: flag.createdAt,
      }));
  },
});

export const decideDuplicateListingFlag = mutation({
  args: {
    flagId: v.id('duplicateListingFlags'),
    token: v.optional(v.string()),
    status: v.union(v.literal('confirmed'), v.literal('dismissed')),
    resolution: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);
    const flag = await ctx.db.get(args.flagId);
    if (!flag) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That duplicate flag no longer exists.',
      });
    }

    await ctx.db.patch(flag._id, {
      status: args.status,
      reviewedByUserId: actor._id,
      resolution: args.resolution?.trim(),
      updatedAt: now(),
    });

    await writeAudit(ctx, {
      actorUserId: actor._id,
      agencyId: flag.agencyId,
      action: `listing.duplicate.${args.status}`,
      entityType: 'duplicateListingFlag',
      entityId: flag._id,
      metadata: {
        propertyId: flag.propertyId,
        candidatePropertyId: flag.candidatePropertyId,
        resolution: args.resolution,
      },
      severity: 'notice',
    });

    return { flagId: flag._id as string, status: args.status };
  },
});
