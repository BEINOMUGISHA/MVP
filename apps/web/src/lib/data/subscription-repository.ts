import type {
  BillingCycle,
  PlanCapability,
  PlanLimits,
  SubscriptionAccess,
  SubscriptionStatus,
  SubscriptionUsage,
} from '@webinfo-net/shared';

import { getSessionToken } from '@/lib/auth/session';

import { convexMutation, convexQuery, isConvexConfigured } from './convex-client';

/**
 * The subscription data layer.
 *
 * Everything the subscription screen and the platform's own screens need to
 * read about plans and subscriptions comes through here, so the shape of the
 * data is decided in one place rather than in every page that shows a plan.
 */

/** A plan, as the interface reads it. */
export interface PlanSummary {
  id: string;
  code: string;
  name: string;
  description: string;
  features: string[];
  rank: number;
  isActive: boolean;
  isPublic: boolean;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  trialDays: number;
  gracePeriodDays: number;
  limits: PlanLimits;
  capabilities: PlanCapability[];
  createdAt: number;
  updatedAt: number;
}

/** A plan, with what moving to it would mean. */
export interface PlanOption {
  id: string;
  code: string;
  name: string;
  description: string;
  features: string[];
  rank: number;
  monthlyPrice: number;
  annualPrice: number;
  currency: string;
  trialDays: number;
  gracePeriodDays: number;
  limits: PlanLimits;
  capabilities: PlanCapability[];
  kind: 'upgrade' | 'downgrade' | 'same-plan';
  isCurrent: boolean;
  canChange: boolean;
  changeBlockedReason?: string;
}

/** The agency's subscription, as the interface reads it. */
export interface SubscriptionSummary {
  id: string;
  agencyId: string;
  planId: string;
  planCode: string;
  planName: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  limits: PlanLimits;
  capabilities: PlanCapability[];
  currentPeriodStart: number;
  currentPeriodEnd: number;
  trialEndsAt?: number;
  gracePeriodEndsAt?: number;
  cancelledAt?: number;
  cancelAtPeriodEnd: boolean;
  scheduledChange?: {
    planId: string;
    planCode: string;
    kind: 'upgrade' | 'downgrade';
    effectiveAt: number;
    amount: number;
    currency: string;
    billingCycle: BillingCycle;
  };
  renewalCount: number;
  lastPaymentAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** One subscription invoice. */
export interface SubscriptionInvoiceSummary {
  id: string;
  invoiceNumber: string;
  planCode: string;
  planName: string;
  billingCycle: BillingCycle;
  periodStart: number;
  periodEnd: number;
  amount: number;
  currency: string;
  status: 'draft' | 'issued' | 'paid' | 'void' | 'uncollectible';
  lineItems: { description: string; amount: number; quantity?: number }[];
  issuedAt?: number;
  dueAt?: number;
  paidAt?: number;
  paymentId?: string;
  createdAt: number;
}

/** One subscription payment. */
export interface SubscriptionPaymentSummary {
  id: string;
  amount: number;
  currency: string;
  provider: string;
  providerReference: string;
  method: string;
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  invoiceId?: string;
  paidAt?: number;
  verifiedAt?: number;
  failureReason?: string;
  createdAt: number;
}

/** One entry in the subscription's history. */
export interface SubscriptionEventSummary {
  id: string;
  type: string;
  fromPlanCode?: string;
  toPlanCode?: string;
  fromStatus?: SubscriptionStatus;
  toStatus?: SubscriptionStatus;
  amount?: number;
  currency?: string;
  actorUserId?: string;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

/** The subscription, the access it grants and the usage behind it. */
export interface SubscriptionOverview {
  subscription: SubscriptionSummary | null;
  access: SubscriptionAccess;
  usage: SubscriptionUsage | null;
  daysRemaining: number;
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The plans on sale.
 *
 * The public pricing page reads this without signing in, so it is the one
 * call that does not need a session.
 */
export async function listPublicPlans(): Promise<PlanSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();

  try {
    return await convexQuery<PlanSummary[]>('plans:listPlans', token ? { token } : {}, token);
  } catch {
    return [];
  }
}

/**
 * Every plan, including the ones that are not on sale.
 *
 * Platform staff only — the backend refuses anybody else.
 */
export async function listAllPlans(): Promise<PlanSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<PlanSummary[]>('plans:listAllPlans', { token }, token);
  } catch {
    return [];
  }
}

