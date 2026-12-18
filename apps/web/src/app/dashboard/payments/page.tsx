import { Receipt } from 'lucide-react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

import { AppShell } from '@/components/layout/app-shell';
import { ReconciliationDashboard } from '@/components/payments/reconciliation-dashboard';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { getCurrentUser } from '@/lib/auth/session';
import { getAllPayments, getPendingRefunds, getReconciliationSummary } from '@/lib/data/repository';
import type { GatewayPayment, GatewayPendingRefund, GatewayReconciliation } from '@/lib/data/types';

export const metadata: Metadata = {
  title: 'Payments — WEB INFO-NET',
  description:
    'Reconcile the payments the platform recorded against the payments the providers reported, and see which providers are taking real money.',
};

/** The platform roles that may open this screen. */
const PLATFORM_ROLES = ['platform-super-admin', 'platform-support-admin', 'platform-admin'];

/**
 * Everything the screen needs.
 */
interface PaymentData {
  summary: GatewayReconciliation | null;
  payments: GatewayPayment[];
  pendingRefunds: GatewayPendingRefund[];
}

/**
 * Load the dashboard, without letting a failure escape into the render.
 *
 * The result is data *or* a reason, so the JSX below never has to be built
 * inside a `try`.
 */
async function loadPayments(): Promise<{ ok: true; data: PaymentData } | { ok: false }> {
  try {
    const [summary, payments, pendingRefunds] = await Promise.all([
      getReconciliationSummary(),
      getAllPayments(),
      getPendingRefunds(),
    ]);

    return { ok: true, data: { summary, payments, pendingRefunds } };
  } catch {
    return { ok: false };
  }
}

export default async function PaymentsPage() {
  const user = await getCurrentUser();

  if (!user) {
    return (
      <AppShell title="Payments" subtitle="Reconciliation">
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={Receipt}
              title="Sign in to reconcile payments"
              description="The reconciliation dashboard is for platform staff, so it lives behind your account."
              action={{ label: 'Sign in', href: '/login' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  if (PLATFORM_ROLES.includes(user.role)) {
    redirect('/admin/payments');
  }

  if (!PLATFORM_ROLES.includes(user.role)) {
    return (
      <AppShell title="Payments" subtitle={user.fullName}>
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={Receipt}
              title="This screen is for platform staff"
              description="Reconciling payments compares what the platform recorded against what the providers reported, and that is a platform-wide operation."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const result = await loadPayments();

  if (!result.ok) {
    return (
      <AppShell title="Payments" subtitle="Reconciliation">
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="We could not load the reconciliation"
              description="Check your connection and try again. Nothing has been changed."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const { summary, payments, pendingRefunds } = result.data;

  return (
    <AppShell title="Payments" subtitle="Reconciliation">
      <ReconciliationDashboard
        summary={summary}
        payments={payments}
        pendingRefunds={pendingRefunds}
      />
    </AppShell>
  );
}
