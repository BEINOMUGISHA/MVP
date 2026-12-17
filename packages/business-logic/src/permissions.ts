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
 * Platform roles grant platform-level permissions only. Reading agency data
 * for support happens through audited platform functions; an agency-scoped
 * operation still requires an active membership in that agency.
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
  // The assistants
  'ai:use',
  'ai:configure',
  'ai:approve',
  'automation:manage',
  // Oversight
  'audit:read',
  'report:read',
  // The platform
  'user:manage',
  'support:impersonate',
  'platform:configure',
  /* ------------------------------------------------------------------ */
  /* Platform administration                                               */
  /* ------------------------------------------------------------------ */
  /**
   * Read across the tenant boundary.
   *
   * Granted to every member of platform staff: the platform's own analytics,
   * its revenue reports and its audit trail. Reading is what support staff
   * are for.
   */
  'platform:read',
  /**
   * Decide on the content of the marketplace.
   *
   * Property moderation, agent verification and landlord verification are
   * decisions that change what the public sees, so they are not delegated.
   */
  'platform:moderate',
  /**
   * Decide whether an agency may join the platform.
   */
  'platform:approve',
  /**
   * Decide on a refund. Money goes back to a payer only on this authority.
   */
  'platform:refund',
  /**
   * Sign off the platform's books.
   *
   * Reconciling is saying "the money in the provider's account is the money
   * in our account". It does not move money, but it is the statement the
   * platform's revenue rests on, so it is a decision rather than a reading.
   */
  'platform:reconcile',
  /**
   * Decide on a dispute between the parties of a deal.
   */
  'platform:dispute',
  /**
   * Triage fraud signals and act on them.
   */
  'platform:fraud',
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
 *
 * The same rule applies to the platform's own decisions. A support
 * administrator can *look* at a moderation queue, a refund queue or a dispute
 * — that is how they answer a ticket — but they cannot *decide* in one,
 * because a decision is a change to the platform's record of what is true.
 * A refund in particular moves money, and the authority to move the platform's
 * money is held by one role.
 *
 * Every permission listed here is therefore one that **changes** something.
 * The distinction is deliberate: read freely, write rarely.
 */
const SUPPORT_ADMIN_EXCEPTIONS: readonly Permission[] = [
  'user:manage',
  'support:impersonate',
  'platform:configure',
  'platform:moderate',
  'platform:approve',
  'platform:refund',
  'platform:reconcile',
  'platform:dispute',
  'platform:fraud',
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
    'ai:use',
  ],
  'property-manager': [
    'property:create',
    'property:update',
    'lease:manage',
    'tenant:manage',
    'maintenance:manage',
    'invoice:manage',
    'payment:record',
    'document:manage',
    'expense:manage',
    'report:read',
    'ai:use',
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
    'ai:use',
    'ai:approve',
    'automation:manage',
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
    'ai:use',
    'ai:approve',
    'automation:manage',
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
    'ai:use',
    'ai:approve',
    'ai:configure',
    'automation:manage',
  ],
};

/**
 * The permissions the platform role grants on its own.
 *
 * Platform roles are the only roles that are not bound to an agency. They are
 * listed separately from the agency roles so that a tenant-scoped permission
 * can never be granted by a platform role by accident.
 */
const PLATFORM_PERMISSIONS: readonly Permission[] = [
  'user:manage',
  'support:impersonate',
  'platform:configure',
  'platform:read',
  'platform:moderate',
  'platform:approve',
  'platform:refund',
  'platform:reconcile',
  'platform:dispute',
  'platform:fraud',
  'audit:read',
  'report:read',
];

const PLATFORM_ROLE_PERMISSIONS: Record<
  'platform-super-admin' | 'platform-support-admin' | 'platform-admin',
  readonly Permission[]
