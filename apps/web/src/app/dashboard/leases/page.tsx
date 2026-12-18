import { CalendarClock, FileText, KeyRound, RefreshCw } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { LeasesPanel } from '@/components/dashboard/rental-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { getLeases } from '@/lib/data/rental-repository';
import { formatCount } from '@/lib/dashboard';
import { currentTime, DAY_MS } from '@/lib/server/clock';

export const metadata: Metadata = {
  title: 'Leases — WEB INFO-NET',
  description: 'The tenancies your agency manages, and the ones about to end.',
};

/**
 * The leases.
 *
 * A lease is the agreement between the agency and a tenant. This screen shows
 * every one of them, and singles out the ones close to their end date — the
 * tenancies the agency needs to talk to a tenant about before they lapse.
 */
export default async function LeasesPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Leases"
      subtitle={context.agency?.name}
      requirePermission="lease:manage"
    >
      <LeasesBody context={context} />
    </AgencyGate>
  );
}

/** The leases body. */
async function LeasesBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const leases = await getLeases(agency.id);

  const active = leases.filter((lease) => lease.status === 'active');
  const now = currentTime();
  const expiring = active.filter((lease) => lease.endDate - now <= 60 * DAY_MS);
  const terminated = leases.filter((lease) => lease.status === 'terminated');

  const monthlyRent = active.reduce((total, lease) => total + lease.rentAmount, 0);

  return (
    <AppShell
      title="Leases"
      subtitle={`${agency.name} · ${leases.length} leases`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Active leases"
            value={formatCount(active.length)}
            icon={KeyRound}
            tone="emerald"
            footnote="Tenancies running today"
          />

          <StatCard
            label="Rent on the books"
            value={formatCount(monthlyRent)}
            icon={FileText}
            tone="green"
            footnote="Charged each period"
          />

          <StatCard
            label="Expiring soon"
            value={formatCount(expiring.length)}
            icon={CalendarClock}
            tone="gold"
            footnote="Ending within 60 days"
          />

          <StatCard
            label="Ended early"
            value={formatCount(terminated.length)}
            icon={RefreshCw}
            tone="ink"
            footnote="Terminated before their term"
          />
        </div>

        <DashboardCard
          title="Lease records"
          eyebrow="Every tenancy"
          description="Search, sort, filter and export the list."
        >
          {leases.length === 0 ? (
            <EmptyState
              icon={KeyRound}
              title="No leases yet"
              description="The agreements your agency writes will appear here."
            />
          ) : (
            <LeasesPanel leases={leases} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