/**
 * The agency's subscription, its access and its usage.
 */
export async function getSubscriptionOverview(
  agencyId: string,
): Promise<SubscriptionOverview | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<SubscriptionOverview>(
      'subscriptions:getSubscription',
      { agencyId },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * What the agency may do right now.
 *
 * Unlike the full subscription above, this one is open to every member of the
 * agency — it says nothing about money, only about whether the agency can
 * still work. That is the answer a screen needs when it is about to stop
 * accepting changes.
 */
export interface SubscriptionAccessSummary extends SubscriptionAccess {
  /** The plan the agency is on, when it has one. */
  planCode?: string;
  /** The plan's name, when it has one. */
  planName?: string;
  /** How many days are left in the current period. */
  daysRemaining: number;
}

/**
 * What the agency may do right now.
 *
 * Unlike the full subscription above, this one is open to every member of the
 * agency — it says nothing about money, only about whether the agency can
 * still work. That is the answer a screen needs when it is about to stop
 * accepting changes.
 */
export async function getSubscriptionAccess(
  agencyId: string,
): Promise<SubscriptionAccessSummary | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<SubscriptionAccessSummary>(
      'subscriptions:getAccess',
      { agencyId },
      token,
    );
  } catch {
    return null;
  }
}

/**
 * The plans the agency could move to.
 */
export async function listPlanOptions(agencyId: string): Promise<PlanOption[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const result = await convexQuery<{ options: PlanOption[] }>(
      'subscriptions:listOptions',
      { agencyId },
      token,
    );
    return result.options ?? [];
  } catch {
    return [];
  }
}

/**
 * The agency's subscription invoices.
 */
export async function listSubscriptionInvoices(
  agencyId: string,
): Promise<SubscriptionInvoiceSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<SubscriptionInvoiceSummary[]>(
      'subscriptions:listInvoices',
      { agencyId },
      token,
    );
  } catch {
    return [];
  }
}

/**
 * The agency's subscription payments.
 */
export async function listSubscriptionPayments(
  agencyId: string,
): Promise<SubscriptionPaymentSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<SubscriptionPaymentSummary[]>(
      'subscriptions:listPayments',
      { agencyId },
      token,
    );
  } catch {
    return [];
  }
}

/**
 * The subscription's history.
 */
export async function listSubscriptionEvents(
  agencyId: string,
): Promise<SubscriptionEventSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<SubscriptionEventSummary[]>(
      'subscriptions:listEvents',
      { agencyId },
      token,
    );
  } catch {
    return [];
  }
}

/* -------------------------------------------------------------------------- */
/* Changing                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Subscribe the agency to a plan.
 */
export async function registerSubscription(input: {
  agencyId: string;
  planCode: string;
  billingCycle: BillingCycle;
  startTrial: boolean;
}): Promise<string> {
  const token = await getSessionToken();
  if (!token) throw new Error('Sign in to continue.');

  return convexMutation<string>('subscriptions:register', { input, token }, token);
}

/**
 * Move the agency to another plan.
 */
export async function changeSubscriptionPlan(input: {
  agencyId: string;
  planCode: string;
  billingCycle?: BillingCycle;
  force?: boolean;
}): Promise<{ kind: string; effective: string; charge?: number }> {
  const token = await getSessionToken();
  if (!token) throw new Error('Sign in to continue.');

  return convexMutation<{ kind: string; effective: string; charge?: number }>(
    'subscriptions:changePlan',
    { input, token },
    token,
  );
}

/**
 * Cancel the subscription.
 */
export async function cancelSubscription(input: {
  agencyId: string;
  atPeriodEnd: boolean;
  reason?: string;
}): Promise<string> {
  const token = await getSessionToken();
  if (!token) throw new Error('Sign in to continue.');

  return convexMutation<string>('subscriptions:cancel', { input, token }, token);
}

/**
 * Undo a cancellation.
 */
export async function resumeSubscription(agencyId: string): Promise<string> {
  const token = await getSessionToken();
  if (!token) throw new Error('Sign in to continue.');

  return convexMutation<string>('subscriptions:resume', { agencyId, token }, token);
}

