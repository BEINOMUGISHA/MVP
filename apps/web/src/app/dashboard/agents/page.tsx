import { BarChart3, Trophy } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AgentsPanel } from '@/components/dashboard/agency-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/states';
import { getAgentPerformanceRows } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, formatPercent, presentRole } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Agents — WEB INFO-NET',
  description: 'How every agent in your agency is performing.',
};

/**
 * Agent management.
 *
 * The table is the agency's view of its own people: what each agent is
 * carrying, how their enquiries convert and what they have earned. It is the
 * screen an owner uses to decide who needs more listings and who needs help.
 */
export default async function AgentsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Agents"
      subtitle={context.agency?.name}
      requirePermission="report:read"
    >
      <AgentsBody context={context} />
    </AgencyGate>
  );
}

/** The agents body. */
async function AgentsBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const agents = await getAgentPerformanceRows(agencyId);

  const active = agents.filter((agent) => agent.isActive);
  const best = active[0];
  const averageConversion =
    active.length > 0
      ? active.reduce((total, agent) => total + agent.conversionRate.percentage, 0) / active.length
      : 0;

  const totalCommission = active.reduce((total, agent) => total + agent.commissionEarned, 0);

  return (
    <AppShell
      title="Agents"
      subtitle={`${agency.name} · ${agents.length} people`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Agents"
            value={formatCount(agents.length)}
            icon={BarChart3}
            tone="emerald"
            footnote={`${active.length} active · ${agents.length - active.length} inactive`}
          />

          <StatCard
            label="Average conversion"
            value={formatPercent(averageConversion)}
            tone="green"
            footnote="Across the active team"
          />

          <StatCard
            label="Top performer"
            value={best ? (best.fullName.split(' ')[0] ?? best.fullName) : '—'}
            tone="gold"
            footnote={best ? `${best.completedViewings} completed viewings` : 'No data yet'}
          />

          <StatCard
            label="Commission earned"
            value={formatCount(totalCommission)}
            tone="ink"
            footnote="By the whole team"
          />
        </div>

        {best ? (
          <DashboardCard
            title="Leading the way"
            eyebrow="This month"
            description="The agent with the most completed viewings."
          >
            <Link
              href={`/dashboard/agents/${best.userId}`}
              className="flex items-center gap-4 rounded-xl border border-ink-200 p-4 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
            >
              <Avatar name={best.fullName} src={best.avatarUrl} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="font-display text-h5 font-bold text-ink-900">{best.fullName}</p>
                <p className="text-[13px] text-ink-500">
                  {presentRole(best.agencyRole)} · {best.properties} listings ·{' '}
                  {best.completedViewings} completed viewings
                </p>
              </div>
              <Badge variant="soft" size="md" dot>
                <Trophy className="size-3.5" aria-hidden />
                Top performer
              </Badge>
            </Link>
          </DashboardCard>
        ) : null}

        <DashboardCard
          title="Agent performance"
          eyebrow="Everyone"
          description="Search, sort, filter and export the table."
        >
          {agents.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No agents yet"
              description="Invite agents to your agency and their performance will appear here."
            />
          ) : (
            <AgentsPanel agents={agents} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
