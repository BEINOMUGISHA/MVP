import { ArrowLeft, CalendarCheck, Home, Percent, TrendingUp, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { formatDate } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import {
  Table,
  TableBody,
  TableCell,
  TableCellNumber,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getAgentPerformance } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import {
  formatCount,
  formatPercent,
  presentRole,
  presentStatus,
  statusBadgeVariant,
} from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Agent — WEB INFO-NET',
  description: 'One agent’s record and performance.',
};

/**
 * One agent's record.
 *
 * The page is reached from the agency performance table. The backend refuses
 * the read for anybody who is not in the agency, so the id in the URL cannot
 * be used to look at somebody else's agent.
 */
export default async function AgentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const context = await getDashboardContext();
  const { id } = await params;

  return (
    <AgencyGate
      context={context}
      title="Agent"
      subtitle={context.agency?.name}
      requirePermission="report:read"
    >
      <AgentDetailBody context={context} userId={id} />
    </AgencyGate>
  );
}

/** The agent detail body. */
async function AgentDetailBody({
  context,
  userId,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
  userId: string;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const agent = await getAgentPerformance(agencyId, userId);

  if (!agent) {
    return (
      <AppShell
        title="Agent"
        subtitle={agency.name}
        userName={context.userName}
        userAvatarUrl={context.userAvatarUrl}
        agencyName={agency.name}
        permissions={context.permissions}
      >
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={Users}
              title="That agent is not in your agency"
              description="Either they have left, or they belong to another agency — and either way, their record is not yours to read."
              action={{ label: 'Back to agents', href: '/dashboard/agents' }}
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  return (
    <AppShell
      title={agent.fullName}
      subtitle={`${agency.name} · ${presentRole(agent.agencyRole)}`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
      actions={
        <Button size="sm" variant="outline" asChild>
          <Link href="/dashboard/agents">
            <ArrowLeft aria-hidden />
            All agents
          </Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        {/* The agent. */}
        <Card>
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start">
            <Avatar name={agent.fullName} src={agent.avatarUrl} size="xl" />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-h4 font-bold tracking-[-0.014em] text-ink-900">
                  {agent.fullName}
                </h2>
                <Badge variant="neutral" size="sm">
                  {presentRole(agent.agencyRole)}
                </Badge>
                <Badge variant={agent.isActive ? 'soft' : 'warning'} size="sm" dot>
                  {agent.isActive ? 'Active' : 'Inactive'}
                </Badge>
              </div>

              <p className="mt-1 text-[13px] text-ink-500">
                {agent.email} {agent.phone ? `· ${agent.phone}` : ''}
              </p>

              <p className="mt-3 text-[12px] text-ink-400">
                Joined {formatDate(agent.joinedAt)} · scope:{' '}
                {agent.scope === 'assigned' ? 'assigned listings only' : 'the whole agency'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* The performance. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Listings"
            value={formatCount(agent.properties)}
            icon={Home}
            tone="emerald"
            footnote="Listings they are responsible for"
          />

          <StatCard
            label="Enquiries"
            value={formatCount(agent.enquiries)}
            icon={TrendingUp}
            tone="green"
            footnote={`${agent.openEnquiries} still open`}
          />

          <StatCard
            label="Viewings"
            value={formatCount(agent.completedViewings)}
            icon={CalendarCheck}
            tone="gold"
            footnote={`${agent.viewingsThisMonth} this month · ${agent.viewings} in total`}
          />

          <StatCard
            label="Commission earned"
            value={formatCount(agent.commissionEarned)}
            icon={Percent}
            tone="ink"
            footnote={`${formatCount(agent.commissionPending)} still to be paid`}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <DashboardCard
            title="Conversion rate"
            eyebrow="Performance"
            description="The share of their enquiries that became a completed viewing."
          >
            <div className="flex items-end gap-3">
              <p className="font-display text-h2 font-extrabold leading-none tabular-nums text-ink-900">
                {formatPercent(agent.conversionRate.percentage)}
              </p>
              <p className="pb-1 text-[13px] text-ink-500">
                {agent.conversionRate.numerator} of {agent.conversionRate.denominator}
              </p>
            </div>
          </DashboardCard>

          <DashboardCard
            title="Customers"
            eyebrow="Portfolio"
            description="The customers this agent looks after."
          >
            <div className="flex items-end gap-3">
              <p className="font-display text-h2 font-extrabold leading-none tabular-nums text-ink-900">
                {formatCount(agent.customers)}
              </p>
              <p className="pb-1 text-[13px] text-ink-500">customer records</p>
            </div>
          </DashboardCard>

          <DashboardCard
            title="Pending commission"
            eyebrow="Money"
            description="Commission earned but not yet paid."
          >
            <div className="flex items-end gap-3">
              <p className="font-display text-h2 font-extrabold leading-none tabular-nums text-ink-900">
                {formatCount(agent.commissionPending)}
              </p>
              <p className="pb-1 text-[13px] text-ink-500">awaiting payment</p>
            </div>
          </DashboardCard>
        </div>

        {/* The commission record. */}
        <DashboardCard
          title="Commission record"
          eyebrow="Money"
          description="Every commission this agent has earned."
          flush
        >
          {agent.commissions.length === 0 ? (
            <EmptyState
              icon={Percent}
              title="No commission yet"
              description="Commission appears here once this agent has closed a deal."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Basis</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Rate</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Earned</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {agent.commissions.map((commission) => {
                  const presentation = presentStatus(commission.status);

                  return (
                    <TableRow key={commission.id}>
                      <TableCell>
                        <Badge variant="neutral" size="sm">
                          {commission.basis}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-ink-700">{commission.type}</TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(presentation.tone)} size="sm" dot>
                          {presentation.label}
                        </Badge>
                      </TableCell>
                      <TableCellNumber>{formatPercent(commission.rate, 1)}</TableCellNumber>
                      <TableCellNumber>
                        {formatCount(commission.amount)} {commission.currency}
                      </TableCellNumber>
                      <TableCellNumber className="text-ink-500">
                        {formatDate(commission.createdAt)}
                      </TableCellNumber>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
