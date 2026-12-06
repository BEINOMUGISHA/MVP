import { CAPABILITY_CATALOGUE } from '@webinfo-net/business-logic';
import { PLAN_LIMIT_KEYS, type PlanCapability, type PlanLimitKey } from '@webinfo-net/shared';

/**
 * Turning a subscription into something a person can read.
 *
 * The backend stores statuses as short machine strings. The agency and the
 * platform administrator both read them, and they must never be spelled two
 * different ways — so the mapping lives here and is used by both.
 */

/** A readable label for a status, and the tone to draw it in. */
export interface SubscriptionStatusPresentation {
  /** The words to show. */
  label: string;
  /** The colour family to draw it in. */
  tone: 'success' | 'warning' | 'danger' | 'neutral' | 'info';
}

const SUBSCRIPTION_STATUS_PRESENTATION: Record<string, SubscriptionStatusPresentation> = {
  trialing: { label: 'On trial', tone: 'info' },
  active: { label: 'Active', tone: 'success' },
  'past-due': { label: 'Payment due', tone: 'danger' },
  grace: { label: 'In grace', tone: 'warning' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'danger' },
};

/**
 * The label and tone for a subscription status.
 */
export function presentSubscriptionStatus(status: string): SubscriptionStatusPresentation {
  const known = SUBSCRIPTION_STATUS_PRESENTATION[status];

  if (known) return known;

  return {
    label: status
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' '),
    tone: 'neutral',
  };
}

/**
 * The tone as a badge variant name.
 */
export function subscriptionBadgeVariant(
  tone: SubscriptionStatusPresentation['tone'],
): 'default' | 'action' | 'gold' | 'soft' | 'neutral' | 'outline' | 'danger' | 'warning' {
  switch (tone) {
    case 'success':
      return 'soft';
    case 'warning':
      return 'warning';
    case 'danger':
      return 'danger';
    case 'info':
      return 'outline';
    default:
      return 'neutral';
  }
}

/** The human name of each allowance. */
export const SUBSCRIPTION_LIMIT_LABELS: Record<PlanLimitKey, string> = {
  maxProperties: 'Properties',
  maxActiveListings: 'Published listings',
  maxTeamMembers: 'Team members',
  maxBranches: 'Branches',
  maxLandlords: 'Landlord records',
  maxViewingsPerMonth: 'Viewings this month',
  maxReportExportsPerMonth: 'Report exports this month',
};

/**
 * The allowances, in the order they are shown.
 *
 * The order is the order an agency thinks in them: what it owns, what is live,
 * who works there, and then the rest.
 */
export const SUBSCRIPTION_LIMIT_ORDER: readonly PlanLimitKey[] = [
  'maxProperties',
  'maxActiveListings',
  'maxTeamMembers',
  'maxBranches',
  'maxLandlords',
  'maxViewingsPerMonth',
  'maxReportExportsPerMonth',
];

/** Every allowance key, for forms that iterate. */
export const SUBSCRIPTION_LIMIT_KEYS = PLAN_LIMIT_KEYS;

/**
 * The number behind an allowance.
 *
 * The allowances are named for what they allow; the usage is named for what it
 * counts. The two agree for most of them and differ for the monthly ones, so
 * the mapping is stated once here rather than spelled out at each use.
 */
export function usageValueFor(
  usage: {
    properties: number;
    activeListings: number;
    teamMembers: number;
    branches: number;
    landlords: number;
    viewingsThisMonth: number;
    reportExportsThisMonth: number;
  },
  key: PlanLimitKey,
): number {
  switch (key) {
    case 'maxProperties':
      return usage.properties;
    case 'maxActiveListings':
      return usage.activeListings;
    case 'maxTeamMembers':
      return usage.teamMembers;
    case 'maxBranches':
      return usage.branches;
    case 'maxLandlords':
      return usage.landlords;
    case 'maxViewingsPerMonth':
      return usage.viewingsThisMonth;
    case 'maxReportExportsPerMonth':
      return usage.reportExportsThisMonth;
  }
}

/**
 * What an allowance reads as on the screen.
 *
 * A limit of `null` means unlimited, which is a real setting and not the same
 * as a limit of zero — so it says "Unlimited" rather than "0".
 */
export function presentLimit(limit: number | null | undefined): string {
  if (limit === null || limit === undefined) return 'Unlimited';
  return limit.toLocaleString('en-UG');
}

/**
 * The label and description of a capability, from the platform's catalogue.
 */
export function describeCapability(capability: PlanCapability): {
  label: string;
  description: string;
} {
  const known = CAPABILITY_CATALOGUE.find((entry) => entry.capability === capability);

  if (known) return { label: known.label, description: known.description };

  return {
    label: capability
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' '),
    description: '',
  };
}

/**
 * The capabilities a plan unlocks that the current plan does not.
 */
export function capabilitiesGained(
  current: readonly PlanCapability[],
  target: readonly PlanCapability[],
): PlanCapability[] {
  const held = new Set(current);
  return target.filter((capability) => !held.has(capability));
}

/**
 * The capabilities a plan would take away.
 */
export function capabilitiesLost(
  current: readonly PlanCapability[],
  target: readonly PlanCapability[],
): PlanCapability[] {
  const held = new Set(target);
  return current.filter((capability) => !held.has(capability));
}

/**
 * The human name of an event in the subscription's history.
 */
export function presentSubscriptionEvent(type: string): string {
  const labels: Record<string, string> = {
    registered: 'Subscription started',
    'trial-started': 'Trial started',
    'trial-ended': 'Trial ended',
    renewed: 'Renewed',
    upgraded: 'Upgraded',
    downgraded: 'Downgraded',
    'change-scheduled': 'Plan change scheduled',
    'change-applied': 'Plan change applied',
    cancelled: 'Cancelled',
    resumed: 'Resumed',
    'payment-recorded': 'Payment recorded',
    'payment-verified': 'Payment confirmed',
    'payment-failed': 'Payment failed',
    'entered-grace': 'Entered the grace period',
    expired: 'Expired',
    'invoice-issued': 'Invoice issued',
  };

  return labels[type] ?? type;
}

/**
 * The human name of a payment method.
 */
export function presentPaymentMethod(method: string): string {
  const labels: Record<string, string> = {
    'mobile-money': 'Mobile money',
    'bank-transfer': 'Bank transfer',
    card: 'Card',
    manual: 'Recorded by the platform',
  };

  return labels[method] ?? method;
}
