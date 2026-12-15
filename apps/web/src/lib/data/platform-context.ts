import { getSessionToken } from '@/lib/auth/session';

import { convexQuery, isConvexConfigured } from './convex-client';

/**
 * Who is looking at the platform's own screens.
 *
 * The SaaS administrator's area is separate from the agency dashboard: it
 * shows every agency on the platform rather than one, and it is read by
 * platform staff rather than by an agency's owner.
 *
 * The check here decides what to *show*. The backend re-checks every call,
 * because a screen that shows the wrong thing is a nuisance and a screen that
 * allows the wrong thing is a breach.
 */

/** The platform's own role. */
export type PlatformRole = 'platform-super-admin' | 'platform-support-admin' | 'platform-admin';

/** The roles that may administer the platform. */
const PLATFORM_ROLES: readonly PlatformRole[] = [
  'platform-super-admin',
  'platform-support-admin',
  'platform-admin',
];

/** The context the platform's screens render inside. */
export interface PlatformContext {
  /** Whether a backend is configured at all. */
  configured: boolean;
  /** Whether somebody is signed in. */
  signedIn: boolean;
  /** The signed-in person's name. */
  userName: string;
  /** Their platform role, when they hold one. */
  role: string | null;
  /** Whether they may administer the platform. */
  isPlatformStaff: boolean;
  /** Whether the account is the platform super administrator. */
  isSuperAdmin: boolean;
}

/**
 * Resolve the signed-in person's platform context.
 */
export async function getPlatformContext(): Promise<PlatformContext> {
  if (!isConvexConfigured()) {
    return {
      configured: false,
      signedIn: false,
      userName: 'Signed out',
      role: null,
      isPlatformStaff: false,
      isSuperAdmin: false,
    };
  }

  const token = await getSessionToken();

  if (!token) {
    return {
      configured: true,
      signedIn: false,
      userName: 'Signed out',
      role: null,
      isPlatformStaff: false,
      isSuperAdmin: false,
    };
  }

  const account = await convexQuery<{ account: { fullName: string; role: string } } | null>(
    'auth:myAccount',
    {},
    token,
  ).catch(() => null);

  if (!account) {
    return {
      configured: true,
      signedIn: false,
      userName: 'Signed out',
      role: null,
      isPlatformStaff: false,
      isSuperAdmin: false,
    };
  }

  const role = account.account.role;

  return {
    configured: true,
    signedIn: true,
    userName: account.account.fullName,
    role,
    isPlatformStaff: PLATFORM_ROLES.includes(role as PlatformRole),
    isSuperAdmin: role === 'platform-super-admin',
  };
}
