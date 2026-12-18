import { Building, UserRoundCheck, Users } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { LandlordsPanel } from '@/components/dashboard/agency-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getLandlords } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, formatPercent } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Landlords — WEB INFO-NET',
  description: 'The property owners your agency manages, and what is owed to them.',
};

/**
 * The landlord records.
 *
 * A landlord is the person whose property the agency manages. The identity
 * and tax details are hidden from anybody who may not manage landlords — the
 * backend redacts them before the list ever reaches the browser.
 */
export default async function LandlordsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Landlords"
      subtitle={context.agency?.name}
      requirePermission="landlord:manage"
    >
      <LandlordsBody context={context} />
    </AgencyGate>
  );
}

/** The landlords body. */
async function LandlordsBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const landlords = await getLandlords(agencyId);

  const verified = landlords.filter((landlord) => landlord.kycStatus === 'verified');
  const totalOutstanding = landlords.reduce(
    (total, landlord) => total + landlord.outstandingBalance,
    0,
  );

  const managedProperties = landlords.reduce(
    (total, landlord) => total + landlord.propertyCount,
    0,
  );

  return (
    <AppShell
      title="Landlords"
      subtitle={`${agency.name} · ${landlords.length} landlords`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Landlords"
            value={formatCount(landlords.length)}
            icon={Users}
            tone="emerald"
            footnote="People whose property you manage"
          />

          <StatCard
            label="KYC verified"
            value={formatCount(verified.length)}
            icon={UserRoundCheck}
            tone="green"
            footnote={`${formatPercent(
              landlords.length ? (verified.length / landlords.length) * 100 : 0,
            )} of your landlords`}
          />

          <StatCard
            label="Managed properties"
            value={formatCount(managedProperties)}
            icon={Building}
            tone="gold"
            footnote="Across every landlord"
          />

          <StatCard
            label="Owed to landlords"
            value={formatCount(totalOutstanding)}
            tone="ink"
            footnote="Rent collected but not yet remitted"
          />
        </div>

        <DashboardCard
          title="Landlord records"
          eyebrow="Everyone"
          description="Search, sort, filter and export the list."
        >
          {landlords.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No landlords yet"
              description="When your agency records a property owner, they will appear here."
            />
          ) : (
            <LandlordsPanel landlords={landlords} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
