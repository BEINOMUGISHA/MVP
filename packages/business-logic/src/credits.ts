/**
 * The viewing credit engine.
 *
 * A customer pays once and receives *credits*. One credit authorises one
 * eligible physical property viewing. This module holds the pure arithmetic
 * behind that promise: how many credits are available, what a given movement
 * does to the three balances, and whether a particular listing may be visited
 * with a particular package.
 *
 * Nothing here touches the database. The Convex layer reads the current
 * counters, asks this module what the next state should be, and writes the
 * change together with its ledger entry. Because the rules live here rather
 * than in the handler, the same answer is produced by a query, a mutation and
 * a test.
 *
 * ## The three balances
 *
 * An entitlement holds three counters, and the difference between them is the
 * whole point of the design:
 *
 * ```
 *   total = available + reserved + consumed
 * ```
 *
 * - **available** — the customer may book with these right now.
 * - **reserved** — a booking holds them; the viewing has not happened yet.
 * - **consumed** — the viewing happened and the credit is spent for good.
 *
 * A reservation is deliberately *not* a spend. If a booking is cancelled the
 * credit comes back, and if the customer reschedules the credit never leaves
 * the reserved bucket at all.
 */
import type {
  ViewingCreditReason,
  ViewingPackageScope,
  ViewingPackageType,
} from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* Balances                                                                    */
/* -------------------------------------------------------------------------- */

/** The three counters an entitlement carries. */
export interface CreditBuckets {
  /** Credits bought and not yet spent. */
  total: number;
  /** Credits held by a booking that has not been completed yet. */
  reserved: number;
  /** Credits spent on completed viewings. */
  consumed: number;
}

/** The balance of an entitlement, in the four numbers a customer sees. */
export interface CreditBalance {
  /** Credits the customer may spend right now. */
  available: number;
  /** Credits spoken for by a pending booking. */
  reserved: number;
  /** Credits already spent on completed viewings. */
  consumed: number;
  /** Every credit the pass owns. */
  total: number;
}

/**
 * How many credits are available to spend.
 *
 * The arithmetic is deliberately conservative: a credit that is reserved is
 * not available, and a credit that is consumed is not available. A negative
 * result is clamped to zero so a damaged record can never advertise credit
 * that does not exist.
 */
export function availableCredits(buckets: CreditBuckets): number {
  return Math.max(0, buckets.total - buckets.reserved - buckets.consumed);
}

/** The four-number balance of an entitlement. */
export function balanceOf(buckets: CreditBuckets): CreditBalance {
  return {
    available: availableCredits(buckets),
    reserved: Math.max(0, buckets.reserved),
    consumed: Math.max(0, buckets.consumed),
    total: Math.max(0, buckets.total),
  };
}

/**
 * Whether the buckets are internally consistent.
 *
 * `total` must equal `available + reserved + consumed`, and no counter may be
 * negative. The backend checks this after every movement, so a bug in the
 * engine is caught at the point it happens rather than at the point somebody
 * notices a wrong balance.
 */
export function isConsistent(buckets: CreditBuckets): boolean {
  if (buckets.total < 0 || buckets.reserved < 0 || buckets.consumed < 0) return false;
  return buckets.total === availableCredits(buckets) + buckets.reserved + buckets.consumed;
}

/* -------------------------------------------------------------------------- */
/* Movements                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * What one movement does to the three balances.
 *
 * The three deltas are separate because a movement usually touches two
 * buckets at once: reserving a credit moves one credit *out of* available and
 * *into* reserved, and consuming it moves one credit out of reserved and into
 * consumed.
 */
export interface CreditTransition {
  reason: ViewingCreditReason;
  availableDelta: number;
  reservedDelta: number;
  consumedDelta: number;
}

/**
 * The transition a given reason performs on one credit (or several).
 *
 * | Reason     | Available | Reserved | Consumed |
 * | ---------- | --------- | -------- | -------- |
 * | issue      | +n        | 0        | 0        |
 * | reserve    | -n        | +n       | 0        |
 * | release    | +n        | -n       | 0        |
 * | consume    | 0         | -n       | +n       |
 * | refund     | -n        | 0        | 0        |
 * | expire     | -n        | 0        | 0        |
 * | adjustment | as given  | as given | as given |
 */
