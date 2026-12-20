/**
 * Running the agency.
 *
 * The four things an agency owner actually does to run the business are here:
 * keep the profile current, keep the branding current, get the agency verified,
 * and set the commission rules the team works to.
 *
 * Two rules run through the file:
 *
 *  1. **The agency is the boundary.** Every function takes an agency id and
 *     checks the caller's live membership in *that* agency before it reads or
 *     writes anything. Nobody may reach another agency's settings by guessing
 *     an id.
 *  2. **Every change is written down.** A profile edit, a branding change, a
 *     new commission rule and a verification decision all leave an audit entry,
 *     because these are the records a dispute is settled from.
 */
import { ConvexError, v } from 'convex/values';

import { writeAudit } from './lib/audit';
import { now, requireAgencyAccess, requireAgencyWriteAccess, requireUser } from './lib/auth';
import { requirePlatformPermission } from './lib/authorization';
import { requireCapability } from './lib/subscriptions';
import { query, mutation, type Id, type MutationCtx, type QueryCtx } from './lib/types';

/* -------------------------------------------------------------------------- */
/* Commission settings                                                          */
/* -------------------------------------------------------------------------- */

/** The commission rules an agency operates under. */
export interface CommissionSettings {
  /** The headline rate the agency charges. */
  agencyRate: number;
  /** The share of that rate that goes to the agent. */
  agentRate: number;
  appliesToSale: boolean;
  appliesToRent: boolean;
  appliesToLease: boolean;
  payoutDays: number;
  referralEnabled: boolean;
  referralRate: number;
}

/** The settings as they are stored. */
export interface StoredCommissionSettings extends CommissionSettings {
  agencyId: string;
  updatedAt: number;
}

/**
 * The commission rules an agency falls back on before it sets its own.
 *
 * The agent's share defaults to half the agency's rate, because a house rule
 * of "half each" is the most common one and an explicit zero would quietly
 * tell every agent they earn nothing until somebody filled the form in.
 */
function defaultSettings(commissionRate: number): CommissionSettings {
  return {
    agencyRate: commissionRate,
    agentRate: Math.round((commissionRate / 2) * 10) / 10,
    appliesToSale: true,
    appliesToRent: true,
    appliesToLease: true,
    payoutDays: 30,
    referralEnabled: false,
    referralRate: 0,
  };
}

/**
 * The agency's commission rules, as they are stored.
 *
 * The row is only written by a mutation. A read that finds no row reports the
 * agency's defaults without creating anything, so an agency that never touches
 * its commission rules does not accumulate a settings document that says
 * nothing.
 */
async function readSettings(
  ctx: QueryCtx,
  agencyId: Id<'agencies'>,
  commissionRate: number,
): Promise<StoredCommissionSettings> {
  const existing = await ctx.db
    .query('agencySettings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .first();

  if (existing) {
    return {
      agencyId: existing.agencyId as string,
      agencyRate: existing.agencyRate,
      agentRate: existing.agentRate,
      appliesToSale: existing.appliesToSale,
      appliesToRent: existing.appliesToRent,
      appliesToLease: existing.appliesToLease,
      payoutDays: existing.payoutDays,
      referralEnabled: existing.referralEnabled,
      referralRate: existing.referralRate,
      updatedAt: existing.updatedAt,
    };
  }

  return {
    agencyId: agencyId as string,
    ...defaultSettings(commissionRate),
    updatedAt: 0,
  };
}

/**
 * Write the agency's commission rules, creating the row if it is not there.
 */
async function writeSettings(
  ctx: MutationCtx,
  agencyId: Id<'agencies'>,
  settings: CommissionSettings,
): Promise<void> {
  const timestamp = now();

  const existing = await ctx.db
    .query('agencySettings')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .first();

  if (existing) {
    await ctx.db.patch(existing._id, { ...settings, updatedAt: timestamp });
    return;
  }

  await ctx.db.insert('agencySettings', {
    agencyId,
    ...settings,
    createdAt: timestamp,
    updatedAt: timestamp,
  });
}

/**
 * The agency's commission rules.
 *
 * Only somebody who may administer the agency can read them, because they say
 * what the agency's staff earn.
 */
export const getCommissionSettings = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<StoredCommissionSettings> => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agency:update');

    const agency = await ctx.db.get(args.agencyId);

    if (!agency) {
      throw new ConvexError({ code: 'not-found', message: 'That agency does not exist.' });
    }

    return readSettings(ctx, args.agencyId, agency.commissionRate);
  },
});

