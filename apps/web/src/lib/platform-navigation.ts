/** Navigation scope for the three platform account roles. */
export type PlatformNavigationScope = 'full' | 'support' | null;

/**
 * The legacy platform-admin role keeps the restricted, read-only platform
 * access profile until an explicit role migration. It must never inherit the
 * super-admin navigation.
 */
export function platformNavigationScopeForRole(role: string | null): PlatformNavigationScope {
  if (role === 'platform-super-admin') return 'full';
  if (role === 'platform-support-admin' || role === 'platform-admin') return 'support';
  return null;
}
