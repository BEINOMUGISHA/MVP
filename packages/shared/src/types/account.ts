/**
 * The account shape the clients are given.
 *
 * The website keeps the session in an httpOnly cookie and the phone keeps it
 * in the device's secure store, but both ask the platform for the same
 * account, and both describe it with this shape.
 */
export interface SessionUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: string;
  isVerified: boolean;
  kycStatus: string;
  avatarUrl?: string;
}

/** A stable emoji portrait used until someone uploads a profile photo. */
export function profileEmojiFor(name: string): string {
  const portraits = ['🧑🏽', '👩🏽', '👨🏽', '🧑🏿‍💼', '👩🏾‍💼', '👨🏾‍💼', '🧑🏻‍💻', '👩🏽‍💻'];
  let hash = 0;
  for (const character of name.trim()) {
    hash = (hash * 31 + character.codePointAt(0)!) >>> 0;
  }
  return portraits[hash % portraits.length]!;
}

/**
 * The first route an account should open after authentication.
 *
 * This keeps web and mobile on the same role-aware routing rule. Privileged
 * platform roles go to platform administration; agency roles go to the agency
 * workspace; marketplace customers stay in the public marketplace.
 */
export function dashboardDestinationForRole(role: string | null | undefined): string {
  if (
    role === 'platform-super-admin' ||
    role === 'platform-support-admin' ||
    role === 'platform-admin'
  ) {
    return '/admin';
  }

  if (
    role === 'agency-owner' ||
    role === 'agency-admin' ||
    role === 'agency-manager' ||
    role === 'property-manager' ||
    role === 'agent'
  ) {
    return '/dashboard';
  }

  if (role === 'landlord') return '/landlord';
  if (role === 'tenant') return '/tenant';

  return '/listings';
}