/**
 * Set the agency's commission rules.
 *
 * The agency's headline rate is written to both the settings row and the
 * agency document, because the agency document's rate is what the public
 * listing pages quote.
 */
export const updateCommissionSettings = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'agency:update');

    const input = args.input as {
      agencyRate?: number;
      agentRate?: number;
      appliesToSale?: boolean;
      appliesToRent?: boolean;
      appliesToLease?: boolean;
      payoutDays?: number;
      referralEnabled?: boolean;
      referralRate?: number;
    };

    const agency = await ctx.db.get(args.agencyId);
    if (!agency) {
      throw new ConvexError({ code: 'not-found', message: 'That agency does not exist.' });
    }

    const current = await readSettings(ctx, args.agencyId, agency.commissionRate);

    const agencyRate = input.agencyRate ?? current.agencyRate;
    const agentRate = input.agentRate ?? current.agentRate;

    if (agencyRate < 0 || agencyRate > 100) {
      throw new ConvexError({
        code: 'invalid',
        message: 'The agency rate must be between 0 and 100.',
      });
    }

    if (agentRate < 0 || agentRate > agencyRate) {
      throw new ConvexError({
        code: 'invalid',
        message: "The agent's share cannot be more than the agency's rate.",
      });
    }

    const payoutDays = input.payoutDays ?? current.payoutDays;

    if (payoutDays < 0 || payoutDays > 365) {
      throw new ConvexError({
        code: 'invalid',
        message: 'The payout period must be between 0 and 365 days.',
      });
    }

    const referralEnabled = input.referralEnabled ?? current.referralEnabled;
    const referralRate = input.referralRate ?? current.referralRate;

    if (referralEnabled && referralRate <= 0) {
      throw new ConvexError({
        code: 'invalid',
        message: 'Enter a referral rate greater than zero.',
      });
    }

    const timestamp = now();

    const next: CommissionSettings = {
      agencyRate,
      agentRate,
      appliesToSale: input.appliesToSale ?? current.appliesToSale,
      appliesToRent: input.appliesToRent ?? current.appliesToRent,
      appliesToLease: input.appliesToLease ?? current.appliesToLease,
      payoutDays,
      referralEnabled,
      referralRate,
    };

    await writeSettings(ctx, args.agencyId, next);

    // The agency document carries the headline rate the public sees.
    await ctx.db.patch(args.agencyId, { commissionRate: agencyRate, updatedAt: timestamp });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agency.commission.update',
      entityType: 'agencySettings',
      entityId: args.agencyId,
      metadata: { agencyRate, agentRate, payoutDays, referralEnabled },
    });

    return { agencyId: args.agencyId, ...next, updatedAt: timestamp };
  },
});

/* -------------------------------------------------------------------------- */
/* Profile and branding                                                         */
/* -------------------------------------------------------------------------- */

/**
 * The agency's own record — profile, branding and verification state.
 */
export const getAgencyProfile = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agency:update');

    const agency = await ctx.db.get(args.agencyId);
    if (!agency) {
      throw new ConvexError({ code: 'not-found', message: 'That agency does not exist.' });
    }

    const verifications = await ctx.db
      .query('agencyVerifications')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const latest = verifications.sort((a, b) => b.createdAt - a.createdAt)[0];

    return {
      id: agency._id as string,
      name: agency.name,
      slug: agency.slug,
      description: agency.description,
      logoUrl: agency.logoUrl,
      coverUrl: agency.coverUrl,
      contactEmail: agency.contactEmail,
      contactPhone: agency.contactPhone,
      address: agency.address,
      district: agency.district,
      isVerified: agency.isVerified,
      isActive: agency.isActive,
      commissionRate: agency.commissionRate,
      primaryColour: agency.primaryColour,
      secondaryColour: agency.secondaryColour,
      tagline: agency.tagline,
      websiteUrl: agency.websiteUrl,
      yearEstablished: agency.yearEstablished,
      registrationNumber: agency.registrationNumber,
      verifiedAt: agency.verifiedAt,
      verification: latest
        ? {
            id: latest._id as string,
            status: latest.status,
            registrationNumber: latest.registrationNumber,
            reviewNotes: latest.reviewNotes,
            submittedAt: latest.createdAt,
            reviewedAt: latest.reviewedAt,
          }
        : null,
      createdAt: agency.createdAt,
      updatedAt: agency.updatedAt,
    };
  },
});