> = {
  'platform-super-admin': PLATFORM_PERMISSIONS,
  'platform-support-admin': PLATFORM_PERMISSIONS.filter(
    (permission) =>
      PLATFORM_PERMISSIONS.includes(permission) && !SUPPORT_ADMIN_EXCEPTIONS.includes(permission),
  ),
  // `platform-admin` is a legacy account role. Keep existing accounts able
  // to read platform operations while requiring an explicit migration to a
  // governed role before they can make platform decisions. In particular,
  // never let this compatibility role authorize refunds, moderation, role
  // changes, or configuration changes by itself.
  'platform-admin': PLATFORM_PERMISSIONS.filter(
    (permission) =>
      PLATFORM_PERMISSIONS.includes(permission) && !SUPPORT_ADMIN_EXCEPTIONS.includes(permission),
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
  return (
    role === 'platform-super-admin' ||
    role === 'platform-support-admin' ||
    role === 'platform-admin'
  );
}

/** True when the platform role alone grants the permission. */
export function roleGrants(role: UserRole, permission: Permission): boolean {
  if (role === 'platform-super-admin') {
    return PLATFORM_ROLE_PERMISSIONS['platform-super-admin'].includes(permission);
  }
  if (role === 'platform-support-admin' || role === 'platform-admin')
    return PLATFORM_ROLE_PERMISSIONS[role].includes(permission);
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
 * The permissions an agency role holds on its own.
 *
 * A convenience for the interface, which has to decide what to *show* before
 * the backend has confirmed anything — whether to offer the reports link, the
 * team link or the commission link.
 *
 * This is a hint, not a decision. The backend re-checks every call against the
 * caller's live membership, so hiding a link is a courtesy to the reader, not
 * the thing that keeps the data private. A membership that grants extra
 * permissions will show *fewer* links here than it really allows, which is the
 * safe direction to be wrong in.
 */
export function rolePermissions(agencyRole: AgencyRole): Permission[] {
  return [...AGENCY_ROLE_PERMISSIONS[agencyRole]];
}

/**
 * True when the user may perform `permission` inside `agencyId`.
 *
 * `agencyId` is optional only for platform-level permissions, which are not
 * bound to a tenant. Supplying it is what makes the tenant boundary bite: a
 * caller with no membership in that agency is refused, whatever their role.
 */
export function can(context: AccessContext, permission: Permission, agencyId?: string): boolean {
  if (agencyId === undefined) return roleGrants(context.role, permission);

  const membership = context.membership;
  if (!membership || !membership.isActive || membership.agencyId !== agencyId) return false;

  return effectivePermissions(context).has(permission);
}

/**
 * True when the user holds an active membership in the agency that owns the resource.
 */
export function isSameAgency(context: AccessContext, agencyId: string): boolean {
  return context.membership?.isActive === true && context.membership.agencyId === agencyId;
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

/**
 * The platform operations that only a super administrator may perform.
 *
 * Each of these ends in a decision that the platform's own records then
 * reflect: a listing is published, an agency is allowed in, money is returned,
 * a dispute is closed, a signal is confirmed, a setting is changed.
 *
 * They are gathered here so that the boundary between "look" and "decide" is
 * written down once rather than being rediscovered at each call site.
 */
export const PLATFORM_DECISIONS: readonly Permission[] = [
  'platform:moderate',
  'platform:approve',
  'platform:refund',
  'platform:reconcile',
  'platform:dispute',
  'platform:fraud',
  'platform:configure',
];

/**
 * The platform operations that any member of platform staff may perform.
 *
 * Support staff need these to do their job: they are the ones answering the
 * ticket that asks why a listing is not visible or what a payment's status
 * is.
 */
export const PLATFORM_READS: readonly Permission[] = ['platform:read', 'audit:read', 'report:read'];

/**
 * Whether the role may take platform decisions.
 *
 * A super administrator and the legacy `platform-admin` role may; a support
 * administrator may not. The check is made against the permission list
 * rather than against the role name so that the answer cannot drift away
 * from the matrix above.
 */
export function canDecidePlatform(role: UserRole): boolean {
  return PLATFORM_DECISIONS.every((permission) => roleGrants(role, permission));
}
