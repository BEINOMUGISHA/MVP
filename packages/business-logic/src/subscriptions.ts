/**
 * The subscription rules.
 *
 * Everything that decides what an agency's subscription *means* lives here, in
 * pure functions with no database and no clock of their own. The backend loads
 * the records, passes the time in, and writes back what these functions
 * decide.
 *
 * Three ideas carry the whole model:
 *
 *  1. **A plan is configuration.** Its price, its allowances and the
 *     capabilities it unlocks are values, not code. The three plans the
 *     platform ships with are rows, and an administrator may add more.
 *
 *  2. **A subscription is a state machine.** It moves through trial, active,
 *     grace, past-due, cancelled and expired, and the state is *derived* from
 *     the dates rather than stored and hoped for. Deriving it means a
 *     subscription cannot quietly keep working after its period ended, even if
 *     no sweep has run.
 *
 *  3. **Expiry withdraws service, never data.** When a subscription lapses the
 *     agency's records stay exactly where they are and stay readable. What
 *     stops is the writing. Nothing in this module — or anywhere else in the
 *     platform — deletes an agency's data because a payment failed.
 */
import type {
  BillingCycle,
  PlanCapability,
  PlanLimitKey,
  PlanLimits,
  SubscriptionAccess,
  SubscriptionStatus,
  SubscriptionUsage,
} from '@webinfo-net/shared';

import { DAY_MS } from './rental.js';

/* -------------------------------------------------------------------------- */
/* Time                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The whole days remaining in a period, never below zero.
 *
 * Rounded up, because a period that ends in six hours still has a day left
 * to it as far as the reader is concerned.
 */
export function daysRemaining(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / DAY_MS));
}

/**
 * The end of a billing period.
 *
 * A month is a calendar month, not thirty days, so an agency that starts on
 * the 31st is not billed in periods that drift across the month boundary.
 */
export function periodEndFor(cycle: BillingCycle, start: number): number {
  if (cycle === 'annual') {
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    return end.getTime();
  }

  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  return end.getTime();
}

/**
 * The end of a trial that starts now.
 *
 * A trial of zero days is not a trial at all, and returns `undefined` so that
 * "no trial" and "a trial that ends this instant" are not confused.
 */
export function trialEndFor(trialDays: number, start: number): number | undefined {
  if (!Number.isFinite(trialDays) || trialDays <= 0) return undefined;
  return start + trialDays * DAY_MS;
}

/**
 * The end of the grace period that follows a lapsed period.
 *
 * The grace period is measured from the end of the paid period, not from the
 * moment the platform noticed the lapse, so a late sweep cannot shorten it.
 */
export function graceEndFor(gracePeriodDays: number, periodEnd: number): number | undefined {
  if (!Number.isFinite(gracePeriodDays) || gracePeriodDays <= 0) return undefined;
  return periodEnd + gracePeriodDays * DAY_MS;
}

/* -------------------------------------------------------------------------- */
/* Capabilities                                                                */
/* -------------------------------------------------------------------------- */

/**
 * The capabilities the platform knows about, with the names the interface
 * uses.
 *
 * The list is fixed — the product has a fixed shape — but which plan unlocks
 * each one is configuration.
 */
export const CAPABILITY_CATALOGUE: readonly {
  capability: PlanCapability;
  label: string;
  description: string;
}[] = [
  {
    capability: 'property-management',
    label: 'Property management',
    description: 'Run the rented portfolio: leases, rent, arrears and maintenance.',
  },
  {
    capability: 'listings',
    label: 'Standard listings',
    description: 'Publish listings with photos, amenities and enquiries.',
  },
  {
    capability: 'reports',
    label: 'Basic reports',
    description: 'Occupancy, collections and listing performance.',
  },
  {
    capability: 'advanced-reports',
    label: 'Advanced reports',
    description: 'Cross-portfolio analysis, exports and scheduled runs.',
  },
  {
    capability: 'viewing-management',
    label: 'Viewing management',
    description: 'Booking, rescheduling, reminders and viewing feedback.',
  },
  {
    capability: 'landlord-management',
    label: 'Landlord management',
    description: 'Landlord records, ownership and statements.',
  },
  {
    capability: 'branding',
    label: 'Branding',
    description: 'Your own colours, logo and cover on the public pages.',
  },
  {
    capability: 'multiple-branches',
    label: 'Multiple branches',
    description: 'Run more than one office under the same agency.',
  },
  {
    capability: 'advanced-permissions',
    label: 'Advanced permissions',
    description: 'Permissions per person beyond the fixed agency roles.',
  },
  {
    capability: 'advanced-analytics',
    label: 'Advanced analytics',
    description: 'Conversion funnels, agent performance and forecasting.',
  },
  {
    capability: 'priority-support',
    label: 'Priority support',
    description: 'Your enquiries are answered first, by a named contact.',
  },
  {
    capability: 'advanced-integrations',
    label: 'Advanced integrations',
    description: 'Connect the platform to the tools your agency already uses.',
  },
  {
    capability: 'custom-limits',
    label: 'Custom limits',
    description: 'Limits negotiated with the platform, outside the standard ladder.',
  },
] as const;

