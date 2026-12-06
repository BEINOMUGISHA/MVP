/**
 * The helpers the platform administration screens share.
 *
 * Every function in the `platform/` folder is reachable only by platform
 * staff, and the ones that change something are reachable only by a
 * super administrator. Those two gates live here so that no screen can
 * accidentally implement its own idea of who is allowed in.
 *
 * The rule the rest of the codebase already follows — every decision about
 * who may read or change something lives in the authorisation layer — is
 * obeyed here too. There is no permission check written inline in a handler.
 */
import { ConvexError } from 'convex/values';

import { requirePlatformPermission, requireUser, type UserDoc } from '../lib/auth.js';
import { writeAudit } from '../lib/audit.js';
import type { Ctx, Id, MutationCtx } from '../lib/types.js';

/**
 * The permissions that let somebody read the platform's own view.
 *
 * A reader sees everything across the tenant boundary: the analytics, the
 * audit trail, the queues. That is what support staff are for, and it is why
 * this is separate from the list of decisions below.
 */
export const PLATFORM_READ_PERMISSIONS = ['platform:read', 'audit:read', 'report:read'] as const;

/**
 * Require the caller to be a member of platform staff who may read.
 *
 * The check accepts any of the read permissions rather than a single one,
 * because the role that holds the authority is what matters, not which
 * particular permission it was granted under.
 */
export async function requirePlatformReader(ctx: Ctx, token?: string): Promise<UserDoc> {
  const user = await requireUser(ctx, token);

  for (const permission of PLATFORM_READ_PERMISSIONS) {
    try {
      await requirePlatformPermission(user, permission);
      return user;
    } catch {
      // Try the next one. The error is thrown only if none of them is held.
    }
  }

  throw new ConvexError({
    code: 'forbidden',
    message: 'You do not have permission to view the platform administration area.',
  });
}

/**
 * Require the caller to be a super administrator who may decide.
 *
 * The decisions are the actions that change the platform's record: a listing
 * is published, an agency is let in, money is returned, a dispute is closed.
 * They are separated from the reads on purpose.
 */
export async function requirePlatformDecider(ctx: Ctx, token?: string): Promise<UserDoc> {
  const user = await requirePlatformReader(ctx, token);

  const decisions = [
    'platform:moderate',
    'platform:approve',
    'platform:refund',
    'platform:reconcile',
    'platform:dispute',
    'platform:fraud',
    'platform:configure',
  ] as const;

  for (const permission of decisions) {
    try {
      await requirePlatformPermission(user, permission);
      return user;
    } catch {
      // Try the next one.
    }
  }

  throw new ConvexError({
    code: 'forbidden',
    message: 'Only a platform super administrator may take this action.',
  });
}

/**
 * Require the caller to hold one specific platform permission.
 *
 * Used where a screen needs one particular authority rather than the whole
 * decision set: reading a refund queue is one permission, deciding a refund
 * is another.
 */
export async function requirePlatformPermissionNamed(
  ctx: Ctx,
  token: string | undefined,
  permission: Parameters<typeof requirePlatformPermission>[1],
): Promise<UserDoc> {
  const user = await requireUser(ctx, token);
  await requirePlatformPermission(user, permission);
  return user;
}

/* -------------------------------------------------------------------------- */
/* Reading across the platform                                                 */
/* -------------------------------------------------------------------------- */

/** The name of an agency, for the rows that refer to one. */
export interface AgencyNameIndex {
  get(
    agencyId: string,
  ): { name: string; slug: string; isVerified: boolean; isActive: boolean } | undefined;
}

/**
 * An index of agencies by id, for labelling rows that refer to one.
 *
 * Every platform screen shows an agency's name rather than its id, and
 * loading the agencies once beats loading them once per row.
 */
export async function indexAgencies(ctx: Ctx): Promise<AgencyNameIndex> {
  const agencies = await ctx.db.query('agencies').collect();
  const byId = new Map(
    agencies.map((agency) => [
      agency._id as string,
      {
        name: agency.name,
        slug: agency.slug,
        isVerified: agency.isVerified,
        isActive: agency.isActive,
      },
    ]),
  );

  return {
    get: (agencyId) => byId.get(agencyId),
  };
}

/**
 * The name of a user, for the rows that refer to one.
 *
 * A deleted account is shown as such rather than as an empty space, so that
 * a reader can tell the difference between "nobody" and "somebody who left".
 */
export async function indexUsers(ctx: Ctx): Promise<Map<string, string>> {
  const users = await ctx.db.query('users').collect();
  return new Map(
    users.map((user) => [user._id as string, user.fullName || user.email || (user._id as string)]),
  );
}

/* -------------------------------------------------------------------------- */
/* Paging                                                                      */
/* -------------------------------------------------------------------------- */

/** How a list request is narrowed. */
export interface ListArgs {
  /** A search over the row's text. */
  search?: string;
  /** The page to return, counting from one. */
  page?: number;
  /** How many rows a page holds. */
  pageSize?: number;
}

/** A page of rows and the counts around it. */
export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
}

/**
 * Cut a list into a page.
 *
 * The whole list is filtered before it is cut, so that the counts describe
 * the filtered set rather than the page.
 */
export function paginate<T>(rows: T[], args: ListArgs): Page<T> {
  const pageSize = Math.min(Math.max(args.pageSize ?? 25, 1), 200);
  const page = Math.max(args.page ?? 1, 1);
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = (page - 1) * pageSize;

  return {
    rows: rows.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    pageCount,
  };
}

/**
 * Whether a row's text contains the search term.
 *
 * The search is case-insensitive and matches on any of the fields given, so
 * that an administrator can search a name, an email or a reference with the
 * same box.
 */
export function matchesSearch(search: string | undefined, fields: (string | undefined)[]): boolean {
  if (!search || search.trim() === '') return true;
  const needle = search.trim().toLowerCase();
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

/* -------------------------------------------------------------------------- */
/* Writing                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The record of a decision, ready to be written to the audit trail.
 *
 * The audit trail is append-only, so a decision that is not written here
 * leaves no trace. Every mutation in the platform administration area goes
 * through this.
 */
export async function recordDecision(
  ctx: MutationCtx,
  actor: UserDoc,
  decision: {
    action: string;
    entityType: string;
    entityId: string;
    agencyId?: Id<'agencies'>;
    targetUserId?: Id<'users'>;
    metadata?: Record<string, unknown>;
    severity?: 'info' | 'notice' | 'warning' | 'critical';
  },
): Promise<void> {
  await writeAudit(ctx, {
    actorUserId: actor._id,
    agencyId: decision.agencyId,
    action: decision.action,
    entityType: decision.entityType,
    entityId: decision.entityId,
    targetUserId: decision.targetUserId,
    metadata: decision.metadata,
    severity: decision.severity ?? 'notice',
    outcome: 'success',
  });
}
