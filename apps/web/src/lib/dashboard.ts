import { presentInAppPaymentMethod } from '@webinfo-net/shared';

import type { AgencyOverview } from '@/lib/data/types';

/**
 * Turning a status into something a person can read.
 *
 * The backend stores statuses as short machine strings — `let-agreed`,
 * `part-paid`, `no-show`. The dashboard shows them as words, and the same
 * mapping is used everywhere a status appears so that "let agreed" is never
 * spelled two different ways on two different screens.
 */

/** The status of a listing, as the dashboard shows it. */
export type StatusTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';

/** A readable label for a status, and the tone to draw it in. */
export interface StatusPresentation {
  /** The words to show. */
  label: string;
  /** The colour family to draw it in. */
  tone: StatusTone;
}

/**
 * The label and tone for each status the dashboard can show.
 *
 * A status that appears in more than one place — `completed` is both a
 * payment and a viewing — is listed once, because the wording should be the
 * same wherever it appears.
 */
const STATUS_PRESENTATION: Record<string, StatusPresentation> = {
  /* Listings */
  published: { label: 'Published', tone: 'success' },
  draft: { label: 'Draft', tone: 'neutral' },
  archived: { label: 'Archived', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'neutral' },

  /* Availability */
  'available-now': { label: 'Available now', tone: 'success' },
  'available-from': { label: 'Available from a date', tone: 'info' },
  occupied: { label: 'Occupied', tone: 'neutral' },
  vacant: { label: 'Vacant', tone: 'success' },
  'let-agreed': { label: 'Let agreed', tone: 'info' },

  /* Verification and review */
  verified: { label: 'Verified', tone: 'success' },
  unverified: { label: 'Unverified', tone: 'neutral' },
  'pending-review': { label: 'Pending review', tone: 'warning' },
  pending: { label: 'Pending', tone: 'warning' },
  rejected: { label: 'Rejected', tone: 'danger' },

  /* Payments */
  completed: { label: 'Completed', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  reversed: { label: 'Reversed', tone: 'danger' },
  issued: { label: 'Issued', tone: 'warning' },
  'part-paid': { label: 'Part paid', tone: 'warning' },
  overdue: { label: 'Overdue', tone: 'danger' },
  paid: { label: 'Paid', tone: 'success' },
  void: { label: 'Void', tone: 'neutral' },

  /* Viewings */
  scheduled: { label: 'Scheduled', tone: 'info' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  'no-show': { label: 'No show', tone: 'danger' },
  rescheduled: { label: 'Rescheduled', tone: 'warning' },

  /* Offers */
  submitted: { label: 'Submitted', tone: 'info' },
  countered: { label: 'Countered', tone: 'warning' },
  accepted: { label: 'Accepted', tone: 'success' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },

  /* Commissions */
  projected: { label: 'Projected', tone: 'neutral' },
  approved: { label: 'Approved', tone: 'info' },

  /* Tenancy */
  onboarding: { label: 'Onboarding', tone: 'info' },
  'notice-given': { label: 'Notice given', tone: 'warning' },
  'moved-out': { label: 'Moved out', tone: 'neutral' },
  terminated: { label: 'Terminated', tone: 'danger' },
  'in-progress': { label: 'In progress', tone: 'info' },
  sent: { label: 'Sent', tone: 'success' },
  'due-soon': { label: 'Due soon', tone: 'info' },
  'due-today': { label: 'Due today', tone: 'warning' },
  escalation: { label: 'Escalation', tone: 'danger' },
  finalised: { label: 'Finalised', tone: 'success' },
  held: { label: 'Held', tone: 'info' },
  owed: { label: 'Owed', tone: 'warning' },
  'part-refunded': { label: 'Part refunded', tone: 'warning' },
  refunded: { label: 'Refunded', tone: 'success' },
  forfeited: { label: 'Forfeited', tone: 'danger' },
  urgent: { label: 'Urgent', tone: 'danger' },
  high: { label: 'High', tone: 'warning' },
  medium: { label: 'Medium', tone: 'info' },
  low: { label: 'Low', tone: 'neutral' },

  /* People */
  active: { label: 'Active', tone: 'success' },
  inactive: { label: 'Inactive', tone: 'neutral' },
  deactivated: { label: 'Deactivated', tone: 'neutral' },
  new: { label: 'New', tone: 'info' },
  read: { label: 'Read', tone: 'neutral' },
  resolved: { label: 'Resolved', tone: 'success' },
  open: { label: 'Open', tone: 'warning' },
  contacted: { label: 'Contacted', tone: 'info' },
  viewing: { label: 'Viewing', tone: 'info' },
  negotiating: { label: 'Negotiating', tone: 'warning' },
  closed: { label: 'Closed', tone: 'success' },
  lost: { label: 'Lost', tone: 'neutral' },
};

/**
 * The label and tone for a status.
 *
 * An unknown status falls back to the raw string rather than to a blank, so a
 * new status added in the backend still shows *something* meaningful.
 */
export function presentStatus(status: string | undefined | null): StatusPresentation {
  if (!status) return { label: '—', tone: 'neutral' };

  const known = STATUS_PRESENTATION[status];

  if (known) return known;

  return {
    label: status
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' '),
    tone: 'neutral',
  };
}

/** The tone as a badge variant name. */
export function statusBadgeVariant(
  tone: StatusTone,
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

/** The human name of an agency role. */
export function presentRole(role: string): string {
  const labels: Record<string, string> = {
    'agency-owner': 'Owner',
    'agency-admin': 'Administrator',
    'agency-manager': 'Manager',
    'property-manager': 'Property manager',
    agent: 'Agent',
    support: 'Support',
    viewer: 'Viewer',
  };

  return labels[role] ?? role;
}

/** The human name of a lead or customer type. */
export function presentCustomerType(type: string): string {
  const labels: Record<string, string> = {
    buyer: 'Buyer',
    tenant: 'Tenant',
    landlord: 'Landlord',
    seller: 'Seller',
    investor: 'Investor',
  };

  return labels[type] ?? type;
}

/**
 * The human name of a payment method.
 *
 * The list itself lives in the shared package, because it is the platform's
 * payment vocabulary rather than this screen's — and a platform that named a
 * method in two places would be a platform one of them would forget.
 */
export function presentMethod(method: string): string {
  return presentInAppPaymentMethod(method);
}

/**
 * A whole number with thousands separators.
 */
export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';

  return new Intl.NumberFormat('en-UG').format(value);
}

/**
 * A percentage, given as a number from 0 to 100.
 */
export function formatPercent(value: number | null | undefined, fractionDigits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';

  return `${value.toFixed(fractionDigits)}%`;
}

/**
 * The month a `YYYY-MM` key names, in words.
 */
export function presentMonthKey(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);

  if (!year || !month) return monthKey;

  return new Intl.DateTimeFormat('en-UG', { month: 'long', year: 'numeric' }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

/**
 * The conversion funnel, flattened into the order it is read in.
 */
export interface FunnelStep {
  /** The name of the step. */
  label: string;
  /** What the step is measured against. */
  description: string;
  /** The share that made it through. */
  percentage: number;
  /** How many made it through. */
  numerator: number;
  /** How many there were to begin with. */
  denominator: number;
}

/**
 * The agency's conversion funnel, in the order a lead travels through it.
 */
export function buildFunnel(overview: AgencyOverview): FunnelStep[] {
  const { conversion } = overview;

  return [
    {
      label: 'Enquiry to viewing',
      description: 'Enquiries that became a completed viewing',
      ...conversion.enquiryToViewing,
    },
    {
      label: 'Viewing to offer',
      description: 'Completed viewings that became a submitted offer',
      ...conversion.viewingToOffer,
    },
    {
      label: 'Offer to accepted',
      description: 'Submitted offers that were accepted',
      ...conversion.offerToAccepted,
    },
    {
      label: 'Enquiry to customer',
      description: 'Enquiries that became a customer record',
      ...conversion.enquiryToCustomer,
    },
    {
      label: 'Enquiry to sale',
      description: 'Enquiries that ended in an accepted offer',
      ...conversion.overall,
    },
  ];
}