/**
 * The capabilities every plan has.
 *
 * Every plan includes the core of the product — an agency cannot rent the
 * platform and find it empty — so these are always granted whatever the plan
 * says.
 */
export const BASE_CAPABILITIES: readonly PlanCapability[] = [
  'property-management',
  'listings',
  'reports',
];

/**
 * The capabilities a plan grants, including the ones every plan has.
 */
export function capabilitiesFor(plan: {
  capabilities: readonly PlanCapability[];
}): PlanCapability[] {
  const granted = new Set<PlanCapability>(BASE_CAPABILITIES);
  for (const capability of plan.capabilities) granted.add(capability);
  return [...granted];
}

/* -------------------------------------------------------------------------- */
/* The state machine                                                           */
/* -------------------------------------------------------------------------- */

/** The facts the state machine needs. */
export interface SubscriptionStateInput {
  /** The stored status. */
  status: SubscriptionStatus;
  /** When the paid period ends. */
  currentPeriodEnd: number;
  /** When the trial ends, when there is one. */
  trialEndsAt?: number;
  /** How long the grace period runs, in days. */
  gracePeriodDays: number;
  /**
   * Whether a renewal invoice is outstanding.
   *
   * This is what separates `grace` — the period simply ran out — from
   * `past-due`, where the platform knows money is owed because an invoice was
   * issued and was not settled.
   */
  hasOutstandingInvoice: boolean;
}

/**
 * The status in force right now.
 *
 * The stored status is what was *done*; this is what is *true*. A subscription
 * that has passed its period end is not `active` any more, whatever the row
 * says, because the dates do not lie.
 */
export function deriveStatus(input: SubscriptionStateInput, now: number): SubscriptionStatus {
  // A cancelled subscription keeps whatever it paid for until the period ends,
  // and then simply lapses. It never becomes `past-due`: the agency chose to
  // leave and owes nothing.
  if (input.status === 'cancelled') {
    if (now < input.currentPeriodEnd) return 'cancelled';
    return 'expired';
  }

  // An expired subscription stays expired. Lifting it is a deliberate act —
  // a renewal — not a side effect of time passing.
  if (input.status === 'expired') return 'expired';

  // A trial that has run out is not a trial any more. It falls through to the
  // period rules below, which put it into grace and then into expiry unless
  // it is renewed.
  const onTrial =
    input.status === 'trialing' && input.trialEndsAt !== undefined && now < input.trialEndsAt;

  if (onTrial) return 'trialing';

  if (now < input.currentPeriodEnd) return 'active';

  const graceEnd = graceEndFor(input.gracePeriodDays, input.currentPeriodEnd);

  if (graceEnd !== undefined && now <= graceEnd) {
    return input.hasOutstandingInvoice ? 'past-due' : 'grace';
  }

  return 'expired';
}

/**
 * Whether a status allows the agency to write.
 *
 * Only a healthy subscription writes. `grace`, `past-due`, `expired` and a
 * `cancelled` subscription past its period are all read-only.
 *
 * A `cancelled` subscription *inside* the period it has paid for is still
 * writable: the agency paid for those days, and cancelling is not a refund.
 * The status is only `cancelled` while the period is still running — once it
 * ends, the derived status becomes `expired` and the writing stops.
 */
export function canWriteIn(status: SubscriptionStatus): boolean {
  return status === 'active' || status === 'trialing' || status === 'cancelled';
}

/**
 * Whether a status leaves the agency entitled to its plan's allowances.
 *
 * A read-only agency still has its data and still sees its dashboards; it
 * simply may not add to them.
 */
