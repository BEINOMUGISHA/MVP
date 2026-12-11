/**
 * Where each role lands.
 *
 * The platform's promise is that a signed-in person opens their own
 * dashboard and nobody else's. That promise is only worth something if it is
 * written down once and obeyed everywhere, so this file is the single place
 * that says which dashboard a role belongs to — and the backend, the website
 * and the phone all read it from here.
 *
 * The table is deliberately boring. A role, a kind of dashboard, the path to
 * it on the web, the path to it on the phone, and the name it goes by. No
 * logic, no branching on the caller's state, no reading of the database.
 * Everything that needs to know *which* dashboard somebody belongs to asks
 * this file; everything that needs to know *whether* they may have it asks
 * the authorisation layer, which is a different question and is answered in
 * `convex/lib/authorization.ts`.
 *
 * ## Why the phone and the web differ
 *
 * The phone carries a smaller part of the platform. It has the agency
 * workspace, the customer's own account and the public site, but it has no
 * platform console and no landlord area. A person whose dashboard exists only
 * on the web lands on their own account screen on the phone rather than being
 * sent somewhere they do not belong — the phone says what it can do, and the
 * web is where the platform is administered.
 *
 * ## Why a destination is never a decision the client makes
 *
 * The path is computed on the server, from the role and the memberships in
 * the database, and handed to the client. A browser that asked for a
 * different path would be asking for a different dashboard, which is exactly
 * the thing the table exists to prevent.
 */
import type { UserRole } from '../types/domain.js';

/**
 * The kinds of dashboard the platform has.
 *
 * - `platform` — the platform's own area: every agency, every queue.
 * - `agency` — one agency's workspace.
 * - `landlord` — the landlord's own properties and rent.
 * - `tenant` — the tenant's own lease and rent.
 * - `customer` — everybody else: saved properties, passes and viewings.
 */
export const DASHBOARD_KINDS = ['platform', 'agency', 'landlord', 'tenant', 'customer'] as const;

export type DashboardKind = (typeof DASHBOARD_KINDS)[number];

/** Where a role's dashboard is, on each surface. */
export interface DashboardDestination {
  /** Which kind of dashboard it is. */
  kind: DashboardKind;
  /** The path on the website. */
  web: string;
  /** The path in the mobile application. */
  mobile: string;
  /** The name of the dashboard, for a title or a link. */
  label: string;
}

/**
 * The dashboard each role belongs to.
 *
 * Read it with {@link dashboardDestinationFor}, which also knows that a
 * person who holds an agency role but no membership cannot open the agency
 * workspace yet.
 */
export const DASHBOARD_DESTINATIONS: Record<UserRole, DashboardDestination> = {
  /* Platform staff — the platform's own area, not any one agency's. */
  'platform-super-admin': {
    kind: 'platform',
    web: '/admin',
    mobile: '/profile',
    label: 'Platform administration',
  },
  'platform-support-admin': {
    kind: 'platform',
    web: '/admin',
    mobile: '/profile',
    label: 'Support console',
  },
  'platform-admin': {
    kind: 'platform',
    web: '/admin',
    mobile: '/profile',
    label: 'Platform administration',
  },

  /* Agency staff — one agency's workspace. */
  'agency-owner': {
    kind: 'agency',
    web: '/dashboard',
    mobile: '/workspace',
    label: 'Agency workspace',
  },
  'agency-admin': {
    kind: 'agency',
    web: '/dashboard',
    mobile: '/workspace',
    label: 'Agency workspace',
  },
  'agency-manager': {
    kind: 'agency',
    web: '/dashboard',
    mobile: '/workspace',
    label: 'Agency management',
  },
  'property-manager': {
    kind: 'agency',
    web: '/dashboard',
    mobile: '/workspace',
    label: 'Property management',
  },
  agent: {
    kind: 'agency',
    web: '/dashboard',
    mobile: '/workspace',
    label: 'Agent workspace',
  },

  /* People who use the platform without working for an agency. */
  landlord: {
    kind: 'landlord',
    web: '/account/landlord',
    mobile: '/profile',
    label: 'Your properties',
  },
  tenant: {
    kind: 'tenant',
    web: '/account/tenancy',
    mobile: '/tenancy',
    label: 'Your tenancy',
  },
  buyer: {
    kind: 'customer',
    web: '/account',
    mobile: '/saved',
    label: 'Your account',
  },
  'property-seeker': {
    kind: 'customer',
    web: '/account',
    mobile: '/saved',
    label: 'Your account',
  },
  customer: {
    kind: 'customer',
    web: '/account',
    mobile: '/saved',
    label: 'Your account',
  },
};