/**
 * Update the agency's profile.
 *
 * The name and the slug are deliberately absent: an agency's name is its
 * identity, and changing it changes every link to it. That goes through the
 * platform so the old links can be kept working.
 */
export const updateAgencyProfile = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'agency:update');

    const input = args.input as {
      description?: string;
      contactEmail?: string;
      contactPhone?: string;
      address?: string;
      district?: string;
      websiteUrl?: string;
      yearEstablished?: number;
      registrationNumber?: string;
    };

    const patch: Record<string, unknown> = {};

    if (input.description !== undefined) patch.description = input.description;
    if (input.contactEmail !== undefined) patch.contactEmail = input.contactEmail;
    if (input.contactPhone !== undefined) patch.contactPhone = input.contactPhone;
    if (input.address !== undefined) patch.address = input.address;
    if (input.district !== undefined) patch.district = input.district;
    if (input.websiteUrl !== undefined) patch.websiteUrl = input.websiteUrl;
    if (input.yearEstablished !== undefined) patch.yearEstablished = input.yearEstablished;
    if (input.registrationNumber !== undefined) {
      patch.registrationNumber = input.registrationNumber;
    }

    if (Object.keys(patch).length === 0) {
      throw new ConvexError({ code: 'invalid', message: 'There is nothing to update.' });
    }

    patch.updatedAt = now();

    await ctx.db.patch(args.agencyId, patch);

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agency.profile.update',
      entityType: 'agency',
      entityId: args.agencyId,
      metadata: { fields: Object.keys(patch).filter((key) => key !== 'updatedAt') },
    });

    return { agencyId: args.agencyId };
  },
});

/**
 * Update the agency's logo and branding.
 *
 * Colours are checked here rather than in the schema because they are
 * presentation and the schema must not reject an agency that has not set one.
 */
export const updateAgencyBranding = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'agency:update');

    // Branding is a capability the plan buys. An agency without it keeps the
    // branding it already has — it simply cannot change it.
    await requireCapability(ctx, args.agencyId, 'branding', 'Branding');

    const input = args.input as {
      logoUrl?: string;
      coverImageUrl?: string;
      primaryColour?: string;
      secondaryColour?: string;
      tagline?: string;
    };

    const patch: Record<string, unknown> = {};

    if (input.logoUrl !== undefined) patch.logoUrl = input.logoUrl || undefined;
    if (input.coverImageUrl !== undefined) patch.coverUrl = input.coverImageUrl || undefined;
    if (input.tagline !== undefined) patch.tagline = input.tagline;

    for (const field of ['primaryColour', 'secondaryColour'] as const) {
      const colour = input[field];
      if (colour === undefined) continue;

      if (!/^#[0-9a-fA-F]{6}$/.test(colour)) {
        throw new ConvexError({
          code: 'invalid',
          message: 'Enter a colour as six hex digits, e.g. #1F6F5C',
        });
      }

      patch[field] = colour;
    }

    if (Object.keys(patch).length === 0) {
      throw new ConvexError({ code: 'invalid', message: 'There is nothing to update.' });
    }

    patch.updatedAt = now();

    await ctx.db.patch(args.agencyId, patch);

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agency.branding.update',
      entityType: 'agency',
      entityId: args.agencyId,
      metadata: { fields: Object.keys(patch).filter((key) => key !== 'updatedAt') },
    });

    return { agencyId: args.agencyId };
  },
});

/* -------------------------------------------------------------------------- */
/* Verification                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * Ask to be verified.
 *
 * An agency may have one request in flight at a time. A second request while
 * one is pending is refused, because two open requests would leave the
 * reviewer deciding which of them is the real one.
 */
