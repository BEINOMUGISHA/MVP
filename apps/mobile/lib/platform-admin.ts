import type { PlatformMetrics } from '@webinfo-net/shared';

import { convexMutation, convexQuery } from './session';

/** Platform console areas shown in the native app. */
export type MobilePlatformAdminSection =
  | 'agencies'
  | 'approvals'
  | 'analytics'
  | 'agents'
  | 'audit'
  | 'billing'
  | 'commissions'
  | 'disputes'
  | 'fraud'
  | 'landlords'
  | 'listings'
  | 'payments'
  | 'plans'
  | 'refunds'
  | 'revenue'
  | 'security'
  | 'settings'
  | 'subscriptions'
  | 'trust'
  | 'users'
  | 'viewing-passes';

/** A row returned by the platform console APIs. */
export type MobileAdminRecord = Record<string, unknown>;

/** One mobile card list in a platform console screen. */
export interface MobileAdminGroup {
  key: string;
  title: string;
  rows: MobileAdminRecord[];
  total?: number;
  page?: number;
  pageCount?: number;
}

export interface MobileAdminFilter {
  page?: number;
  pageSize?: number;
  status?: string;
  active?: string;
  role?: string;
  search?: string;
}

function isRecord(value: unknown): value is MobileAdminRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function groupFrom(key: string, title: string, value: unknown): MobileAdminGroup {
  if (Array.isArray(value)) {
    return { key, title, rows: value.filter(isRecord) };
  }

  if (!isRecord(value)) return { key, title, rows: [] };

  const rows = Array.isArray(value.rows) ? value.rows.filter(isRecord) : [];
  return {
    key,
    title,
    rows,
    total: typeof value.total === 'number' ? value.total : rows.length,
    page: typeof value.page === 'number' ? value.page : undefined,
    pageCount: typeof value.pageCount === 'number' ? value.pageCount : undefined,
  };
}

async function readGroup(
  key: string,
  title: string,
  endpoint: string,
  filters: MobileAdminFilter,
): Promise<MobileAdminGroup> {
  const value = await convexQuery<unknown>(endpoint as never, {
    pageSize: 20,
    ...filters,
  });
  return groupFrom(key, title, value);
}

function metricsGroup(title: string, value: unknown): MobileAdminGroup {
  if (!isRecord(value)) return { key: title, title, rows: [] };
  return {
    key: title,
    title,
    rows: Object.entries(value).map(([label, metric]) => ({ id: label, label, value: metric })),
  };
}