export function transitionFor(reason: ViewingCreditReason, amount: number): CreditTransition {
  const size = Math.abs(amount);

  switch (reason) {
    case 'issue':
      return { reason, availableDelta: size, reservedDelta: 0, consumedDelta: 0 };
    case 'reserve':
      return { reason, availableDelta: -size, reservedDelta: size, consumedDelta: 0 };
    case 'release':
      return { reason, availableDelta: size, reservedDelta: -size, consumedDelta: 0 };
    case 'consume':
      return { reason, availableDelta: 0, reservedDelta: -size, consumedDelta: size };
    case 'refund':
    case 'expire':
      return { reason, availableDelta: -size, reservedDelta: 0, consumedDelta: 0 };
    case 'adjustment':
      return {
        reason,
        availableDelta: amount,
        reservedDelta: 0,
        consumedDelta: 0,
      };
  }
}

/**
 * Apply a transition to a set of buckets.
 *
 * The transition is rejected when it would drive a counter below zero, or
 * when it would spend credits the entitlement does not have. That rejection
 * is what makes the engine safe to call from a booking path: an attempt to
 * overspend fails loudly instead of quietly producing a negative balance.
 *
 * Returns the new buckets; the caller is responsible for writing them.
 */
export function applyTransition(
  buckets: CreditBuckets,
  transition: CreditTransition,
): CreditBuckets {
  const next: CreditBuckets = {
    total:
      buckets.total +
      transition.availableDelta +
      transition.reservedDelta +
      transition.consumedDelta,
    reserved: buckets.reserved + transition.reservedDelta,
    consumed: buckets.consumed + transition.consumedDelta,
  };

  if (next.total < 0 || next.reserved < 0 || next.consumed < 0) {
    throw new Error(
      `That credit movement is not possible: the pass has ${buckets.total} credits, ` +
        `${buckets.reserved} reserved and ${buckets.consumed} consumed.`,
    );
  }

  if (transition.reason === 'reserve' && availableCredits(buckets) < -transition.availableDelta) {
    throw new Error('That pass has no viewing credits left.');
  }

  return next;
}

/**
 * The buckets that result from a sequence of transitions.
 *
 * Used to re-derive a balance from a ledger, and to check that a ledger and
 * its entitlement agree.
 */
export function applyTransitions(
  buckets: CreditBuckets,
  transitions: readonly CreditTransition[],
): CreditBuckets {
  return transitions.reduce(applyTransition, buckets);
}

/* -------------------------------------------------------------------------- */
/* Ledger                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The part of a ledger entry the engine needs.
 *
 * Keeping this structural — rather than depending on the Convex document type
 * — lets the business-logic package stay free of the backend, exactly as the
 * architecture intends.
 */
export interface LedgerEntryLike {
  availableDelta: number;
  reservedDelta: number;
  consumedDelta: number;
}

/**
 * Re-derive the three counters from a ledger.
 *
 * This is the audit function: if the sum of a ledger does not match the
 * entitlement it belongs to, something wrote to one without the other, and the
 * ledger is the truth.
 */
export function deriveBuckets(entries: readonly LedgerEntryLike[]): CreditBuckets {
  return entries.reduce<CreditBuckets>(
    (buckets, entry) => ({
      total: buckets.total + entry.availableDelta + entry.reservedDelta + entry.consumedDelta,
      reserved: buckets.reserved + entry.reservedDelta,
      consumed: buckets.consumed + entry.consumedDelta,
    }),
    { total: 0, reserved: 0, consumed: 0 },
  );
}

/**
 * Whether a ledger and the counters it describes agree.
 */
export function ledgerMatches(
  entries: readonly LedgerEntryLike[],
  buckets: CreditBuckets,
): boolean {
  const derived = deriveBuckets(entries);

  return (
    derived.total === buckets.total &&
    derived.reserved === buckets.reserved &&
    derived.consumed === buckets.consumed
  );
}

/* -------------------------------------------------------------------------- */
/* Eligibility                                                                  */
/* -------------------------------------------------------------------------- */

/** The listing attributes an eligibility decision depends on. */
export interface EligibleProperty {
  _id: string;
  agencyId: string;
  status: string;
  isArchived?: boolean;
}

/** The package attributes an eligibility decision depends on. */
export interface EligiblePackage {
  agencyId: string;
  scope: ViewingPackageScope;
  participatingAgencyIds?: string[];
  eligiblePropertyIds?: string[];
}

