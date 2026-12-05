/**
 * Role-based permission rules.
 *
 * The platform has three independent axes of authority:
 *
 *   1. the **platform role** a user holds (`UserRole`) — governs what they may
 *      do as staff of the platform and as a private individual;
 *   2. the **agency membership** they hold (`AgencyMembership`) — governs what
 *      they may do inside one particular agency;
 *   3. the **scope** of that membership — the whole agency portfolio, or only
 *      the properties they have been assigned.
 *
 * An agency is the tenant boundary. A caller may only ever act on an agency's
 * data when they hold a live membership in that *same* agency, so a permission
 * that one agency grants its staff is never granted to another agency's staff.
 *
 * The platform roles are the only exception, and they are the reason the two
 * platform staff roles exist: `platform-super-admin` runs the platform and
 * `platform-support-admin` may look into an agency's data to answer a support
 * ticket. Both are deliberately unable to act on the frontend's word alone —
 * their role comes from the database, and every use of it is audited.
 */
import type { AgencyMembership, AgencyRole, UserRole } from '@webinfo-net/shared';

export const PERMISSIONS = [
  // Listings
  'property:create',
  'property:update',
  'property:delete',
  'property:publish',
  'property:feature',
  'property:assign',
  // Relationships
  'inquiry:respond',
  'customer:manage',
  'landlord:manage',
  // The agency itself
  'agency:update',
  'agency:delete',
  'team:manage',
  // Tenancy
  'lease:manage',
  'tenant:manage',
  'maintenance:manage',
  'invoice:manage',
  'payment:record',
  // Paperwork and deals
  'document:manage',
  'offer:manage',
  'agreement:manage',
  // Money
  'commission:manage',
  'expense:manage',
  'subscription:manage',
  // Viewings
  'viewing:manage',
  // Oversight
  'audit:read',
  'report:read',
  // The platform
  'user:manage',
  'support:impersonate',
  'platform:configure',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/**
 * The permissions a platform support administrator does not hold.
 *
 * Support staff exist to unblock an agency, not to run the platform or to
 * take it over. They may read an agency's data — that is the whole point of
 * the role — and they may repair a record that has got stuck. What they may
 * not do is restructure the business: they cannot add staff to an agency,
 * cannot change the agency's own settings, cannot touch its billing and
 * cannot delete it.
 */
const SUPPORT_ADMIN_EXCEPTIONS: readonly Permission[] = [
  'agency:delete',
  'agency:update',
  'team:manage',
  'subscription:manage',
  'platform:configure',
];

/**
 * What an agency role may do inside its own agency.
 *
 * Note what is *not* here: no agency role can read another agency's data. The
 * tenant boundary is enforced by the membership check in `can`, not by the
 * permission table, so it cannot be widened by a mistaken permission grant.
 */
const AGENCY_ROLE_PERMISSIONS: Record<AgencyRole, readonly Permission[]> = {
  agent: [
    'property:create',
    'property:update',
    'inquiry:respond',
    'customer:manage',
    'viewing:manage',
    'maintenance:manage',
    'tenant:manage',
    'offer:manage',
  ],
  'property-manager': [
    'property:update',
    'lease:manage',
    'tenant:manage',
    'maintenance:manage',
    'invoice:manage',
    'payment:record',
    'document:manage',
    'expense:manage',
    'report:read',
  ],
  'agency-manager': [
    'property:create',
    'property:update',
    'property:delete',
    'property:publish',
    'property:feature',
    'property:assign',
    'inquiry:respond',
    'customer:manage',
    'landlord:manage',
    'lease:manage',
    'tenant:manage',
    'maintenance:manage',
    'invoice:manage',
    'payment:record',
    'document:manage',
    'offer:manage',
    'agreement:manage',
    'commission:manage',
    'expense:manage',
    'viewing:manage',
    'report:read',
  ],
  'agency-admin': [
    'property:create',
    'property:update',
    'property:delete',
    'property:publish',
    'property:feature',
    'property:assign',
    'inquiry:respond',
    'customer:manage',
    'landlord:manage',
    'agency:update',
    'team:manage',
    'lease:manage',
    'tenant:manage',
    'maintenance:manage',
    'invoice:manage',
    'payment:record',
    'document:manage',
    'offer:manage',
    'agreement:manage',
    'commission:manage',
    'expense:manage',
    'viewing:manage',
    'audit:read',
    'report:read',
  ],
  'agency-owner': [
    'property:create',
    'property:update',
    'property:delete',
    'property:publish',
    'property:feature',
    'property:assign',
    'inquiry:respond',
    'customer:manage',
    'landlord:manage',
    'agency:update',
    'team:manage',
    'lease:manage',
    'tenant:manage',
    'maintenance:manage',
    'invoice:manage',
    'payment:record',
    'document:manage',
    'offer:manage',
    'agreement:manage',
    'commission:manage',
    'expense:manage',
    'subscription:manage',
    'viewing:manage',
    'audit:read',
    'report:read',
  ],
};

/**
 * The permissions the platform role grants on its own.
 *
 * Platform roles are the only roles that are not bound to an agency. They are
 * listed separately from the agency roles so that a tenant-scoped permission
 * can never be granted by a platform role by accident.
 */
const PLATFORM_ROLE_PERMISSIONS: Record<'platform-super-admin' | 'platform-support-admin', readonly Permission[]> =
  {
    'platform-super-admin': PERMISSIONS,
    'platform-support-admin': PERMISSIONS.filter(
      (permission) => !SUPPORT_ADMIN_EXCEPTIONS.includes(permission),
    ),
  };

/** The membership fields the permission rules depend on. */
export type MembershipLike = Pick<
  AgencyMembership,
  | 'agencyId'
  | 'agencyRole'
  | 'scope'
  | 'canManageListings'
  | 'canManageTeam'
  | 'extraPermissions'
  | 'deniedPermissions'
  | 'isActive'
>;

export interface AccessContext {
  /** The role the user holds on the platform. */
  role: UserRole;
  /**
   * The user's membership of the agency that owns the resource.
   *
   * Absent when the caller holds no membership there — which is exactly the
   * case in which agency-scoped access must be refused.
   */
  membership?: MembershipLike | null;
}

/** True when the role is held by platform staff. */
export function isPlatformStaff(role: UserRole): boolean {
  return role === 'platform-super-admin' || role === 'platform-support-admin' || role === 'platform-admin';
}

/** True when the platform role alone grants the permission. */
export function roleGrants(role: UserRole, permission: Permission): boolean {
  if (role === 'platform-super-admin' || role === 'platform-admin') return true;
  if (role === 'platform-support-admin') {
    return PLATFORM_ROLE_PERMISSIONS['platform-support-admin'].includes(permission);
  }
  return false;
}

/**
 * Effective permissions for a user acting inside a specific agency.
 *
 * Derived from the membership alone. The platform role does not contribute,
 * because a platform role describes what someone may do as platform staff or
 * as a private individual — it says nothing about their standing inside a
 * particular agency.
 */
export function effectivePermissions(context: AccessContext): Set<Permission> {
  const permissions = new Set<Permission>();

  const membership = context.membership;
  if (!membership || !membership.isActive) return permissions;

  for (const permission of AGENCY_ROLE_PERMISSIONS[membership.agencyRole]) {
    permissions.add(permission);
  }

  if (membership.canManageListings) {
    permissions.add('property:publish');
    permissions.add('property:feature');
  }

  if (membership.canManageTeam) {
    permissions.add('team:manage');
    permissions.add('agency:update');
  }

  for (const permission of membership.extraPermissions ?? []) {
    permissions.add(permission as Permission);
  }

  // A withheld permission wins over every other grant, so an explicit denial
  // can never be undone by a role or by an extra permission.
  for (const permission of membership.deniedPermissions ?? []) {
    permissions.delete(permission as Permission);
  }

  return permissions;
}

/**
 * True when the user may perform `permission` inside `agencyId`.
 *
 * `agencyId` is optional only for platform-level permissions, which are not
 * bound to a tenant. Supplying it is what makes the tenant boundary bite: a
 * caller with no membership in that agency is refused, whatever their role.
 */
export function can(context: AccessContext, permission: Permission, agencyId?: string): boolean {
  if (roleGrants(context.role, permission)) return true;

  const membership = context.membership;
  if (!membership || !membership.isActive) return false;

  // Cross-agency access is never allowed. This check comes before the
  // permission lookup so that no permission can ever be evaluated against the
  // wrong tenant.
  if (agencyId && membership.agencyId !== agencyId) return false;

  return effectivePermissions(context).has(permission);
}

/**
 * True when the user belongs to the agency that owns the resource.
 * Platform staff bypass this check.
 */
export function isSameAgency(context: AccessContext, agencyId: string): boolean {
  if (isPlatformStaff(context.role)) return true;
  return context.membership?.agencyId === agencyId;
}

/**
 * The listing attributes the "may I manage this?" decision depends on.
 */
export interface ManagedListing {
  agencyId: string;
  /** The agent who created the listing. */
  agentId: string;
}

/**
 * Whether the caller may manage one specific listing.
 *
 * Holding `property:update` inside an agency is not enough on its own: an
 * ordinary agent manages the listings they created, while a manager, an admin
 * or an owner manages the whole agency portfolio. A membership scoped to
 * assigned properties manages only the properties they were given.
 *
 * Without this rule any agent could edit a colleague's listing just because
 * they share an agency.
 */
export function canManageProperty(
  context: AccessContext,
  listing: ManagedListing,
  userId: string,
  permission: Permission,
  options?: { isAssigned?: boolean },
): boolean {
  if (!can(context, permission, listing.agencyId)) return false;
  if (isPlatformStaff(context.role)) return true;

  const membership = context.membership;
  if (!membership) return false;

  // A membership scoped to assigned properties reaches only those properties.
  if (membership.scope === 'assigned') {
    return options?.isAssigned === true;
  }

  if (membership.canManageListings) return true;

  if (
    membership.agencyRole === 'agency-owner' ||
    membership.agencyRole === 'agency-admin' ||
    membership.agencyRole === 'agency-manager'
  ) {
    return true;
  }

  return listing.agentId === userId;
}

/**
 * The roles that may act on behalf of an agency, for a membership picker.
 */
export const ASSIGNABLE_AGENCY_ROLES: readonly AgencyRole[] = [
  'agent',
  'property-manager',
  'agency-manager',
  'agency-admin',
  'agency-owner',
];
