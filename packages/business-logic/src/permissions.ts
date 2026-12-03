/**
 * Role-based permission rules.
 *
 * The platform has two independent axes of authority:
 *   1. the *platform role* a user holds (`UserRole`), and
 *   2. the *agency membership* they hold (`AgentProfile`).
 *
 * A user can only act on an agency's data when both axes allow it, and an
 * agency is always the tenant boundary — no agency can read another's data.
 */
import type { AgentProfile, UserRole } from '@webinfo-net/shared';

export const PERMISSIONS = [
  'property:create',
  'property:update',
  'property:delete',
  'property:publish',
  'property:feature',
  'inquiry:respond',
  'agency:update',
  'team:manage',
  'lease:manage',
  'payment:record',
  'maintenance:manage',
  'tenant:manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** What a platform role is allowed to do on its own. */
const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  customer: [],
  agent: [
    'property:create',
    'property:update',
    'inquiry:respond',
    'maintenance:manage',
    'tenant:manage',
  ],
  'agency-owner': [
    'property:create',
    'property:update',
    'property:delete',
    'property:publish',
    'property:feature',
    'inquiry:respond',
    'agency:update',
    'team:manage',
    'lease:manage',
    'payment:record',
    'maintenance:manage',
    'tenant:manage',
  ],
  'agency-admin': [
    'property:create',
    'property:update',
    'property:delete',
    'property:publish',
    'inquiry:respond',
    'agency:update',
    'team:manage',
    'lease:manage',
    'payment:record',
    'maintenance:manage',
    'tenant:manage',
  ],
  'platform-admin': PERMISSIONS,
};

/** Permissions granted by an agency membership. */
const MEMBERSHIP_PERMISSIONS: readonly Permission[] = [
  'property:create',
  'property:update',
  'property:publish',
  'inquiry:respond',
  'maintenance:manage',
  'tenant:manage',
  'lease:manage',
  'payment:record',
];

export interface AccessContext {
  /** The role the user holds on the platform. */
  role: UserRole;
  /** The user's membership in the agency that owns the resource, if any. */
  agencyProfile?: Pick<
    AgentProfile,
    'agencyId' | 'roles' | 'canManageListings' | 'canManageTeam' | 'isActive'
  > | null;
}

/** True when the platform role alone grants the permission. */
export function roleGrants(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Effective permissions for a user acting inside a specific agency.
 *
 * Platform admins hold every permission. For everyone else the result is the
 * union of what their role allows and what their agency membership grants.
 */
export function effectivePermissions(context: AccessContext): Set<Permission> {
  const permissions = new Set<Permission>(ROLE_PERMISSIONS[context.role]);

  const profile = context.agencyProfile;
  if (profile?.isActive) {
    for (const permission of MEMBERSHIP_PERMISSIONS) {
      permissions.add(permission);
    }
    if (profile.canManageListings) {
      permissions.add('property:publish');
      permissions.add('property:feature');
    }
    if (profile.canManageTeam) {
      permissions.add('team:manage');
      permissions.add('agency:update');
    }
    for (const role of profile.roles) {
      for (const permission of ROLE_PERMISSIONS[role]) {
        permissions.add(permission);
      }
    }
  }

  return permissions;
}

/** True when the user may perform `permission` inside `agencyId`. */
export function can(context: AccessContext, permission: Permission, agencyId?: string): boolean {
  if (context.role === 'platform-admin') return true;

  const profile = context.agencyProfile;
  if (!profile) return false;

  // Cross-agency access is never allowed.
  if (agencyId && profile.agencyId !== agencyId) return false;

  return effectivePermissions(context).has(permission);
}

/**
 * True when the user belongs to the agency that owns the resource.
 * Platform admins bypass this check.
 */
export function isSameAgency(context: AccessContext, agencyId: string): boolean {
  if (context.role === 'platform-admin') return true;
  return context.agencyProfile?.agencyId === agencyId;
}
