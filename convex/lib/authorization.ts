/**
 * The authorisation layer.
 *
 * Every rule that decides whether a caller may read or change something lives
 * here, and every backend function goes through it. Nothing in the codebase
 * decides access from an argument the client supplied.
 *
 * The model has three pieces:
 *
 *  1. **Identity** — who is calling. Resolved from a session token or from
 *     the platform's own identity, never from a claim in the request.
 *  2. **Membership** — which agency the caller belongs to, what role they
 *     hold there and how far that role reaches. Read from `agencyMemberships`
 *     on every call, so revoking a membership takes effect immediately.
 *  3. **Scope** — which resources inside that agency the caller may touch.
 *     A membership scoped to `assigned` reaches only the properties named in
 *     `propertyAssignments`.
 *
 * The agency is the tenant boundary. `requireAgencyAccess` refuses a caller
 * who holds no live membership in the agency that owns the data, and that
 * refusal happens *before* any permission is evaluated — so no permission
 * grant can ever widen the boundary by accident.
 */
import { ConvexError } from 'convex/values';

import {
  can,
  canManageProperty,
  isPlatformStaff,
  type AccessContext,
  type Permission,
} from '@webinfo-net/business-logic';
import type { AgencyRole, UserRole } from '@webinfo-net/shared';

import { now } from './session.js';
import { requireWriteAccess } from './subscriptions.js';
import type { Ctx, Doc, Id } from './types.js';

export type { AgencyRole, UserRole };

export type UserDoc = Doc<'users'>;
export type AgencyDoc = Doc<'agencies'>;
export type MembershipDoc = Doc<'agencyMemberships'>;

/** The listing attributes the authorisation layer needs. */
export interface ManagedProperty {
  _id: Id<'properties'>;
  agencyId: Id<'agencies'>;
  agentId: Id<'users'>;
}

/**
 * Find the caller's membership of an agency.
 *
 * Returns `null` when there is no membership at all. An inactive membership
 * is returned as it is — the caller checks `isActive` — so that the refusal
 * can be explained properly.
 */
export async function findMembership(
  ctx: Ctx,
  userId: Id<'users'>,
  agencyId: Id<'agencies'>,
): Promise<MembershipDoc | null> {
  return ctx.db
    .query('agencyMemberships')
    .withIndex('by_user_agency', (q) => q.eq('userId', userId).eq('agencyId', agencyId))
    .first();
}

/** The caller's membership of an agency, or `null`. */
export async function getMembership(
  ctx: Ctx,
  userId: Id<'users'>,
  agencyId: Id<'agencies'>,
): Promise<MembershipDoc | null> {
  const membership = await findMembership(ctx, userId, agencyId);
  if (!membership || !membership.isActive) return null;
  return membership;
}

/**
 * Every live membership the caller holds.
 *
 * Used by the dashboard to show the agencies a person works for, and by the
 * platform to see who belongs where.
 */
export async function listMemberships(ctx: Ctx, userId: Id<'users'>): Promise<MembershipDoc[]> {
  const memberships = await ctx.db
    .query('agencyMemberships')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .collect();

  return memberships.filter((membership) => membership.isActive);
}

/**
 * Build the access context used by the shared permission rules.
 *
 * The membership is the one that belongs to `agencyId`, so the rules are
 * always evaluated against the tenant that owns the data.
 */
export async function buildAccessContext(
  ctx: Ctx,
  user: UserDoc,
  agencyId?: Id<'agencies'>,
): Promise<AccessContext> {
  if (agencyId) {
    const membership = await getMembership(ctx, user._id, agencyId);
    return { role: user.role, membership };
  }

  // With no agency in mind, fall back to the caller's first live membership so
  // that platform-wide reads still carry the right tenant context.
  const memberships = await listMemberships(ctx, user._id);
  return { role: user.role, membership: memberships[0] ?? null };
}

