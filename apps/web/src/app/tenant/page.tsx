import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Home } from 'lucide-react';

import { formatCurrency } from '@webinfo-net/shared';
import { AppShell } from '@/components/layout/app-shell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { getCurrentUser, getSessionToken } from '@/lib/auth/session';
import { convexQuery } from '@/lib/data/convex-client';

export const metadata: Metadata = { title: 'Tenant dashboard — WEB INFO-NET' };

interface Tenancy {
  lease: {
    _id: string;
    status: string;
    rentAmount: number;
    paymentPeriod: string;
    startDate: number;
    endDate: number;
  } | null;
  property: { title: string; address?: string; district?: string } | null;
  schedule: { dueDayOfMonth: number } | null;
}

interface RentSummary {
  leaseId: string;
  summary: { totalOutstanding: number; totalArrears: number; periodsInArrears: number };
}

/** Tenant home backed only by the signed-in user's tenancy records. */
export default async function TenantDashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?redirectTo=%2Ftenant');
  if (user.role !== 'tenant') redirect('/listings');

  const token = await getSessionToken();
  let tenancies: Tenancy[] = [];
  let summaries: RentSummary[] = [];
  let failed = false;

  try {
    [tenancies, summaries] = await Promise.all([
      convexQuery<Tenancy[]>('tenants:myTenancy', {}, token),
      convexQuery<RentSummary[]>('rent:myRentSummary', {}, token),
    ]);
  } catch {
    failed = true;
  }

  if (failed) {
    return (
      <AppShell
        title="Your tenancy"
        permissions={[]}
        userName={user.fullName}
        userAvatarUrl={user.avatarUrl}
      >
        <Card>
          <CardContent className="py-6">
            <ErrorState
              title="Tenancy unavailable"
              description="We could not load your tenancy records. Try again shortly."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const balances = new Map(summaries.map((item) => [item.leaseId, item.summary]));
  const totalOutstanding = summaries.reduce(
    (total, item) => total + item.summary.totalOutstanding,
    0,
  );
  const totalArrears = summaries.reduce((total, item) => total + item.summary.totalArrears, 0);
  const arrearsPeriods = summaries.reduce(
    (total, item) => total + item.summary.periodsInArrears,
    0,
  );

  return (
    <AppShell
      title="Your tenancy"
      subtitle="Rent, home and maintenance"
      permissions={[]}
      userName={user.fullName}
      userAvatarUrl={user.avatarUrl}
    >
      <div className="flex flex-col gap-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric title="Tenancies" value={tenancies.length.toLocaleString('en-UG')} />
          <Metric title="Outstanding" value={formatCurrency(totalOutstanding)} />
          <Metric title="In arrears" value={formatCurrency(totalArrears)} />
          <Metric title="Late periods" value={arrearsPeriods.toLocaleString('en-UG')} />
        </div>
        {tenancies.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {tenancies.map(({ lease, property, schedule }) => {
              if (!lease) return null;
              const summary = balances.get(lease._id);
              return (
                <Card key={lease._id}>
                  <CardHeader>
                    <CardTitle>{property?.title ?? 'Your home'}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 pt-3">
                    <p className="text-sm text-ink-500">
                      {property?.address ?? property?.district ?? 'Address not available'}
                    </p>
                    <p className="text-sm text-ink-700">
                      {formatCurrency(lease.rentAmount)} · {lease.paymentPeriod} · due day{' '}
                      {schedule?.dueDayOfMonth ?? 1}
                    </p>
                    <p className="text-sm text-ink-600">
                      Outstanding: <strong>{formatCurrency(summary?.totalOutstanding ?? 0)}</strong>
                      {summary?.totalArrears
                        ? ` · Arrears ${formatCurrency(summary.totalArrears)}`
                        : ''}
                    </p>
                    <p className="text-xs text-ink-500">Lease {lease.status}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card>
            <CardContent className="py-6">
              <EmptyState
                icon={Home}
                title="No tenancy linked yet"
                description="Ask your landlord or managing agency to link your active tenancy to the email on this account. Your lease, rent and maintenance updates will appear here once it is connected."
                action={{ label: 'Browse rental properties', href: '/listings?transactionType=rent' }}
                secondaryAction={{ label: 'Contact support', href: '/support' }}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

function Metric({ title, value }: { title: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-sm text-ink-500">{title}</p>
        <p className="mt-2 break-words font-display text-xl font-bold text-ink-900">{value}</p>
      </CardContent>
    </Card>
  );
}