export function isEntitledIn(status: SubscriptionStatus): boolean {
  return status === 'active' || status === 'trialing' || status === 'cancelled';
}

/** The reason writing is refused, for the message the reader sees. */
export function refusalReason(status: SubscriptionStatus): SubscriptionAccess['reason'] {
  switch (status) {
    case 'trialing':
    case 'active':
      return undefined;
    case 'grace':
      return 'grace-period';
    case 'past-due':
      return 'payment-due';
    case 'cancelled':
      return 'cancelled';
    case 'expired':
      return 'expired';
  }
}

/**
 * The access the agency has, right now.
 *
 * This is the single answer both the interface and the backend read, so that
 * the button a user sees and the check the server makes cannot disagree.
 */
export function subscriptionAccess(
  subscription: {
    status: SubscriptionStatus;
    currentPeriodEnd: number;
    trialEndsAt?: number;
    gracePeriodDays: number;
    capabilities: readonly PlanCapability[];
    limits: PlanLimits;
    scheduledChange?: { effectiveAt: number };
  },
  hasOutstandingInvoice: boolean,
  now: number,
): SubscriptionAccess {
  const status = deriveStatus(
    {
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd,
      trialEndsAt: subscription.trialEndsAt,
      gracePeriodDays: subscription.gracePeriodDays,
      hasOutstandingInvoice,
    },
    now,
  );

  const entitled = isEntitledIn(status);

  return {
    canWrite: canWriteIn(status),
    canRead: true,
    status,
    isEntitled: entitled,
    reason: refusalReason(status),
    // A lapsed agency keeps its allowances in the record but may not use
    // them, so they are withheld from the answer as well as from the check.
    capabilities: entitled ? capabilitiesFor({ capabilities: subscription.capabilities }) : [],
    limits: entitled ? subscription.limits : emptyLimits(),
    currentPeriodEnd: subscription.currentPeriodEnd,
    gracePeriodEndsAt: graceEndFor(subscription.gracePeriodDays, subscription.currentPeriodEnd),
    trialEndsAt: subscription.trialEndsAt,
    scheduledChangeAt: subscription.scheduledChange?.effectiveAt,
  };
}

/** The allowances that grant nothing. */
export function emptyLimits(): PlanLimits {
  return {
    maxProperties: 0,
    maxActiveListings: 0,
    maxTeamMembers: 0,
    maxBranches: 0,
    maxLandlords: 0,
    maxViewingsPerMonth: 0,
    maxReportExportsPerMonth: 0,
  };
}

/** The allowances that grant everything. */
export function unlimitedLimits(): PlanLimits {
  return {
    maxProperties: null,
    maxActiveListings: null,
    maxTeamMembers: null,
    maxBranches: null,
    maxLandlords: null,
    maxViewingsPerMonth: null,
    maxReportExportsPerMonth: null,
  };
}

/* -------------------------------------------------------------------------- */
/* Limits                                                                      */
/* -------------------------------------------------------------------------- */

/** What a limit check concluded. */
export interface LimitCheck {
  /** Whether the request fits inside the allowance. */
  allowed: boolean;
  /** The allowance, or null when there is none. */
  limit: number | null;
  /** What is being used now. */
  used: number;
  /** What the use would become. */
  projected: number;
  /** How close the allowance is to being reached, from 0 to 1. */
  utilisation: number;
}

/**
 * Whether one more of something fits inside an allowance.
 *
 * A limit of `null` means unlimited and always passes. A limit of `0` means the
 * capability is not bought at all, and never passes.
 */
export function checkLimit(limit: number | null, used: number, delta = 1): LimitCheck {
  if (limit === null) {
    return {
      allowed: true,
      limit: null,
      used,
      projected: used + delta,
      utilisation: 0,
    };
  }

  const projected = used + delta;

  return {
    allowed: projected <= limit,
    limit,
    used,
    projected,
    utilisation: limit > 0 ? Math.min(1, used / limit) : 1,
  };
}

/**
 * The message shown when an allowance has been reached.
 *
 * The wording names the allowance and the number, because an agency that is
 * told only "limit reached" cannot tell which one it hit.
 */
export function limitMessage(label: string, limit: number, used: number): string {
  const allowance = limit === 1 ? '1' : String(limit);
  return `Your plan allows ${allowance} ${label}. You have ${used}. Upgrade your plan to add more.`;
}

