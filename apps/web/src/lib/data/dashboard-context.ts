import { rolePermissions, type Permission } from '@webinfo-net/business-logic';
import { AGENCY_ROLES, type AgencyRole } from '@webinfo-net/shared';

import { getSessionToken } from '@/lib/auth/session';

import { getCurrentAgency, type CurrentAgency } from './agency-repository';
import { convexQuery, isConvexConfigured } from './convex-client';

/**
 * Who is looking at the dashboard.
 *
 * Every dashboard page needs the same three things before it can render
 * anything: the person's name, the agency they belong to, and what they are
 * allowed to do. They are resolved once, here, so that a page does not have
 * to work that out for itself and so that two pages cannot disagree about it.
 */

/** The context a dashboard page renders inside. */
export interface DashboardContext {
  /** Whether a backend is configured at all. */
  configured: boolean;
  /** Whether somebody is signed in. */
  signedIn: boolean;
  /** The signed-in person's name. */
  userName: string;
  /** The signed-in person's profile photo. */
  userAvatarUrl?: string;
  /** The account role held by the signed-in person. */
  role: string;
  /** The agency they belong to, if any. */
  agency: CurrentAgency | null;
  /** What they may do inside that agency. */
  permissions: Permission[];
}

/**
 * Resolve the signed-in person's dashboard context.
 *
 * The permissions come from the agency role on the membership, plus the two
 * grants the membership can carry on top of it. This is the same rule the
 * backend applies, read from the same table — but the backend re-checks every
 * call regardless, because this value decides what to *show*, not what is
 * *allowed*.
 */
export async function getDashboardContext(): Promise<DashboardContext> {
  const configured = isConvexConfigured();

  if (!configured) {
    return {
      configured: false,
      signedIn: false,
      userName: 'Signed out',
      userAvatarUrl: undefined,
      role: 'customer',
      agency: null,
      permissions: [],
    };
  }

  const token = await getSessionToken();

  if (!token) {
    return {
      configured: true,
      signedIn: false,
      userName: 'Signed out',
      userAvatarUrl: undefined,
      role: 'customer',
      agency: null,
      permissions: [],
    };
  }

  const [account, agency] = await Promise.all([
    convexQuery<{ account: { fullName: string; role: string; avatarUrl?: string } } | null>(
      'auth:myAccount',
      {},
      token,
    ).catch(() => null),
    getCurrentAgency(),
  ]);

  return {
    configured: true,
    signedIn: Boolean(account),
    userName: account?.account.fullName ?? 'Signed in',
    userAvatarUrl: account?.account.avatarUrl,
    role: account?.account.role ?? 'customer',
    agency,
    permissions: agency ? permissionsFor(agency) : [],
  };
}

/**
 * The permissions that go with an agency membership.
 *
 * Mirrors `effectivePermissions` for the parts the browser can know: the
 * role's own grants, and the two the membership can add.
 */
export function permissionsFor(agency: CurrentAgency): Permission[] {
  const permissions = new Set<Permission>(rolePermissions(agencyRoleOf(agency.role)));

  if (agency.canManageListings) {
    permissions.add('property:publish');
    permissions.add('property:feature');
  }

  if (agency.canManageTeam) {
    permissions.add('team:manage');
    permissions.add('agency:update');
  }

  return [...permissions];
}

/**
 * The agency role a membership record names, or the most limited one.
 *
 * The role arrives as a plain string from the backend. A role the platform
 * does not recognise is treated as the most limited role rather than being
 * cast into one, so a new role added to the backend shows fewer links here
 * instead of more — which is the safe direction to be wrong in.
 */
function agencyRoleOf(role: string): AgencyRole {
  if (AGENCY_ROLES.includes(role as AgencyRole)) return role as AgencyRole;

  return 'agent';
}