/** Why a listing may not be visited with a package. */
export type IneligibilityReason =
  | 'property-unavailable'
  | 'outside-scope'
  | 'property-not-eligible'
  | 'no-credits'
  | 'pass-expired'
  | 'pass-inactive';

/** The outcome of an eligibility check. */
export interface EligibilityResult {
  allowed: boolean;
  reason?: IneligibilityReason;
}

/**
 * Whether a package may be used against a listing.
 *
 * The scope decides *which agencies* the package reaches; the eligible
 * listings decide *which properties* inside those agencies. A package with no
 * eligible listings listed covers every published listing in its scope.
 */
export function isPropertyEligible(
  pkg: EligiblePackage,
  property: EligibleProperty,
): EligibilityResult {
  if (property.status !== 'published' || property.isArchived) {
    return { allowed: false, reason: 'property-unavailable' };
  }

  if (pkg.scope !== 'platform-wide') {
    const covered =
      property.agencyId === pkg.agencyId ||
      Boolean(pkg.participatingAgencyIds?.some((agencyId) => agencyId === property.agencyId));

    if (!covered) {
      return { allowed: false, reason: 'outside-scope' };
    }
  }

  const eligible = pkg.eligiblePropertyIds ?? [];
  if (eligible.length > 0 && !eligible.includes(property._id)) {
    return { allowed: false, reason: 'property-not-eligible' };
  }

  return { allowed: true };
}

/** The entitlement attributes an eligibility decision depends on. */
export interface EligibleEntitlement {
  status: string;
  expiresAt: number;
  creditsTotal: number;
  creditsReserved: number;
  creditsConsumed: number;
}

/**
 * Whether an entitlement may be used to book a viewing right now.
 *
 * An expired pass cannot be used for a new booking, even when it still holds
 * credits — the credits are simply no longer valid.
 */
export function isEntitlementUsable(
  entitlement: EligibleEntitlement,
  at: number,
): EligibilityResult {
  // A refunded pass is dead whatever the clock says.
  if (entitlement.status === 'revoked') {
    return { allowed: false, reason: 'pass-inactive' };
  }

  // An expired pass cannot be used for a new booking, even when it still
  // holds credits — the credits are simply no longer valid.
  if (entitlement.expiresAt <= at) {
    return { allowed: false, reason: 'pass-expired' };
  }

  if (entitlement.status !== 'active' && entitlement.status !== 'exhausted') {
    return { allowed: false, reason: 'pass-inactive' };
  }

  if (
    availableCredits({
      total: entitlement.creditsTotal,
      reserved: entitlement.creditsReserved,
      consumed: entitlement.creditsConsumed,
    }) < 1
  ) {
    return { allowed: false, reason: 'no-credits' };
  }

  return { allowed: true };
}

/* -------------------------------------------------------------------------- */
/* Packages                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The package kinds, in the order the administrator's picker shows them.
 *
 * These are labels. The credits a package grants and what it costs are
 * administrator-configured values stored on the package, so nothing here
 * implies a price or a limit.
 */
export const VIEWING_PACKAGE_TYPES: readonly ViewingPackageType[] = [
  'three-property',
  'five-property',
  'ten-property',
  'custom',
  'promotional',
  'agency',
  'platform-wide',
];

/** The package scopes, in the order the administrator's picker shows them. */
export const VIEWING_PACKAGE_SCOPES: readonly ViewingPackageScope[] = [
  'agency',
  'participating',
  'platform-wide',
];

/**
 * The label the interface shows for a package kind.
 */
export function packageTypeLabel(type: ViewingPackageType): string {
  switch (type) {
    case 'three-property':
      return 'Three-property pass';
    case 'five-property':
      return 'Five-property pass';
    case 'ten-property':
      return 'Ten-property pass';
    case 'custom':
      return 'Custom package';
    case 'promotional':
      return 'Promotional pass';
    case 'agency':
      return 'Agency-specific pass';
    case 'platform-wide':
      return 'Platform-wide pass';
  }
}

/**
 * The label the interface shows for a package scope.
 */
export function packageScopeLabel(scope: ViewingPackageScope): string {
  switch (scope) {
    case 'agency':
      return 'This agency only';
    case 'participating':
      return 'Participating agencies';
    case 'platform-wide':
      return 'Every agency on the platform';
  }
}

/**
 * Whether a package scope needs the list of participating agencies.
 */
export function scopeNeedsAgencies(scope: ViewingPackageScope): boolean {
  return scope === 'participating';
}
