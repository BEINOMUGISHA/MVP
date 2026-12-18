import { AlertTriangle, Building2, UserRoundCheck, Users } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { TenantsPanel } from '@/components/dashboard/rental-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { getTenants } from '@/lib/data/rental-repository';
import { formatCount, formatPercent } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Tenants — WEB INFO-NET',
  description: 'The people who rent through your agency, and where they stand.',
};

/**
 * The tenant records.
 *
 * A tenant is the person who rents. This screen is where the agency keeps
 * track of them: who they are, whether their identity has been checked, and
 * how far through their tenancy they are.
 */
export default async function TenantsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Tenants"
      subtitle={context.agency?.name}
      requirePermission="tenant:manage"
    >
      <TenantsBody context={context} />
    </AgencyGate>
  );
}

/** The tenants body. */
async function TenantsBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const tenants = await getTenants(agency.id);

  const verified = tenants.filter((tenant) => tenant.kycStatus === 'verified');
  const active = tenants.filter((tenant) => tenant.status === 'active');
  const onNotice = tenants.filter((tenant) => tenant.status === 'notice-given');

  return (
    <AppShell
      title="Tenants"
      subtitle={`${agency.name} · ${tenants.length} tenants`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Tenants"
            value={formatCount(tenants.length)}
            icon={Users}
            tone="emerald"
            footnote="People on your books"
          />

          <StatCard
            label="Active tenancies"
            value={formatCount(active.length)}
            icon={Building2}
            tone="green"
            footnote="Currently in a signed lease"
          />

          <StatCard
            label="KYC verified"
            value={formatCount(verified.length)}
            icon={UserRoundCheck}
            tone="gold"
            footnote={`${formatPercent(
              tenants.length ? (verified.length / tenants.length) * 100 : 0,
            )} of your tenants`}
          />

          <StatCard
            label="Given notice"
            value={formatCount(onNotice.length)}
            icon={AlertTriangle}
            tone="ink"
            footnote="Expected to leave"
          />
        </div>

        <DashboardCard
          title="Tenant records"
          eyebrow="Everyone"
          description="Search, sort, filter and export the list."
        >
          {tenants.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No tenants yet"
              description="When your agency takes on a tenant, they will appear here."
            />
          ) : (
            <TenantsPanel tenants={tenants} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
