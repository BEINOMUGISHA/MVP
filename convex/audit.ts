import { v } from 'convex/values';

import { requireAgencyAccess, requirePlatformPermission, requireUser } from './lib/auth';
import { query } from './lib/types';

/**
 * Reading the audit trail.
 *
 * The trail itself is written by `lib/audit.ts` and is append-only — nothing
 * in the codebase updates or deletes a row. These queries are the only way
 * back into it.
 *
 * An agency's trail belongs to that agency: reading it needs `audit:read`
 * inside that agency. Platform staff may read the trail across agencies,
 * which is the one deliberate crossing of the tenant boundary, and every
 * read of it is recorded.
 */

/**
 * An agency's audit trail, newest first.
 */
export const listAuditLogs = query({
  args: {
    agencyId: v.id('agencies'),
    limit: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'audit:read');

    const logs = await ctx.db
      .query('auditLogs')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return logs
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, args.limit ?? 100)
      .map((log) => ({
        id: log._id as string,
        actorUserId: log.actorUserId as string,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        metadata: log.metadata,
        severity: log.severity,
        outcome: log.outcome,
        ipAddress: log.ipAddress,
        createdAt: log.createdAt,
      }));
  },
});

/**
 * Everything that happened to one thing, whoever did it.
 *
 * This is the "who touched this record?" view. It is scoped to the agency
 * that owns the record, so it cannot be used to follow a trail out of the
 * tenant.
 */
export const listEntityHistory = query({
  args: {
    entityType: v.string(),
    entityId: v.string(),
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'audit:read');

    const logs = await ctx.db
      .query('auditLogs')
      .withIndex('by_entity', (q) =>
        q.eq('entityType', args.entityType).eq('entityId', args.entityId),
      )
      .collect();

    return logs
      .filter((log) => log.agencyId === args.agencyId)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((log) => ({
        id: log._id as string,
        actorUserId: log.actorUserId as string,
        action: log.action,
        outcome: log.outcome,
        severity: log.severity,
        metadata: log.metadata,
        createdAt: log.createdAt,
      }));
  },
});

/**
 * The trail across every agency.
 *
 * Platform staff only. The platform support role may read it to answer a
 * support ticket; the ability to change the platform itself is a separate
 * permission and is not granted here.
 */
export const listPlatformAuditLogs = query({
  args: {
    limit: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requirePlatformPermission(user, 'audit:read');

    const logs = await ctx.db.query('auditLogs').collect();

    return logs
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, args.limit ?? 200)
      .map((log) => ({
        id: log._id as string,
        agencyId: log.agencyId,
        actorUserId: log.actorUserId as string,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        outcome: log.outcome,
        severity: log.severity,
        createdAt: log.createdAt,
      }));
  },
});

/**
 * The security events on an account.
 *
 * A user may read their own sign-in history. So may platform staff, and so
 * may an agency that has to answer a "was this me?" question about one of
 * its own staff.
 */
export const listAuthEvents = query({
  args: {
    userId: v.optional(v.id('users')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const targetId = args.userId ?? user._id;

    // Reading somebody else's security history needs platform authority or
    // a membership of the agency that employs them.
    if (targetId !== user._id) {
      const theirMemberships = await ctx.db
        .query('agencyMemberships')
        .withIndex('by_user', (q) => q.eq('userId', targetId))
        .collect();

      let sharesAgency = false;

      for (const membership of theirMemberships) {
        const mine = await ctx.db
          .query('agencyMemberships')
          .withIndex('by_agency_user', (q) =>
            q.eq('agencyId', membership.agencyId).eq('userId', user._id),
          )
          .first();

        if (mine && mine.isActive) {
          sharesAgency = true;
          break;
        }
      }

      if (!sharesAgency) {
        await requirePlatformPermission(user, 'audit:read');
      }
    }

    const events = await ctx.db
      .query('authEvents')
      .withIndex('by_user', (q) => q.eq('userId', targetId))
      .collect();

    return events
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((event) => ({
        id: event._id as string,
        event: event.event,
        channel: event.channel,
        success: event.success,
        ipAddress: event.ipAddress,
        createdAt: event.createdAt,
      }));
  },
});