/**
 * How close each allowance is to being reached.
 */
export function utilisationFor(
  limits: PlanLimits,
  usage: Record<PlanLimitKey, number>,
): Record<PlanLimitKey, number> {
  const result = {} as Record<PlanLimitKey, number>;

  for (const key of Object.keys(limits) as PlanLimitKey[]) {
    const limit = limits[key];
    const used = usage[key] ?? 0;

    result[key] = limit === null ? 0 : limit > 0 ? Math.min(1, used / limit) : 1;
  }

  return result;
}

/** The allowances that have been passed. */
export function exceededLimits(
  limits: PlanLimits,
  usage: Record<PlanLimitKey, number>,
): PlanLimitKey[] {
  const exceeded: PlanLimitKey[] = [];

  for (const key of Object.keys(limits) as PlanLimitKey[]) {
    const limit = limits[key];
    if (limit === null) continue;
    if ((usage[key] ?? 0) > limit) exceeded.push(key);
  }

  return exceeded;
}

/* -------------------------------------------------------------------------- */
/* Plan changes                                                                */
/* -------------------------------------------------------------------------- */

/** What kind of change a plan switch is. */
export type PlanChangeKind = 'upgrade' | 'downgrade' | 'same-plan';

/**
 * Whether a switch raises or lowers the agency's standing.
 *
 * The rank decides, not the price: an administrator may price a plan however
 * they like, but the ladder is what makes "upgrade" mean something.
 *
 * When two plans sit at the same rank — which happens when an administrator
 * has priced a side-grade at the same level — the price breaks the tie. The
 * dearer plan is an upgrade and the cheaper one is a downgrade, so an agency
 * is never moved onto a plan without knowing which way it is going.
 */
export function classifyPlanChange(
  from: { rank: number; amount?: number },
  to: { rank: number; amount?: number },
): PlanChangeKind {
  if (to.rank > from.rank) return 'upgrade';
  if (to.rank < from.rank) return 'downgrade';

  if (to.amount !== undefined && from.amount !== undefined) {
    return to.amount > from.amount ? 'upgrade' : 'downgrade';
  }

  return 'same-plan';
}

/** A limit the agency would break by moving to the smaller plan. */
export interface DowngradeViolation {
  limit: PlanLimitKey;
  label: string;
  limitValue: number;
  used: number;
}

/** What a plan switch would mean for the agency. */
export interface PlanChangeAssessment {
  kind: PlanChangeKind;
  /** Whether the switch may go ahead. */
  allowed: boolean;
  /**
   * When the switch takes effect.
   *
   * An upgrade applies at once; a downgrade waits for the end of the period
   * already paid for, so the agency keeps what it bought.
   */
  effective: 'immediately' | 'period-end';
  /** The allowances the agency would break by moving down. */
  violations: DowngradeViolation[];
  /** The reason the switch is refused, when it is. */
  reason?: string;
}

/** The human name of each allowance. */
export const LIMIT_LABELS: Record<PlanLimitKey, string> = {
  maxProperties: 'properties',
  maxActiveListings: 'published listings',
  maxTeamMembers: 'team members',
  maxBranches: 'branches',
  maxLandlords: 'landlord records',
  maxViewingsPerMonth: 'viewings a month',
  maxReportExportsPerMonth: 'report exports a month',
};

/**
 * Whether the agency can move to another plan, and what it would cost it.
 *
 * A downgrade is refused while the agency is using more than the smaller plan
 * allows, because moving down would silently put it over its new allowance.
 * The agency must reduce its usage first — or the platform administrator can
 * make the change anyway, which is what the `force` flag is for.
 */
export function assessPlanChange(
  from: { rank: number; amount?: number },
  to: { rank: number; amount?: number; limits: PlanLimits },
  usage: Record<PlanLimitKey, number>,
  options?: { force?: boolean },
): PlanChangeAssessment {
  const kind = classifyPlanChange(from, to);

  if (kind !== 'downgrade') {
    return {
      kind,
      allowed: true,
      effective: 'immediately',
      violations: [],
    };
  }

  const violations: DowngradeViolation[] = [];

  for (const key of Object.keys(to.limits) as PlanLimitKey[]) {
    const limit = to.limits[key];
    if (limit === null) continue;

    const used = usage[key] ?? 0;
    if (used > limit) {
      violations.push({
        limit: key,
        label: LIMIT_LABELS[key],
        limitValue: limit,
        used,
      });
    }
  }

  if (violations.length === 0 || options?.force) {
    return {
      kind,
      allowed: true,
      effective: 'period-end',
      violations,
    };
  }

  const summary = violations
    .map((violation) => `${violation.used} ${violation.label} (limit ${violation.limitValue})`)
    .join(', ');

  return {
    kind,
    allowed: false,
    effective: 'period-end',
    violations,
    reason: `Your agency is using more than the new plan allows: ${summary}. Reduce your usage first, or ask the platform to make the change.`,
  };
}

