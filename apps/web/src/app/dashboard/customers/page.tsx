import { Contact, TrendingUp, UserRoundCheck } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { CustomersPanel } from '@/components/dashboard/agency-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getCustomers } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, formatPercent, presentCustomerType } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Customers — WEB INFO-NET',
  description: 'The customers your agency has dealt with, and what they are looking for.',
};

/**
 * The customer records.
 *
 * A customer record is the agency's memory of somebody: what they want, what
 * they have been shown and where the conversation got to.
 */
export default async function CustomersPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Customers"
      subtitle={context.agency?.name}
      requirePermission="customer:manage"
    >
      <CustomersBody context={context} />
    </AgencyGate>
  );
}

/** The customer records body. */
async function CustomersBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const customers = await getCustomers(agencyId);

  const verified = customers.filter((customer) => customer.kycStatus === 'verified');
  const active = customers.filter(
    (customer) => customer.stage !== 'closed' && customer.stage !== 'lost',
  );

  const byType = new Map<string, number>();

  for (const customer of customers) {
    byType.set(customer.type, (byType.get(customer.type) ?? 0) + 1);
  }

  return (
    <AppShell
      title="Customers"
      subtitle={`${agency.name} · ${customers.length} records`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Customer records"
            value={formatCount(customers.length)}
            icon={Contact}
            tone="emerald"
            footnote={`${active.length} still in play`}
          />

          <StatCard
            label="KYC verified"
            value={formatCount(verified.length)}
            icon={UserRoundCheck}
            tone="green"
            footnote={`${formatPercent(
              customers.length ? (verified.length / customers.length) * 100 : 0,
            )} of your customers`}
          />

          <StatCard
            label="With an offer"
            value={formatCount(customers.filter((customer) => customer.offerCount > 0).length)}
            icon={TrendingUp}
            tone="gold"
            footnote="Customers who have made an offer"
          />

          <StatCard
            label="Buyers and tenants"
            value={formatCount(
              customers.filter(
                (customer) => customer.type === 'buyer' || customer.type === 'tenant',
              ).length,
            )}
            tone="ink"
            footnote="Looking for a property to buy or rent"
          />
        </div>

        <DashboardCard
          title="Customer records"
          eyebrow="Everyone"
          description="Search, sort, filter and export the list."
        >
          {customers.length === 0 ? (
            <EmptyState
              icon={Contact}
              title="No customer records yet"
              description="When somebody enquires about one of your listings, they become a customer record and appear here."
            />
          ) : (
            <CustomersPanel customers={customers} />
          )}
        </DashboardCard>

        {byType.size > 0 ? (
          <DashboardCard
            title="Who they are"
            eyebrow="Breakdown"
            description="The kinds of customer your agency works with."
          >
            <ul className="flex flex-col divide-y divide-ink-100">
              {[...byType.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([type, count]) => (
                  <li key={type} className="flex items-center justify-between py-2.5">
                    <span className="text-[13px] text-ink-600">{presentCustomerType(type)}</span>
                    <span className="text-[13px] font-semibold tabular-nums text-ink-900">
                      {count}
                    </span>
                  </li>
                ))}
            </ul>
          </DashboardCard>
        ) : null}
      </div>
    </AppShell>
  );
}