/** Load a platform admin view from the same Convex queries as the web console. */
export async function loadMobilePlatformAdminSection(
  section: MobilePlatformAdminSection,
  filters: MobileAdminFilter = {},
): Promise<MobileAdminGroup[]> {
  switch (section) {
    case 'agencies':
      return [await readGroup('agencies', 'Agencies', 'platform/agencies:listAgencies', filters)];
    case 'approvals':
      return [
        await readGroup(
          'approvals',
          'Agency approvals',
          'platform/agencies:listApprovals',
          filters,
        ),
      ];
    case 'analytics': {
      const [metrics, series, trends] = await Promise.all([
        convexQuery<unknown>('platform/analytics:metrics'),
        convexQuery<unknown>('platform/analytics:series', { days: 30 }),
        convexQuery<unknown>('platform/analytics:trends', { days: 30 }),
      ]);
      return [
        metricsGroup('Marketplace metrics', metrics),
        metricsGroup('30 day trends', trends),
        metricsGroup('Recent daily series', series),
      ];
    }
    case 'agents':
      return [
        await readGroup(
          'agents',
          'Agent verification',
          'platform/users:listAgentVerifications',
          filters,
        ),
      ];
    case 'audit':
      return [
        await readGroup('audit', 'Audit activity', 'platform/oversight:listAuditLogs', filters),
      ];
    case 'billing': {
      const [invoices, payments] = await Promise.all([
        convexQuery<unknown>('saas:listInvoices', { ...filters }),
        convexQuery<unknown>('saas:listPayments'),
      ]);
      return [
        groupFrom('invoices', 'Invoices', invoices),
        groupFrom('payments', 'Subscription payments', payments),
      ];
    }
    case 'commissions': {
      const [approvals, commissions, settlements, finance] = await Promise.all([
        readGroup(
          'commission-approvals',
          'Commission approvals',
          'platform/finance:listCommissionApprovals',
          filters,
        ),
        readGroup('commissions', 'Commissions', 'platform/finance:listCommissions', filters),
        readGroup(
          'settlements',
          'Settlements',
          'platform/finance:listCommissionSettlements',
          filters,
        ),
        convexQuery<unknown>('platform/finance:financeSummary'),
      ]);
      return [metricsGroup('Commission totals', finance), approvals, commissions, settlements];
    }
    case 'disputes':
      return [await readGroup('disputes', 'Disputes', 'platform/finance:listDisputes', filters)];
    case 'fraud':
      return [
        await readGroup('fraud', 'Fraud signals', 'platform/oversight:listFraudSignals', filters),
      ];
    case 'landlords':
      return [
        await readGroup(
          'landlords',
          'Landlord verification',
          'platform/users:listLandlordVerifications',
          filters,
        ),
      ];
    case 'listings':
      return [
        await readGroup(
          'listings',
          'Listing moderation',
          'platform/moderation:listListings',
          filters,
        ),
      ];
    case 'payments': {
      const [unreconciled, payments, finance] = await Promise.all([
        readGroup(
          'unreconciled',
          'Payments to reconcile',
          'platform/finance:listUnreconciled',
          filters,
        ),
        readGroup('payments', 'Platform payments', 'platform/finance:listPayments', filters),
        convexQuery<unknown>('platform/finance:financeSummary'),
      ]);
      return [metricsGroup('Payment totals', finance), unreconciled, payments];
    }
    case 'plans':
      return [await readGroup('plans', 'Plan catalogue', 'plans:listAllPlans', filters)];
    case 'refunds':
      return [
        await readGroup(
          'refunds',
          'Refund requests',
          'platform/finance:listRefundRequests',
          filters,
        ),
      ];
    case 'revenue': {
      const [metrics, finance, series] = await Promise.all([
        convexQuery<unknown>('platform/analytics:metrics'),
        convexQuery<unknown>('platform/finance:financeSummary'),
        convexQuery<unknown>('platform/analytics:series', { days: 30 }),
      ]);
      return [
        metricsGroup('Revenue metrics', metrics),
        metricsGroup('Ledger summary', finance),
        metricsGroup('Daily revenue', series),
      ];
    }
    case 'security': {
      const posture = await convexQuery<unknown>('platform/oversight:securityPosture');
      const findings = isRecord(posture) && Array.isArray(posture.findings) ? posture.findings : [];
      return [
        metricsGroup('Security posture', posture),
        groupFrom('findings', 'Findings', findings),
      ];
    }
    case 'settings':
      return [
        await readGroup('settings', 'Platform settings', 'platform/oversight:listConfig', filters),
      ];
    case 'subscriptions':
      return [
        await readGroup('subscriptions', 'Agency subscriptions', 'saas:listSubscriptions', filters),
      ];
    case 'trust': {
      const [reports, reviews, duplicates] = await Promise.all([
        convexQuery<unknown>(
          'trust:listListingReports',
          filters.status ? { status: filters.status } : {},
        ),
        convexQuery<unknown>('trust:listPropertyReviewsForModeration'),
        convexQuery<unknown>('trust:listDuplicateListingFlags'),
      ]);
      return [
        groupFrom('reports', 'Listing reports', reports),
        groupFrom('reviews', 'Property reviews', reviews),
        groupFrom('duplicates', 'Possible duplicate listings', duplicates),
      ];
    }
    case 'users':
      return [await readGroup('users', 'People and roles', 'platform/users:listUsers', filters)];
    case 'viewing-passes': {
      const [packages, passes] = await Promise.all([
        readGroup(
          'packages',
          'Viewing pass packages',
          'platform/moderation:listViewingPackages',
          filters,
        ),
        readGroup(
          'passes',
          'Sold viewing passes',
          'platform/moderation:listViewingPasses',
          filters,
        ),
      ]);
      return [packages, passes];
    }
  }
}

