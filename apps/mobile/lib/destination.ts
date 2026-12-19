import type { DashboardDestination } from '@webinfo-net/shared';

/**
 * The screens the phone opens for a role.
 *
 * The destinations are written in the shared table as plain paths, and the
 * router wants its own typed paths. This is the one place the two are
 * translated, so the mapping is read in one place rather than guessed at in
 * every screen that redirects.
 *
 * The module deliberately imports nothing from the phone's own libraries: it
 * is a pure mapping, and the test suite can hold it to account without
 * standing the whole application up.
 */
export type MobileRoute = '/workspace' | '/tenancy' | '/saved' | '/profile' | '/admin' | '/(tabs)';

/** The screen a dashboard names, as the router understands it. */
export function mobileRouteFor(destination: DashboardDestination | null | undefined): MobileRoute {
  switch (destination?.mobile) {
    case '/workspace':
      return '/workspace';
    case '/tenancy':
      return '/tenancy';
    case '/saved':
      return '/saved';
    case '/profile':
      return '/profile';
    case '/admin':
      return '/admin';
    default:
      return '/(tabs)';
  }
}