/**
 * Start the next period and bill for it.
 */
export async function renewSubscription(agencyId: string): Promise<string> {
  const token = await getSessionToken();
  if (!token) throw new Error('Sign in to continue.');

  return convexMutation<string>('subscriptions:renew', { agencyId, token }, token);
}

/**
 * Record a payment against the subscription.
 */
export async function recordSubscriptionPayment(input: {
  agencyId: string;
  invoiceId?: string;
  amount: number;
  currency: string;
  provider: string;
  providerReference: string;
  method: 'mobile-money' | 'bank-transfer' | 'card' | 'manual';
}): Promise<string> {
  const token = await getSessionToken();
  if (!token) throw new Error('Sign in to continue.');

  return convexMutation<string>('subscriptions:recordPayment', { input, token }, token);
}

/* -------------------------------------------------------------------------- */
/* The platform's own screens                                                   */
/* -------------------------------------------------------------------------- */

/** One subscription, as the platform administrator reads it. */
export interface PlatformSubscriptionSummary {
  id: string;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  planCode: string;
  planName: string;
  planId: string;
  status: SubscriptionStatus;
  storedStatus: SubscriptionStatus;
  billingCycle: BillingCycle;
  amount: number;
  monthlyValue: number;
  currency: string;
  currentPeriodStart: number;
  currentPeriodEnd: number;
  daysRemaining: number;
  trialEndsAt?: number;
  hasOutstandingInvoice: boolean;
  renewalCount: number;
  lastPaymentAt?: number;
  scheduledChange?: { planCode: string; kind: string; effectiveAt: number };
  createdAt: number;
}

/** The numbers the platform administrator looks at first. */
export interface PlatformOverview {
  counts: Record<SubscriptionStatus, number>;
  total: number;
  mrr: number;
  arr: number;
  activeCount: number;
  trialingCount: number;
  outstandingAmount: number;
  collectedAmount: number;
  invoiceCount: number;
  paymentCount: number;
  byPlan: {
    planId: string;
    code: string;
    name: string;
    rank: number;
    isActive: boolean;
    monthlyPrice: number;
    annualPrice: number;
    currency: string;
    agencies: number;
    mrr: number;
  }[];
  agenciesWithoutPlan: number;
}

/**
 * Every subscription on the platform.
 */
export async function listPlatformSubscriptions(filters?: {
  status?: string;
  search?: string;
}): Promise<PlatformSubscriptionSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<PlatformSubscriptionSummary[]>(
      'saas:listSubscriptions',
      { token, ...filters },
      token,
    );
  } catch {
    return [];
  }
}

/**
 * The platform's subscription numbers.
 */
export async function getPlatformOverview(): Promise<PlatformOverview | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<PlatformOverview>('saas:overview', { token }, token);
  } catch {
    return null;
  }
}

/** One invoice, as the platform administrator reads it. */
export interface PlatformInvoiceSummary {
  id: string;
  invoiceNumber: string;
  agencyId: string;
  agencyName: string;
  planCode: string;
  planName: string;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  status: 'draft' | 'issued' | 'paid' | 'void' | 'uncollectible';
  periodStart: number;
  periodEnd: number;
  issuedAt?: number;
  dueAt?: number;
  paidAt?: number;
  createdAt: number;
}

/** One payment, as the platform administrator reads it. */
export interface PlatformPaymentSummary {
  id: string;
  agencyId: string;
  agencyName: string;
  amount: number;
  currency: string;
  provider: string;
  providerReference: string;
  method: string;
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  verifiedAt?: number;
  failureReason?: string;
  createdAt: number;
}

/**
 * Every invoice on the platform.
 */
export async function listPlatformInvoices(filters?: {
  status?: string;
}): Promise<PlatformInvoiceSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<PlatformInvoiceSummary[]>(
      'saas:listInvoices',
      { token, ...filters },
      token,
    );
  } catch {
    return [];
  }
}

/**
 * Every payment on the platform.
 */
export async function listPlatformPayments(): Promise<PlatformPaymentSummary[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<PlatformPaymentSummary[]>('saas:listPayments', { token }, token);
  } catch {
    return [];
  }
}