/** Apply a platform-console action through the same guarded backend mutations as web. */
export async function applyMobilePlatformAdminAction(input: {
  section: MobilePlatformAdminSection;
  group: string;
  row: MobileAdminRecord;
  action: string;
  note?: string;
  value?: string;
}): Promise<void> {
  const { section, group, row, action, note, value } = input;
  const id = String(row.id ?? row._id ?? '');
  const mutation = (name: string, args: Record<string, unknown>) =>
    convexMutation<unknown>(name as never, args).then(() => undefined);

  if (section === 'approvals') {
    return mutation('platform/agencies:decideApproval', {
      verificationId: id,
      decision: action === 'approve' ? 'approved' : 'rejected',
      reviewNotes: note,
    });
  }
  if (section === 'agencies') {
    return mutation('platform/agencies:setAgencyActive', {
      agencyId: id,
      isActive: action === 'activate',
      reason: note,
    });
  }
  if (section === 'agents') {
    return mutation('platform/users:decideAgentVerification', {
      userId: id,
      decision: action === 'verify' ? 'verified' : 'rejected',
      notes: note,
    });
  }
  if (section === 'landlords') {
    return mutation('platform/users:decideLandlordVerification', {
      landlordId: id,
      isVerified: action === 'verify',
      notes: note,
    });
  }
  if (section === 'listings') {
    return mutation('platform/moderation:decideListing', {
      propertyId: id,
      decision: action === 'publish' ? 'published' : 'rejected',
      reason: note,
    });
  }
  if (section === 'users') {
    if (action === 'change-role') {
      return mutation('platform/users:setUserRole', { userId: id, role: value, reason: note });
    }
    return mutation('platform/users:setUserSuspended', {
      userId: id,
      isSuspended: action === 'suspend',
      reason: note,
    });
  }
  if (section === 'viewing-passes' && group === 'packages') {
    return mutation('platform/moderation:setPackageActive', {
      packageId: id,
      isActive: action === 'activate',
      reason: note,
    });
  }
  if (section === 'refunds') {
    return mutation('platform/finance:decideRefund', {
      refundId: id,
      decision: action === 'complete' ? 'completed' : 'declined',
      reason: note,
    });
  }
  if (section === 'disputes') {
    const status = action === 'investigate' ? 'under-review' : 'resolved';
    return mutation('platform/finance:updateDispute', {
      disputeId: id,
      status,
      note,
      resolution: status === 'resolved' ? 'no-action' : undefined,
    });
  }
  if (section === 'fraud') {
    return mutation('platform/oversight:updateFraudSignal', {
      signalId: id,
      status: action === 'investigate' ? 'investigating' : 'dismissed',
      resolutionNote: note,
    });
  }
  if (section === 'trust' && group === 'reports') {
    return mutation('trust:decideListingReport', {
      reportId: id,
      status:
        action === 'investigate'
          ? 'investigating'
          : action === 'resolve'
            ? 'resolved'
            : 'dismissed',
      resolution: note,
    });
  }
  if (section === 'trust' && group === 'reviews') {
    return mutation('trust:moderatePropertyReview', {
      reviewId: id,
      decision: action === 'approve' ? 'approved' : 'rejected',
    });
  }
  if (section === 'trust' && group === 'duplicates') {
    return mutation('trust:decideDuplicateListingFlag', {
      flagId: id,
      status: action === 'confirm' ? 'confirmed' : 'dismissed',
      resolution: note,
    });
  }
  if (section === 'settings') {
    const current = row.value;
    const nextValue = typeof current === 'boolean' ? !current : value;
    return mutation('platform/oversight:setConfig', {
      key: row.key,
      value: nextValue,
      reason: note,
    });
  }

  throw new Error('This item is read-only on mobile.');
}

/** Platform-wide figures shown on the phone's admin landing screen. */
export interface MobilePlatformOverview {
  counts: {
    agencies: number;
    activeAgencies: number;
    users: number;
    suspendedUsers: number;
    properties: number;
    publishedListings: number;
    pendingListings: number;
    viewingPassSales: number;
    completedViewings: number;
    rentalTransactions: number;
    salesTransactions: number;
    auditEntries: number;
  };
  revenue: { platform: number; subscription: number; viewingPass: number; currency: string };
  queues: {
    pendingApprovals: number;
    pendingListings: number;
    pendingRefunds: number;
    openDisputes: number;
    openFraudSignals: number;
    unreconciledPayments: number;
  };
  recentActivity: {
    id: string;
    action: string;
    entityType: string;
    severity: string;
    outcome: string;
    createdAt: number;
  }[];
  generatedAt: number;
}

export interface MobileReceiptVerification {
  valid: boolean;
  receiptNumber?: string;
  reference?: string;
  purpose?: string;
  provider?: string;
  amount?: number;
  currency?: string;
  paidAt?: number;
  status?: string;
}

/** Read the same platform-wide figures as the web admin overview. */
export async function getMobilePlatformOverview(): Promise<{
  overview: MobilePlatformOverview;
  metrics: PlatformMetrics;
}> {
  const [overview, metrics] = await Promise.all([
    convexQuery<MobilePlatformOverview>('platform/overview:overview'),
    convexQuery<PlatformMetrics>('platform/analytics:metrics'),
  ]);

  return { overview, metrics };
}

/** Check a receipt using the backend's platform audit permission check. */
export function verifyMobilePaymentReceipt(receiptNumber: string) {
  return convexQuery<MobileReceiptVerification>('payments:verifyPaymentReceipt', {
    receiptNumber: receiptNumber.trim(),
  });
}

/** Build an absolute link to an existing page in the responsive web console. */
export function platformAdminWebUrl(path: string): string {
  const base = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://propview1.vercel.app').replace(
    /\/$/,
    '',
  );
  return `${base}${path}`;
}
