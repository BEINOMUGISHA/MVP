import { CalendarCheck, CalendarClock, Home, Percent, TrendingUp } from 'lucide-react';
import type { Metadata } from 'next';

import { formatCompactCurrency, formatDate } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import {
  AgentCommissionsPanel,
  AgentCustomersPanel,
  AgentDiaryPanel,
  AgentEnquiriesPanel,
  AgentFollowUpsPanel,
  AgentOffersPanel,
  AgentPropertiesPanel,
} from '@/components/dashboard/agent-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import { getAgentWorkspace } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, formatPercent, presentRole } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'My workspace — WEB INFO-NET',
  description: 'Your listings, customers, enquiries, diary, follow-ups, offers and commission.',
};

/**
 * The agent's own workspace.
 *
 * Every row on this screen belongs to the person reading it. An agent sees
 * their work and their performance, and never another agent's customers,
 * diary or commission.
 */
export default async function AgentWorkspacePage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate context={context} title="My workspace" subtitle={context.agency?.name}>
      <AgentWorkspaceBody context={context} />
    </AgencyGate>
  );
}

/** The workspace body. */
async function AgentWorkspaceBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const workspace = await getAgentWorkspace();

  if (!workspace) {
    return (
      <AppShell
        title="My workspace"
        subtitle={context.agency?.name}
        userName={context.userName}
        userAvatarUrl={context.userAvatarUrl}
        agencyName={context.agency?.name}
        permissions={context.permissions}
      >
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="Your workspace could not be loaded"
              description="We could not read your work. This is usually a temporary problem — try again in a moment."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const { profile, performance } = workspace;

  return (
    <AppShell
      title="My workspace"
      subtitle={`${profile.agencyName} · ${presentRole(profile.agencyRole)}`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={profile.agencyName}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        {/* The profile. */}
        <Card>
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start">
            <Avatar
              name={profile.fullName}
              src={profile.avatarUrl}
              size="xl"
              verified={profile.isVerified}
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-h4 font-bold tracking-[-0.014em] text-ink-900">
                  {profile.fullName}
                </h2>
                <Badge variant="neutral" size="sm">
                  {presentRole(profile.agencyRole)}
                </Badge>
                {profile.agencyVerified ? (
                  <Badge variant="soft" size="sm" dot>
                    Verified agency
                  </Badge>
                ) : null}
              </div>

              {profile.title ? (
                <p className="mt-1 text-[13px] font-medium text-ink-700">{profile.title}</p>
              ) : null}

              <p className="mt-1 text-[13px] text-ink-500">
                {profile.email} · {profile.phone}
              </p>

              {profile.bio ? (
                <p className="mt-3 max-w-2xl text-[13px] leading-relaxed text-ink-600">
                  {profile.bio}
                </p>
              ) : null}

              {profile.specialisations.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-2">
                  {profile.specialisations.map((specialisation) => (
                    <li key={specialisation}>
                      <Badge variant="outline" size="sm">
                        {specialisation}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : null}

              <p className="mt-3 text-[12px] text-ink-400">
                Joined {formatDate(profile.joinedAt)} · scope:{' '}
                {profile.scope === 'assigned' ? 'assigned listings only' : 'the whole agency'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Performance. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="My listings"
            value={formatCount(performance.properties)}
            icon={Home}
            tone="emerald"
            footnote={`${performance.customers} customers I look after`}
          />

          <StatCard
            label="My enquiries"
            value={formatCount(performance.enquiries)}
            icon={TrendingUp}
            tone="green"
            delta={
              performance.enquiryTrend.direction === 'flat'
                ? undefined
                : performance.enquiryTrend.percentage
            }
            deltaLabel="vs last month"
            footnote={`${performance.openEnquiries} still open`}
          />

          <StatCard
            label="Viewings this month"
            value={formatCount(performance.viewingsThisMonth)}
            icon={CalendarCheck}
            tone="gold"
            delta={
              performance.viewingTrend.direction === 'flat'
                ? undefined
                : performance.viewingTrend.percentage
            }
            deltaLabel="vs last month"
            footnote={`${performance.completedViewings} completed in total`}
          />

          <StatCard
            label="My commission"
            value={formatCompactCurrency(performance.commissionThisMonth)}
            icon={Percent}
            tone="ink"
            footnote={`${formatCompactCurrency(performance.commissionPending)} waiting to be paid`}
          />
        </div>

        {/* The conversion rate and the agency's share. */}
        <div className="grid gap-6 lg:grid-cols-3">
          <DashboardCard
            title="My conversion rate"
            eyebrow="Performance"
            description="The share of my enquiries that became a completed viewing."
          >
            <div className="flex items-end gap-3">
              <p className="font-display text-h2 font-extrabold leading-none tabular-nums text-ink-900">
                {formatPercent(performance.conversionRate.percentage)}
              </p>
              <p className="pb-1 text-[13px] text-ink-500">
                {performance.conversionRate.numerator} of {performance.conversionRate.denominator}{' '}
                enquiries
              </p>
            </div>
          </DashboardCard>

          <DashboardCard
            title="My share of the agency"
            eyebrow="Performance"
            description="The share of the agency's completed viewings that were mine."
          >
            <div className="flex items-end gap-3">
              <p className="font-display text-h2 font-extrabold leading-none tabular-nums text-ink-900">
                {formatPercent(performance.agencyShare)}
              </p>
              <p className="pb-1 text-[13px] text-ink-500">of all completed viewings</p>
            </div>
          </DashboardCard>

          <DashboardCard
            title="My offers"
            eyebrow="Performance"
            description="The deals I am negotiating."
          >
            <div className="flex items-end gap-3">
              <p className="font-display text-h2 font-extrabold leading-none tabular-nums text-ink-900">
                {formatCount(performance.offers)}
              </p>
              <p className="pb-1 text-[13px] text-ink-500">offers raised</p>
            </div>
          </DashboardCard>
        </div>

        {/* The tables. */}
        <DashboardCard
          title="My listings"
          eyebrow="Portfolio"
          description="The listings I am responsible for."
        >
          <AgentPropertiesPanel properties={workspace.properties} />
        </DashboardCard>

        <DashboardCard
          title="My customers"
          eyebrow="Pipeline"
          description="The customers I am looking after."
        >
          <AgentCustomersPanel customers={workspace.customers} />
        </DashboardCard>

        <DashboardCard
          title="My enquiries"
          eyebrow="Pipeline"
          description="What has come in and what still needs an answer."
        >
          <AgentEnquiriesPanel enquiries={workspace.enquiries} />
        </DashboardCard>

        <DashboardCard title="My diary" eyebrow="Schedule" description="The viewings I am hosting.">
          <AgentDiaryPanel viewings={workspace.viewings} />
        </DashboardCard>

        <DashboardCard
          title="My follow-ups"
          eyebrow="Schedule"
          description="What I still owe somebody after a viewing."
        >
          {workspace.followUps.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="Nothing to follow up"
              description="Follow-up tasks you add after a viewing will appear here."
            />
          ) : (
            <AgentFollowUpsPanel followUps={workspace.followUps} />
          )}
        </DashboardCard>

        <DashboardCard
          title="My offers"
          eyebrow="Deals"
          description="The offers I am dealing with."
        >
          <AgentOffersPanel offers={workspace.offers} />
        </DashboardCard>

        <DashboardCard
          title="My commission"
          eyebrow="Money"
          description="Every commission I have earned."
        >
          <AgentCommissionsPanel commissions={workspace.commissions} />
        </DashboardCard>
      </div>
    </AppShell>
  );
}
