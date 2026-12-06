/**
 * Agencies: the approvals queue and the list of every agency.
 *
 * An agency is the tenant boundary. Until it is approved it cannot list
 * anything, and the approval is the platform's first decision about a
 * business it has never met. The queue is therefore the screen that matters
 * most on this side of the platform.
 */
import { v } from 'convex/values';
import { ConvexError } from 'convex/values';

import { now } from '../lib/auth.js';
import { mutation, query } from '../lib/types.js';
import {
  indexAgencies,
  matchesSearch,
  paginate,
  recordDecision,
  requirePlatformDecider,
  requirePlatformReader,
  type ListArgs,
} from './lib.js';

/**
 * Every agency, with the state of its approval and its subscription.
 *
 * The list is the administrator's map of the platform: how many agencies
 * there are, which of them are working and which are waiting for something.
 */
export const listAgencies = query({
  args: {
    token: v.optional(v.string()),
    /** Narrows the list to one approval status. */
    status: v.optional(v.string()),
    /** Narrows the list to active or inactive agencies. */
    active: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [agencies, verifications, subscriptions, memberships] = await Promise.all([
      ctx.db.query('agencies').collect(),
      ctx.db.query('agencyVerifications').collect(),
      ctx.db.query('subscriptions').collect(),
      ctx.db.query('agencyMemberships').collect(),
    ]);

    const verificationByAgency = new Map<string, (typeof verifications)[number]>();
    for (const verification of verifications) {
      // The newest request for an agency is the one that counts.
      const existing = verificationByAgency.get(verification.agencyId as string);
      if (!existing || verification.createdAt > existing.createdAt) {
        verificationByAgency.set(verification.agencyId as string, verification);
      }
    }

    const subscriptionByAgency = new Map<string, (typeof subscriptions)[number]>();
    for (const subscription of subscriptions) {
      subscriptionByAgency.set(subscription.agencyId as string, subscription);
    }

    const memberCount = new Map<string, number>();
    for (const membership of memberships) {
      if (!membership.isActive) continue;
      const key = membership.agencyId as string;
      memberCount.set(key, (memberCount.get(key) ?? 0) + 1);
    }

    const rows = agencies.map((agency) => {
      const verification = verificationByAgency.get(agency._id as string);
      const subscription = subscriptionByAgency.get(agency._id as string);

      return {
        id: agency._id as string,
        name: agency.name,
        slug: agency.slug,
        contactEmail: agency.contactEmail,
        contactPhone: agency.contactPhone,
        district: agency.district,
        isVerified: agency.isVerified,
        isActive: agency.isActive,
        commissionRate: agency.commissionRate,
        approvalStatus: verification?.status ?? (agency.isVerified ? 'approved' : 'unsubmitted'),
        registrationNumber: verification?.registrationNumber,
        submittedAt: verification?.createdAt,
        reviewedAt: verification?.reviewedAt,
        reviewNotes: verification?.reviewNotes,
        subscriptionStatus: subscription?.status,
        subscriptionPlan: subscription?.planName,
        memberCount: memberCount.get(agency._id as string) ?? 0,
        createdAt: agency.createdAt,
      };
    });

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.approvalStatus !== args.status) return false;
      if (args.active === 'active' && !row.isActive) return false;
      if (args.active === 'inactive' && row.isActive) return false;
      return matchesSearch(args.search, [
        row.name,
        row.contactEmail,
        row.slug,
        row.registrationNumber,
      ]);
    });

    return paginate(
      filtered.sort((a, b) => b.createdAt - a.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * The approvals queue.
 *
 * Only the agencies that have actually asked to be let in. The queue is
 * sorted so that the request that has been waiting longest comes first.
 */
export const listApprovals = query({
  args: {
    token: v.optional(v.string()),
    /** Narrows the queue to one status. */
    status: v.optional(v.string()),
    search: v.optional(v.string()),
    page: v.optional(v.number()),
    pageSize: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [verifications, agencies, users] = await Promise.all([
      ctx.db.query('agencyVerifications').collect(),
      ctx.db.query('agencies').collect(),
      ctx.db.query('users').collect(),
    ]);

    const agencyById = new Map(agencies.map((agency) => [agency._id as string, agency]));
    const userById = new Map(users.map((user) => [user._id as string, user]));

    const rows = verifications.map((verification) => {
      const agency = agencyById.get(verification.agencyId as string);
      const submitter = userById.get(verification.submittedByUserId as string);
      const reviewer = verification.reviewedByUserId
        ? userById.get(verification.reviewedByUserId as string)
        : undefined;

      return {
        id: verification._id as string,
        agencyId: verification.agencyId as string,
        agencyName: agency?.name ?? 'Unknown agency',
        agencySlug: agency?.slug ?? '',
        contactEmail: agency?.contactEmail ?? '',
        contactPhone: agency?.contactPhone ?? '',
        district: agency?.district,
        status: verification.status,
        registrationNumber: verification.registrationNumber,
        registrationDocumentUrl: verification.registrationDocumentUrl,
        taxDocumentUrl: verification.taxDocumentUrl,
        idDocumentUrl: verification.idDocumentUrl,
        notes: verification.notes,
        reviewNotes: verification.reviewNotes,
        submittedBy: submitter?.fullName ?? 'Unknown',
        submittedByUserId: verification.submittedByUserId as string,
        reviewedBy: reviewer?.fullName,
        reviewedAt: verification.reviewedAt,
        /** How long the request has been waiting, in days. */
        waitingDays: Math.floor((now() - verification.createdAt) / 86_400_000),
        createdAt: verification.createdAt,
      };
    });

    const filtered = rows.filter((row) => {
      if (args.status && args.status !== 'all' && row.status !== args.status) return false;
      return matchesSearch(args.search, [row.agencyName, row.contactEmail, row.registrationNumber]);
    });

    // The requests that have been waiting longest come first.
    return paginate(
      filtered.sort((a, b) => a.createdAt - b.createdAt),
      args as ListArgs,
    );
  },
});

/**
 * Decide on an agency's request to join the platform.
 *
 * Approving an agency makes it a verified business: its listings can go
 * live and its agents can trade. That is the point of no return on this
 * screen, which is why the decision is written to the audit trail with the
 * reason attached.
 */
export const decideApproval = mutation({
  args: {
    token: v.optional(v.string()),
    verificationId: v.id('agencyVerifications'),
    /** The decision being made. */
    decision: v.union(v.literal('approved'), v.literal('rejected')),
    /** Why. Shown to the agency when a request is turned down. */
    reviewNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const verification = await ctx.db.get(args.verificationId);
    if (!verification) {
      throw new ConvexError({ code: 'not-found', message: 'That request no longer exists.' });
    }

    if (verification.status !== 'pending') {
      throw new ConvexError({
        code: 'invalid-argument',
        message: 'That request has already been decided.',
      });
    }

    const agency = await ctx.db.get(verification.agencyId);
    if (!agency) {
      throw new ConvexError({ code: 'not-found', message: 'That agency no longer exists.' });
    }

    const timestamp = now();

    await ctx.db.patch(args.verificationId, {
      status: args.decision,
      reviewNotes: args.reviewNotes,
      reviewedByUserId: actor._id,
      reviewedAt: timestamp,
      updatedAt: timestamp,
    });

    // Approving an agency verifies it. Turning one down leaves it
    // unverified and inactive, so that it cannot list while it is not on the
    // platform.
    await ctx.db.patch(agency._id, {
      isVerified: args.decision === 'approved',
      isActive: args.decision === 'approved',
      updatedAt: timestamp,
    });

    await recordDecision(ctx, actor, {
      action: `agency.approval.${args.decision}`,
      entityType: 'agencyVerification',
      entityId: args.verificationId as string,
      agencyId: agency._id,
      metadata: {
        agencyName: agency.name,
        registrationNumber: verification.registrationNumber,
        reviewNotes: args.reviewNotes,
      },
      severity: 'notice',
    });

    return { agencyId: agency._id as string, status: args.decision };
  },
});

/**
 * Turn an agency on or off.
 *
 * Switching an agency off does not delete anything. Its listings stop
 * appearing, its members stop working, and it can be switched back on — the
 * difference between a pause and a closure.
 */
export const setAgencyActive = mutation({
  args: {
    token: v.optional(v.string()),
    agencyId: v.id('agencies'),
    isActive: v.boolean(),
    /** Why the agency is being switched on or off. */
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const actor = await requirePlatformDecider(ctx, args.token);

    const agency = await ctx.db.get(args.agencyId);
    if (!agency) {
      throw new ConvexError({ code: 'not-found', message: 'That agency no longer exists.' });
    }

    await ctx.db.patch(args.agencyId, {
      isActive: args.isActive,
      updatedAt: now(),
    });

    await recordDecision(ctx, actor, {
      action: args.isActive ? 'agency.activate' : 'agency.deactivate',
      entityType: 'agency',
      entityId: args.agencyId as string,
      agencyId: args.agencyId,
      metadata: { agencyName: agency.name, reason: args.reason },
      severity: 'warning',
    });

    return { agencyId: args.agencyId as string, isActive: args.isActive };
  },
});

/**
 * The count of agencies in each state.
 *
 * Used by the overview screen, where the counts are shown as a row of
 * figures rather than as a table.
 */
export const approvalCounts = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requirePlatformReader(ctx, args.token);

    const [agencies, verifications, agencyIndex] = await Promise.all([
      ctx.db.query('agencies').collect(),
      ctx.db.query('agencyVerifications').collect(),
      indexAgencies(ctx),
    ]);

    const latest = new Map<string, string>();
    for (const verification of verifications) {
      latest.set(verification.agencyId as string, verification.status);
    }

    let pending = 0;
    let approved = 0;
    let rejected = 0;
    let unsubmitted = 0;

    for (const agency of agencies) {
      const status = latest.get(agency._id as string) ?? 'unsubmitted';
      if (status === 'pending') pending += 1;
      else if (status === 'approved') approved += 1;
      else if (status === 'rejected') rejected += 1;
      else unsubmitted += 1;
    }

    void agencyIndex;

    return { pending, approved, rejected, unsubmitted, total: agencies.length };
  },
});