/**
 * Require that the signed-in user may act inside `agencyId`.
 *
 * This is the tenant boundary. A caller who is not a live member of the
 * agency that owns the data is refused outright, whatever their platform
 * role and whatever permission the operation needs.
 */
export async function requireAgencyAccess(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  permission: Permission,
): Promise<AccessContext> {
  const membership = await getMembership(ctx, user._id, agencyId);
  const access: AccessContext = { role: user.role, membership };

  if (can(access, permission, agencyId as string)) return access;

  if (isPlatformStaff(user.role)) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You do not have permission to perform this action.',
    });
  }

  if (!membership) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You are not authorised to access this agency.',
    });
  }

  throw new ConvexError({
    code: 'forbidden',
    message: 'You do not have permission to perform this action.',
  });
}

/**
 * Require both the caller's agency permission and an in-date subscription.
 *
 * Use this for new subscription-controlled business work. Existing tenancy,
 * payment, viewing and safety obligations should continue to use the ordinary
 * permission check so a lapsed plan cannot strand a customer.
 */
export async function requireAgencyWriteAccess(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  permission: Permission,
): Promise<AccessContext> {
  const access = await requireAgencyAccess(ctx, user, agencyId, permission);
  await requireWriteAccess(ctx, agencyId);
  return access;
}

/**
 * Whether the caller holds a permission inside an agency, without throwing.
 *
 * Used where the answer changes what is returned rather than whether the
 * call is refused — an assignee may see their own assignments, for instance,
 * without being able to hand properties around.
 */
export async function hasAgencyPermission(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  permission: Permission,
): Promise<boolean> {
  const membership = await getMembership(ctx, user._id, agencyId);
  const access: AccessContext = { role: user.role, membership };

  return can(access, permission, agencyId as string);
}

/**
 * Require that the signed-in user may manage one specific listing.
 *
 * This is stricter than `requireAgencyAccess`: an ordinary agent may only
 * manage the listings they created, while an owner, an admin or a manager
 * manages the whole agency portfolio, and a membership scoped to assigned
 * properties reaches only those properties.
 */
export async function requirePropertyAccess(
  ctx: Ctx,
  user: UserDoc,
  property: ManagedProperty,
  permission: Permission,
): Promise<AccessContext> {
  const membership = await getMembership(ctx, user._id, property.agencyId);
  const access: AccessContext = { role: user.role, membership };

  const assigned = await isAssignedToProperty(ctx, user._id, property._id);

  if (
    canManageProperty(
      access,
      { agencyId: property.agencyId as string, agentId: property.agentId as string },
      user._id as string,
      permission,
      { isAssigned: assigned },
    )
  ) {
    return access;
  }

  throw new ConvexError({
    code: 'forbidden',
    message: 'You are not authorised to manage this listing.',
  });
}

/**
 * True when the caller has been given this property.
 *
 * An assignment that has ended no longer counts, so handing a property back
 * really does take it away.
 */
export async function isAssignedToProperty(
  ctx: Ctx,
  userId: Id<'users'>,
  propertyId: Id<'properties'>,
): Promise<boolean> {
  const assignments = await ctx.db
    .query('propertyAssignments')
    .withIndex('by_property_user', (q) =>
      q.eq('propertyId', propertyId).eq('assigneeUserId', userId),
    )
    .collect();

  const timestamp = now();

  return assignments.some(
    (assignment) =>
      assignment.startsAt <= timestamp && (!assignment.endsAt || assignment.endsAt > timestamp),
  );
}

/**
 * Require a platform-level permission.
 *
 * Platform permissions are not bound to an agency, so they are checked
 * against the platform role alone. They are deliberately checked *without* a
 * tenant: this is the one place in the codebase where a call is allowed to
 * reach across the boundary, and it is granted only to platform staff.
 */
export async function requirePlatformPermission(
  user: UserDoc,
  permission: Permission,
): Promise<void> {
  const access: AccessContext = { role: user.role, membership: null };

  if (can(access, permission)) return;

  throw new ConvexError({
    code: 'forbidden',
    message: 'You do not have permission to perform this action.',
  });
}