/**
 * The charge for moving to a bigger plan part-way through a period.
 *
 * The agency pays for the days it has left on the new plan and is credited for
 * the days it has left on the old one. Both sides are measured against the
 * same period, so the two cancel out cleanly.
 */
export function proratedUpgradeCharge(
  currentAmount: number,
  newAmount: number,
  periodStart: number,
  periodEnd: number,
  now: number,
): number {
  if (!Number.isFinite(newAmount) || newAmount <= 0) return 0;

  const span = periodEnd - periodStart;
  if (span <= 0) return newAmount;

  const remaining = Math.max(0, Math.min(span, periodEnd - now));
  const fraction = remaining / span;

  const difference = newAmount - currentAmount;

  return Math.max(0, Math.round(difference * fraction));
}

/**
 * The invoice number for a subscription invoice.
 *
 * The number is the platform's own reference and has to be unique, so it
 * carries the year and a sequence. The sequence is checked against the
 * numbers already in use by the caller, because a voided invoice must not
 * leave a gap that a later invoice reuses.
 */
export function invoiceNumberFor(sequence: number, year: number): string {
  return `SUB-${year}-${String(sequence).padStart(6, '0')}`;
}

/**
 * The usage of an agency, measured against its allowances.
 */
export function computeUsage(
  agencyId: string,
  counts: {
    properties: number;
    activeListings: number;
    teamMembers: number;
    branches: number;
    landlords: number;
    viewingsThisMonth: number;
    reportExportsThisMonth: number;
  },
  limits: PlanLimits,
): SubscriptionUsage {
  const usage: Record<PlanLimitKey, number> = {
    maxProperties: counts.properties,
    maxActiveListings: counts.activeListings,
    maxTeamMembers: counts.teamMembers,
    maxBranches: counts.branches,
    maxLandlords: counts.landlords,
    maxViewingsPerMonth: counts.viewingsThisMonth,
    maxReportExportsPerMonth: counts.reportExportsThisMonth,
  };

  return {
    agencyId,
    properties: counts.properties,
    activeListings: counts.activeListings,
    teamMembers: counts.teamMembers,
    branches: counts.branches,
    landlords: counts.landlords,
    viewingsThisMonth: counts.viewingsThisMonth,
    reportExportsThisMonth: counts.reportExportsThisMonth,
    limits,
    utilisation: utilisationFor(limits, usage),
    exceeded: exceededLimits(limits, usage),
  };
}

/**
 * Whether a plan unlocks a capability.
 *
 * The base capabilities are always unlocked; the rest come from the plan.
 */
export function planHasCapability(
  plan: { capabilities: readonly PlanCapability[] },
  capability: PlanCapability,
): boolean {
  if (BASE_CAPABILITIES.includes(capability)) return true;
  return plan.capabilities.includes(capability);
}

/**
 * Whether an access grant includes a capability.
 */
export function accessHasCapability(
  access: SubscriptionAccess,
  capability: PlanCapability,
): boolean {
  return access.capabilities.includes(capability);
}

/**
 * The capabilities a plan grants that another plan does not.
 *
 * Used to show an agency what it gains by moving up, and an administrator
 * what a move down would take away.
 */
export function capabilityDifference(
  from: { capabilities: readonly PlanCapability[] },
  to: { capabilities: readonly PlanCapability[] },
): { gained: PlanCapability[]; lost: PlanCapability[] } {
  const fromSet = new Set(capabilitiesFor(from));
  const toSet = new Set(capabilitiesFor(to));

  const gained = [...toSet].filter((capability) => !fromSet.has(capability));
  const lost = [...fromSet].filter((capability) => !toSet.has(capability));

  return { gained, lost };
}
