import { Handshake, Inbox, TrendingUp } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { LeadsPanel } from '@/components/dashboard/agency-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getLeads } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, formatPercent } from '@/lib/dashboard';
import { withinLastDays } from '@/lib/server/clock';

export const metadata: Metadata = {
  title: 'Leads — WEB INFO-NET',
  description: 'Every enquiry your agency has received, and where each one stands.',
};

/**
 * The pipeline of leads.
 *
 * A lead is somebody who asked about a property and has not yet become a
 * customer. This screen is the list of what has come in and what still needs
 * an answer.
 */
export default async function LeadsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Leads"
      subtitle={context.agency?.name}
      requirePermission="inquiry:respond"
    >
      <LeadsBody context={context} />
    </AgencyGate>
  );
}

/** The leads body. */
async function LeadsBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const leads = await getLeads(agencyId);

  const open = leads.filter((lead) => lead.status === 'new' || lead.status === 'read');
  const fresh = leads.filter((lead) => withinLastDays(lead.createdAt, 7));
  const converted = leads.filter((lead) => lead.converted);

  return (
    <AppShell
      title="Leads"
      subtitle={`${agency.name} · ${leads.length} leads`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total leads"
            value={formatCount(leads.length)}
            icon={Inbox}
            tone="emerald"
            footnote="Every enquiry your agency has received"
          />

          <StatCard
            label="Still open"
            value={formatCount(open.length)}
            icon={TrendingUp}
            tone="gold"
            footnote={`${formatPercent(
              leads.length ? (open.length / leads.length) * 100 : 0,
            )} of all leads`}
          />

          <StatCard
            label="Last 7 days"
            value={formatCount(fresh.length)}
            tone="green"
            footnote="Leads that came in this week"
          />

          <StatCard
            label="Converted"
            value={formatCount(converted.length)}
            tone="ink"
            footnote={`${formatPercent(
              leads.length ? (converted.length / leads.length) * 100 : 0,
            )} became customer records`}
          />
        </div>

        <DashboardCard
          title="All leads"
          eyebrow="Pipeline"
          description="Search, sort, filter and export the pipeline."
        >
          {leads.length === 0 ? (
            <EmptyState
              icon={Handshake}
              title="No leads yet"
              description="When somebody enquires about one of your listings, the enquiry appears here."
            />
          ) : (
            <LeadsPanel leads={leads} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