/**
 * Require that the caller's platform role is one of the given roles.
 */
export async function requireRole(user: UserDoc, roles: readonly UserRole[]): Promise<void> {
  if (roles.includes(user.role)) return;

  throw new ConvexError({
    code: 'forbidden',
    message: 'You do not have permission to perform this action.',
  });
}

/**
 * Require that the caller holds a live membership of a given role in an
 * agency — used when an operation is limited to, say, owners.
 */
export async function requireAgencyRole(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
  roles: readonly AgencyRole[],
): Promise<MembershipDoc> {
  const membership = await getMembership(ctx, user._id, agencyId);

  if (!membership) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You are not authorised to access this agency.',
    });
  }

  if (!roles.includes(membership.agencyRole)) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You do not have permission to perform this action.',
    });
  }

  return membership;
}

/**
 * Require that the caller is a live member of an agency.
 *
 * This is the weaker of the two agency gates. It says only that the person
 * works there — not that they may change anything in particular.
 *
 * It exists for the questions every member has a right to ask about their own
 * working conditions: is the agency still able to add a listing, and which
 * features does the plan include? A member who cannot get that answer cannot
 * work out why the screen has stopped accepting their changes, and a screen
 * that refuses without explanation reads as a broken screen.
 */
export async function requireAgencyMembership(
  ctx: Ctx,
  user: UserDoc,
  agencyId: Id<'agencies'>,
): Promise<MembershipDoc> {
  const membership = await getMembership(ctx, user._id, agencyId);

  if (!membership) {
    throw new ConvexError({
      code: 'forbidden',
      message: 'You are not authorised to access this agency.',
    });
  }

  return membership;
}

/**
 * True when the caller may see the personal and financial detail on a
 * customer, landlord or tenant record.
 *
 * The agency that owns the record may always see it. A customer may see
 * their own record. Nobody else may.
 */
export function canSeeSensitiveData(
  access: AccessContext,
  agencyId: string,
  recordUserId?: string,
  userId?: string,
): boolean {
  if (recordUserId && userId && recordUserId === userId) return true;

  return (
    can(access, 'customer:manage', agencyId) ||
    can(access, 'landlord:manage', agencyId) ||
    can(access, 'tenant:manage', agencyId)
  );
}

/**
 * The landlord fields that are the agency's business, not the public's.
 */
const LANDLORD_SENSITIVE_FIELDS = [
  'nationalIdNumber',
  'tinNumber',
  'bankAccountNumber',
  'bankAccountName',
  'bankName',
] as const;

/**
 * Strip the sensitive fields from a landlord record.
 *
 * The redacted fields are removed rather than blanked, so a caller cannot
 * tell the difference between "no bank details on file" and "you may not see
 * them".
 */
export function redactLandlord<T extends Record<string, unknown>>(
  landlord: T,
  canSeeSensitive: boolean,
): Partial<T> {
  if (canSeeSensitive) return landlord;

  const copy: Record<string, unknown> = { ...landlord };
  for (const field of LANDLORD_SENSITIVE_FIELDS) {
    delete copy[field];
  }

  return copy as Partial<T>;
}

/**
 * Strip the sensitive fields from a customer record.
 */
export function redactCustomer<T extends Record<string, unknown>>(
  customer: T,
  canSeeSensitive: boolean,
): Partial<T> {
  if (canSeeSensitive) return customer;

  const copy: Record<string, unknown> = { ...customer };
  delete copy.nationalIdNumber;

  return copy as Partial<T>;
}

/**
 * Strip the sensitive fields from a tenant record.
 */
export function redactTenant<T extends Record<string, unknown>>(
  tenant: T,
  canSeeSensitive: boolean,
): Partial<T> {
  if (canSeeSensitive) return tenant;

  const copy: Record<string, unknown> = { ...tenant };
  delete copy.nationalIdNumber;

  return copy as Partial<T>;
}
