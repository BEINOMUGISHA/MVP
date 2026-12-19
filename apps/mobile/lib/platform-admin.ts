import type { PlatformMetrics } from '@webinfo-net/shared';

import { convexQuery } from './session';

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
  const base = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://propviewv1.vercel.app').replace(/\/$/, '');
  return `${base}${path}`;
}
