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
        <section className="relative isolate overflow-hidden rounded-[26px] bg-[#102b25] px-5 py-6 text-white shadow-[0_20px_60px_-30px_rgba(16,43,37,0.5)] sm:px-8 sm:py-8">
          <div className="pointer-events-none absolute -right-16 -top-36 size-[26rem] rounded-full border border-white/[0.08] bg-white/[0.025]" />
          <div className="pointer-events-none absolute -bottom-40 right-[20%] size-[22rem] rounded-full border border-white/[0.06]" />
          <div className="relative grid gap-5 lg:grid-cols-[1fr_1.1fr] lg:items-end">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-100/70">
                Tenant home · Rent and lease
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] sm:text-3xl">
                Good to see you, {user.fullName.trim().split(/\s+/)[0]}.
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/80">
                Your home, rent balance and lease details in one clear place.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
              <TenantSummary label="Tenancies" value={tenancies.length.toLocaleString('en-UG')} />
              <TenantSummary label="Outstanding" value={formatCurrency(totalOutstanding)} />
              <TenantSummary label="Late periods" value={arrearsPeriods.toLocaleString('en-UG')} />
              <TenantSummary label="In arrears" value={formatCurrency(totalArrears)} />
            </div>
          </div>
        </section>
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
                action={{
                  label: 'Browse rental properties',
                  href: '/listings?transactionType=rent',
                }}
                secondaryAction={{ label: 'Contact support', href: '/support' }}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

function TenantSummary({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#173b32]/85 px-3 py-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-emerald-100/65">
        {label}
      </p>
      <p className="mt-1 break-words font-display text-lg font-bold tabular-nums text-white">
        {value}
      </p>
    </div>
  );
}