/** What the routing decision needs to know about the person. */
export interface DashboardRoutingInput {
  /** The role the account holds on the platform. */
  role: UserRole;
  /**
   * Whether the account holds a live membership in an agency.
   *
   * This matters for the agency roles. A person may register as an agent and
   * hold no membership at all until an agency invites them, and until then
   * there is no agency workspace for them to open.
   */
  hasAgencyMembership: boolean;
}

/**
 * The dashboard an account belongs to.
 *
 * Two rules, and only two:
 *
 * 1. A platform role goes to the platform's area. Staff of the platform
 *    administer the platform, and that is what they came for.
 * 2. An agency role goes to the agency workspace **when they are a member of
 *    an agency**. Without a membership they have no agency, so they land on
 *    their own account screen, which tells them so and tells them what to do
 *    about it.
 *
 * Everybody else — landlord, tenant, buyer — goes to the account area that
 * belongs to their role.
 */
export function dashboardDestinationFor(input: DashboardRoutingInput): DashboardDestination {
  const destination = DASHBOARD_DESTINATIONS[input.role];

  if (!destination) {
    // A role this build does not know about is treated as the most limited
    // kind of account rather than being cast into one. The safe direction to
    // be wrong in: they see their own account, not somebody else's.
    return DASHBOARD_DESTINATIONS.customer;
  }

  if (destination.kind === 'agency' && !input.hasAgencyMembership) {
    return DASHBOARD_DESTINATIONS.customer;
  }

  return destination;
}

/**
 * The paths each kind of dashboard may be sent to after signing in.
 *
 * This is what keeps a deep link from sending somebody into a dashboard that
 * is not theirs. A customer who clicks "save this property" while signed out
 * is sent back to the listing they were looking at; a customer cannot be
 * sent into the agency workspace, and an agent cannot be sent into the
 * platform console.
 */
const ALLOWED_LANDING_PREFIXES: Record<DashboardKind, readonly string[]> = {
  platform: ['/admin'],
  agency: ['/dashboard'],
  landlord: ['/account', '/listings', '/saved', '/wallet', '/viewings', '/passes', '/viewing-pass'],
  tenant: ['/account', '/listings', '/viewings', '/wallet', '/passes', '/viewing-pass'],
  customer: [
    '/account',
    '/listings',
    '/saved',
    '/wallet',
    '/viewings',
    '/passes',
    '/viewing-pass',
    '/compare',
    '/map',
  ],
};

/**
 * Whether a person may be sent to a path after signing in.
 *
 * A path that is not a path at all — an absolute URL, a protocol-relative
 * URL, a path with a scheme — is never allowed, because it would send the
 * person off the platform entirely.
 */
export function mayLandOn(destination: DashboardDestination, path: string | undefined): boolean {
  if (!path) return false;

  // Only a path on this site. Not `//evil.example`, not `https://evil.example`.
  if (!path.startsWith('/') || path.startsWith('//')) return false;

  const allowed = ALLOWED_LANDING_PREFIXES[destination.kind];

  return allowed.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}?`),
  );
}

/**
 * The path a person should be sent to after signing in.
 *
 * A requested path is honoured only when it belongs to their own dashboard;
 * otherwise they get the dashboard itself. This is the rule that turns a
 * deep link into a convenience rather than a door into somebody else's area.
 */
export function landingPathFor(destination: DashboardDestination, requested?: string): string {
  if (mayLandOn(destination, requested)) return requested!;

  return destination.web;
}
