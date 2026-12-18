import { CircleCheckBig, Hammer, TriangleAlert, Wrench } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { MaintenancePanel } from '@/components/dashboard/rental-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { getMaintenanceRequests } from '@/lib/data/rental-repository';
import { formatCount } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Maintenance — WEB INFO-NET',
  description: 'The faults your tenants have reported, and the work done about them.',
};

/**
 * The maintenance desk.
 *
 * Every fault a tenant reports lands here, and every job the agency hands out
 * is tracked from the moment it is assigned to the moment it is signed off.
 * The estimate and the actual cost are kept apart, so that the difference
 * between them — which is worth knowing — is visible rather than lost.
 */
export default async function MaintenancePage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Maintenance"
      subtitle={context.agency?.name}
      requirePermission="maintenance:manage"
    >
      <MaintenanceBody context={context} />
    </AgencyGate>
  );
}

/** The maintenance body. */
async function MaintenanceBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const requests = await getMaintenanceRequests(agency.id);

  const open = requests.filter((request) => request.status === 'open');
  const inProgress = requests.filter((request) => request.status === 'in-progress');
  const resolved = requests.filter((request) => request.status === 'resolved');

  const estimated = requests.reduce((total, request) => total + (request.estimatedCost ?? 0), 0);
  const actual = requests.reduce((total, request) => total + (request.actualCost ?? 0), 0);

  return (
    <AppShell
      title="Maintenance"
      subtitle={`${agency.name} · ${requests.length} requests`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Open faults"
            value={formatCount(open.length)}
            icon={TriangleAlert}
            tone="gold"
            footnote="Reported and not yet picked up"
          />

          <StatCard
            label="In progress"
            value={formatCount(inProgress.length)}
            icon={Wrench}
            tone="emerald"
            footnote="Work under way"
          />

          <StatCard
            label="Resolved"
            value={formatCount(resolved.length)}
            icon={CircleCheckBig}
            tone="green"
            footnote="Signed off"
          />

          <StatCard
            label="Cost of the work"
            value={formatCount(actual)}
            icon={Hammer}
            tone="ink"
            footnote={`${formatCount(estimated)} estimated`}
          />
        </div>

        <DashboardCard
          title="Maintenance requests"
          eyebrow="Every fault"
          description="Search, sort, filter and export the list."
        >
          {requests.length === 0 ? (
            <EmptyState
              icon={Wrench}
              title="No maintenance requests"
              description="Faults reported by your tenants will appear here."
            />
          ) : (
            <MaintenancePanel requests={requests} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