export const requestVerification = mutation({
  args: {
    agencyId: v.id('agencies'),
    input: v.any(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'agency:update');

    const input = args.input as {
      registrationNumber?: string;
      registrationDocumentUrl?: string;
      taxDocumentUrl?: string;
      idDocumentUrl?: string;
      notes?: string;
    };

    if (
      !input.registrationNumber ||
      !input.registrationDocumentUrl ||
      !input.taxDocumentUrl ||
      !input.idDocumentUrl
    ) {
      throw new ConvexError({
        code: 'invalid',
        message: 'Upload your registration certificate, tax certificate and identity document.',
      });
    }

    const pending = await ctx.db
      .query('agencyVerifications')
      .withIndex('by_agency_status', (q) => q.eq('agencyId', args.agencyId).eq('status', 'pending'))
      .first();

    if (pending) {
      throw new ConvexError({
        code: 'conflict',
        message: 'You already have a verification request waiting for review.',
      });
    }

    const timestamp = now();

    const verificationId = await ctx.db.insert('agencyVerifications', {
      agencyId: args.agencyId,
      status: 'pending',
      registrationNumber: input.registrationNumber,
      registrationDocumentUrl: input.registrationDocumentUrl,
      taxDocumentUrl: input.taxDocumentUrl,
      idDocumentUrl: input.idDocumentUrl,
      notes: input.notes,
      submittedByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agency.verification.request',
      entityType: 'agencyVerification',
      entityId: verificationId,
      metadata: { registrationNumber: input.registrationNumber },
    });

    return { verificationId };
  },
});

/**
 * The verification requests waiting for a decision.
 *
 * This is the platform's queue, so it is the one screen in this module that
 * crosses the tenant boundary — and it is closed to anybody but platform
 * staff.
 */
export const listVerifications = query({
  args: {
    status: v.optional(v.union(v.literal('pending'), v.literal('approved'), v.literal('rejected'))),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const verifications = await ctx.db.query('agencyVerifications').collect();

    const filtered = args.status
      ? verifications.filter((verification) => verification.status === args.status)
      : verifications;

    return Promise.all(
      filtered
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(async (verification) => {
          const agency = await ctx.db.get(verification.agencyId);

          return {
            id: verification._id as string,
            agencyId: verification.agencyId as string,
            agencyName: agency?.name ?? 'Unknown agency',
            agencySlug: agency?.slug ?? '',
            isVerified: agency?.isVerified ?? false,
            status: verification.status,
            registrationNumber: verification.registrationNumber,
            registrationDocumentUrl: verification.registrationDocumentUrl,
            taxDocumentUrl: verification.taxDocumentUrl,
            idDocumentUrl: verification.idDocumentUrl,
            notes: verification.notes,
            reviewNotes: verification.reviewNotes,
            submittedAt: verification.createdAt,
            reviewedAt: verification.reviewedAt,
          };
        }),
    );
  },
});

/**
 * Decide a verification request.
 *
 * Approving sets the agency's verified flag and the time it was verified;
 * refusing leaves the agency unverified and says why, so the agency knows
 * what to fix.
 */
export const reviewVerification = mutation({
  args: {
    verificationId: v.id('agencyVerifications'),
    decision: v.union(v.literal('approved'), v.literal('rejected')),
    reviewNotes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'platform:configure');

    const verification = await ctx.db.get(args.verificationId);
    if (!verification) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That verification request does not exist.',
      });
    }

    if (verification.status !== 'pending') {
      throw new ConvexError({
        code: 'conflict',
        message: 'That request has already been decided.',
      });
    }

    if (args.decision === 'rejected' && !args.reviewNotes) {
      throw new ConvexError({
        code: 'invalid',
        message: 'Say why the request was refused so the agency can fix it.',
      });
    }

    const timestamp = now();

    await ctx.db.patch(args.verificationId, {
      status: args.decision,
      reviewNotes: args.reviewNotes,
      reviewedByUserId: user._id,
      reviewedAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(verification.agencyId, {
      isVerified: args.decision === 'approved',
      verifiedAt: args.decision === 'approved' ? timestamp : undefined,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: verification.agencyId,
      action: 'agency.verification.review',
      entityType: 'agencyVerification',
      entityId: args.verificationId,
      metadata: { decision: args.decision },
      severity: 'notice',
    });

    return { verificationId: args.verificationId, status: args.decision };
  },
});
