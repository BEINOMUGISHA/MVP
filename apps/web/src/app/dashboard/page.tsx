import { Building2, CalendarCheck, Handshake, Users } from 'lucide-react';
import Image from 'next/image';
import type { Metadata } from 'next';
import Link from 'next/link';

import { formatCurrency, formatDate, ROLE_GUIDANCE } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AgencyWidgetGrid, MonthlyTrendChart } from '@/components/dashboard/agency-widgets';
import { DashboardCard } from '@/components/dashboard/stat-card';
import { RoleWelcome } from '@/components/onboarding/role-welcome';
import { AppShell } from '@/components/layout/app-shell';
import { LapsedBanner } from '@/components/subscription/lapsed-banner';
import { TrialStatusBanner } from '@/components/subscription/access-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState } from '@/components/ui/states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  getAgentPerformanceRows,
  getAgentWorkspace,
  getAgencyOverview,
} from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import type { UserRole } from '@webinfo-net/shared';
import { getSubscriptionAccess } from '@/lib/data/subscription-repository';
import {
  formatCount,
  formatPercent,
  presentRole,
  presentStatus,
  statusBadgeVariant,
} from '@/lib/dashboard';
import { currentTime } from '@/lib/server/clock';

export const metadata: Metadata = {
  title: 'Dashboard — WEB INFO-NET',
  description:
    'Your agency at a glance: properties, people, pipeline, viewings, revenue and conversion.',
};

/**
 * The agency dashboard.
 *
 * Everything on this screen comes from one query, so the numbers cannot
 * disagree with each other and the page loads in a single round trip.
 */
export default async function DashboardPage() {
  const context = await getDashboardContext();
  const roleGuidance = ROLE_GUIDANCE[context.role as UserRole] ?? ROLE_GUIDANCE.customer;
  const dashboardTitle = `${roleGuidance.title} workspace`;

  return (
    <AgencyGate
      context={context}
      title={dashboardTitle}
      subtitle={context.agency?.name}
      requirePermission={context.agency?.role === 'agent' ? undefined : 'report:read'}
    >
      {context.agency?.role === 'agent' ? (
        <AgentDashboard context={context} />
      ) : (
        <AgencyDashboard context={context} />
      )}
    </AgencyGate>
  );
}

/** Agent-specific home backed by the existing user-scoped workspace query. */
async function AgentDashboard({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const workspace = await getAgentWorkspace();

  if (!workspace) {
    return (
      <AppShell
        title="Agent workspace"
        subtitle={context.agency?.name}
        userName={context.userName}
        userAvatarUrl={context.userAvatarUrl}
        agencyName={context.agency?.name}
        permissions={context.permissions}
      >
        <Card>
          <CardContent className="py-5">
            <ErrorState
              layout="page"
              title="Your workspace could not be loaded"
              description="We could not load your assigned listings and follow-ups. Try again in a moment."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const performance = workspace.performance;
  const firstUse =
    workspace.properties.length === 0 &&
    workspace.followUps.length === 0 &&
    performance.properties === 0 &&
    performance.openEnquiries === 0 &&
    performance.viewingsThisMonth === 0;
  const cards = [
    { label: 'Assigned properties', value: performance.properties, href: '/dashboard/workspace' },
    { label: 'Open enquiries', value: performance.openEnquiries, href: '/dashboard/enquiries' },
    {
      label: 'Viewings this month',
      value: performance.viewingsThisMonth,
      href: '/dashboard/viewings',
    },
    {
      label: 'Pending commission',
      value: formatCurrency(performance.commissionPending),
      href: '/dashboard/workspace',
    },
  ];

  return (
    <AppShell
      title="Agent workspace"
      subtitle={workspace.profile.agencyName}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={workspace.profile.agencyName}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        {context.subscriptionAccess?.status === 'trialing' ? (
          <TrialStatusBanner access={context.subscriptionAccess} />
        ) : null}
        <section className="relative isolate overflow-hidden rounded-[26px] bg-[#102b25] text-white shadow-[0_20px_60px_-30px_rgba(16,43,37,0.5)]">
          <Image
            src="/images/hero/kampala-portfolio.jpg"
            alt=""
            fill
            priority
            sizes="(max-width: 1280px) 100vw, 1200px"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#102b25]/95 via-[#102b25]/88 to-[#102b25]/45" />
          <div className="relative flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:py-8">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-100/75">
                {workspace.profile.agencyName} · Agent workspace
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] sm:text-3xl">
                Every customer conversation has a next step.
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/80">
                See your assigned properties and keep enquiries, appointments and follow-ups close
                at hand.
              </p>
            </div>
            <Button size="sm" variant="gold" asChild>
              <Link href="/dashboard/workspace">Open my listings</Link>
            </Button>
          </div>
        </section>
        {firstUse ? (
          <RoleWelcome
            role="agent"
            name={context.userName}
            description="Your agency workspace is ready. Assigned properties, customer enquiries and appointments will show here as your manager adds them."
            action={{ label: 'Open assigned properties', href: '/dashboard/workspace' }}
          />
        ) : null}
        {!firstUse ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {cards.map((card) => (
              <Link
                key={card.label}
                href={card.href}
                className="min-h-24 rounded-xl border border-ink-200 bg-white p-4 transition hover:border-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                <p className="text-sm text-ink-500">{card.label}</p>
                <p className="mt-2 font-display text-2xl font-bold text-ink-900">{card.value}</p>
              </Link>
            ))}
          </div>
        ) : null}
        <div className="grid gap-6 xl:grid-cols-2">
          <DashboardCard
            title="Follow-ups"
            eyebrow="Your next actions"
            description="Keep customer conversations moving."
          >
            {workspace.followUps.length ? (
              <ul className="divide-y divide-ink-100">
                {workspace.followUps.slice(0, 6).map((task) => (
                  <li key={task.id} className="py-3">
                    <p className="font-semibold text-ink-900">
                      {task.guestName} · {task.propertyTitle}
                    </p>
                    <p className="mt-1 text-sm text-ink-500">{task.note}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={CalendarCheck}
                title="No follow-ups due"
                description="New viewing follow-ups will appear here."
              />
            )}
          </DashboardCard>
          <DashboardCard
            title="Assigned listings"
            eyebrow="Your portfolio"
            description="Properties assigned to you or listed by you."
          >
            {workspace.properties.length ? (
              <ul className="divide-y divide-ink-100">
                {workspace.properties.slice(0, 6).map((property) => (
                  <li key={property.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink-900">{property.title}</p>
                      <p className="text-sm text-ink-500">
                        {property.area}, {property.district}
                      </p>
                    </div>
                    <Badge>{presentStatus(property.status).label}</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Building2}
                title="No assigned listings"
                description="Ask your agency manager to assign a property, or create one if your role allows it."
              />
            )}
          </DashboardCard>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild size="sm">
            <Link href="/dashboard/enquiries">Open enquiries</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/dashboard/viewings">View appointments</Link>
          </Button>
          {context.permissions.includes('property:create') ? (
            <Button asChild size="sm" variant="outline">
              <Link href="/dashboard/properties/new">Add a listing</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </AppShell>
  );
}

/** The dashboard body, once the gate has let somebody through. */
async function AgencyDashboard({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  // The access answer comes alongside the overview so that the dashboard can
  // say up front when the agency is read-only, rather than letting a member
  // discover it by having a save button do nothing.
  const [overview, access] = await Promise.all([
    getAgencyOverview(agencyId),
    getSubscriptionAccess(agencyId),
  ]);

  if (!overview) {
    return (
      <AppShell
        title="Dashboard"
        subtitle={agency.name}
        userName={context.userName}
        userAvatarUrl={context.userAvatarUrl}
        agencyName={agency.name}
        permissions={context.permissions}
      >
        <Card>
          <CardContent className="py-4">
            <ErrorState
              layout="page"
              title="The dashboard could not be loaded"
              description="We could not read your agency's records. This is usually a temporary problem — try again in a moment."
            />
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const firstUse =
    overview.properties.total === 0 &&
    overview.agents.total <= 1 &&
    overview.leads.openEnquiries === 0 &&
    overview.viewings.today === 0 &&
    overview.viewings.thisWeek === 0;
  const canCompareAgents = access?.capabilities.includes('advanced-analytics') ?? false;
  const performance =
    canCompareAgents && !firstUse ? await getAgentPerformanceRows(agencyId).catch(() => []) : [];

  return (
    <AppShell
      title={`${(ROLE_GUIDANCE[context.role as UserRole] ?? ROLE_GUIDANCE.customer).title} workspace`}
      subtitle={`${agency.name} · ${overview.period.monthKey}`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        {access?.status === 'trialing' ? <TrialStatusBanner access={access} /> : null}
        {/* A lapsed subscription takes agency work away, so it is said first —
            before anything else on the screen. */}
        {access && !access.canWrite ? (
          <LapsedBanner
            access={access}
            canManage={context.permissions.includes('subscription:manage')}
          />
        ) : null}

        <section className="relative isolate overflow-hidden rounded-[26px] bg-[#102b25] text-white shadow-[0_20px_60px_-30px_rgba(16,43,37,0.5)]">
          <Image
            src="/images/hero/kampala-portfolio.jpg"
            alt=""
            fill
            priority
            sizes="(max-width: 1280px) 100vw, 1200px"
            className="-z-10 object-cover object-center"
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#102b25]/95 via-[#102b25]/88 to-[#102b25]/45" />
          <div className="relative flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:py-8">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-100/75">
                {agency.name} · Agency workspace
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.025em] sm:text-3xl">
                Your property business, at a glance.
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-emerald-50/80">
                Keep listings, customer conversations, appointments and team activity moving from
                one place.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2.5">
              <Button size="sm" variant="gold" asChild>
                <Link href="/dashboard/properties">Manage properties</Link>
              </Button>
              {context.permissions.includes('property:create') ? (
                <Button
                  size="sm"
                  variant="outline"
                  asChild
                  className="border-white/25 bg-white/10 text-white hover:border-white/40 hover:bg-white/15 hover:text-white"
                >
                  <Link href="/dashboard/properties/new">Add a listing</Link>
                </Button>
              ) : null}
            </div>
          </div>
        </section>

        {/* A banner when the agency is not verified — it changes what the
            public can see, so it is worth saying out loud. */}
        {!overview.agency.isVerified ? (
          <div className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display text-h6 font-bold text-ink-900">
                Your agency is not verified yet
              </p>
              <p className="mt-1 text-[13px] text-ink-600">
                Unverified agencies do not get the verified badge on their listings, and customers
                see it on every page they appear on.
              </p>
            </div>
            <Button size="sm" variant="outline" asChild>
              <Link href="/dashboard/settings">Start verification</Link>
            </Button>
          </div>
        ) : null}

        {firstUse ? (
          <RoleWelcome
            role={context.role as UserRole}
            name={context.userName}
            description={`${(ROLE_GUIDANCE[context.role as UserRole] ?? ROLE_GUIDANCE.customer).summary} Your agency activity will appear here as your team adds records.`}
            action={{ label: 'Open properties', href: '/dashboard/properties' }}
          />
        ) : null}

        {!firstUse ? (
          <div className="flex flex-col gap-4">
            <AgencyWidgetGrid overview={overview} />
            <MonthlyTrendChart overview={overview} />
          </div>
        ) : null}

        {/* Two tables: the team and the diary. */}
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          {!firstUse && canCompareAgents ? (
            <DashboardCard
              title="Your team"
              eyebrow="People"
              description="How each member of the agency is performing this month."
              action={
                <Button size="sm" variant="ghost" asChild>
                  <Link href="/dashboard/agents">View all</Link>
                </Button>
              }
              flush
            >
              {performance.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="No team members yet"
                  description="Invite your first agent to see their performance here."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Name</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="text-right">Listings</TableHead>
                      <TableHead className="text-right">Viewings</TableHead>
                      <TableHead className="text-right">Conversion</TableHead>
                      <TableHead className="text-right">Commission</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {performance.slice(0, 8).map((row) => (
                      <TableRow key={row.userId}>
                        <TableCell>
                          <Link
                            href={`/dashboard/agents/${row.userId}`}
                            className="flex items-center gap-3 hover:underline"
                          >
                            <Avatar name={row.fullName} size="xs" />
                            <span className="min-w-0">
                              <span className="block truncate font-semibold text-ink-900">
                                {row.fullName}
                              </span>
                              <span className="block truncate text-[12px] text-ink-500">
                                {row.email}
                              </span>
                            </span>
                          </Link>
                        </TableCell>
                        <TableCell>
                          <Badge variant="neutral" size="sm">
                            {presentRole(row.agencyRole)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{row.properties}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.completedViewings}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatPercent(row.conversionRate.percentage)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-semibold text-ink-900">
                          {formatCount(row.commissionEarned)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </DashboardCard>
          ) : null}

          {!firstUse && !canCompareAgents ? (
            <DashboardCard
              title="Advanced team analytics"
              eyebrow="Plan feature"
              description="Agent-by-agent comparisons are available on plans with advanced analytics. Your portfolio, enquiry and revenue trends remain available above."
              action={
                context.permissions.includes('subscription:manage') ? (
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/dashboard/subscription">Review plan</Link>
                  </Button>
                ) : undefined
              }
            >
              <div className="rounded-xl border border-dashed border-ink-200 bg-ink-50/60 p-4">
                <p className="text-[13px] font-semibold text-ink-800">
                  Compare listings, viewings and conversion by team member.
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-500">
                  Ask an agency owner to enable the advanced analytics feature for your plan.
                </p>
              </div>
            </DashboardCard>
          ) : null}

          <DashboardCard
            title="Quick links"
            eyebrow="Shortcuts"
            description="The things an agency does every day."
          >
            <ul className="flex flex-col gap-2">
              {[
                {
                  href: '/dashboard/properties',
                  icon: Building2,
                  title: 'Property inventory',
                  detail: firstUse
                    ? 'Add and manage your listings'
                    : `${overview.properties.total} listings under management`,
                },
                {
                  href: '/dashboard/viewings',
                  icon: CalendarCheck,
                  title: 'Viewings',
                  detail: firstUse
                    ? 'Open your appointments diary'
                    : `${overview.viewings.today} booked for today`,
                },
                {
                  href: '/dashboard/leads',
                  icon: Handshake,
                  title: 'Leads',
                  detail: firstUse
                    ? 'Respond to customer enquiries'
                    : `${overview.leads.openEnquiries} enquiries still open`,
                },
                {
                  href: '/dashboard/agents',
                  icon: Users,
                  title: 'Agents',
                  detail: firstUse
                    ? 'Invite and manage your team'
                    : `${overview.agents.total} people in the agency`,
                },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="flex items-center gap-3 rounded-xl border border-ink-200 p-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                      <link.icon className="size-[18px]" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold text-ink-900">
                        {link.title}
                      </span>
                      <span className="block truncate text-[12px] text-ink-500">{link.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </DashboardCard>
        </div>

        {/* The viewings and the status of the portfolio, as a short summary. */}
        {!firstUse ? (
          <div className="grid gap-6 sm:grid-cols-2">
            <DashboardCard
              title="Today's viewings"
              eyebrow="Diary"
              description={`${overview.viewings.today} booked for today, ${overview.viewings.thisWeek} this week.`}
              action={
                <Button size="sm" variant="ghost" asChild>
                  <Link href="/dashboard/viewings">Open diary</Link>
                </Button>
              }
            >
              {Object.keys(overview.viewings.todayByStatus).length === 0 ? (
                <p className="text-[13px] text-ink-500">
                  Nothing is booked for today. The diary is clear.
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-ink-100">
                  {Object.entries(overview.viewings.todayByStatus).map(([status, count]) => {
                    const presentation = presentStatus(status);

                    return (
                      <li key={status} className="flex items-center justify-between py-2.5">
                        <Badge variant={statusBadgeVariant(presentation.tone)} size="sm" dot>
                          {presentation.label}
                        </Badge>
                        <span className="text-[13px] font-semibold tabular-nums text-ink-900">
                          {count}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </DashboardCard>

            <DashboardCard
              title="Portfolio"
              eyebrow="Properties"
              description="What the agency is holding and what it is working on."
            >
              <ul className="flex flex-col divide-y divide-ink-100">
                {[
                  { label: 'Available', value: overview.properties.available },
                  { label: 'Occupied', value: overview.properties.occupied },
                  { label: 'Published', value: overview.properties.published },
                  { label: 'In draft', value: overview.properties.draft },
                  { label: 'For sale', value: overview.properties.forSale },
                  { label: 'For rent', value: overview.properties.forRent },
                ].map((row) => (
                  <li key={row.label} className="flex items-center justify-between py-2.5">
                    <span className="text-[13px] text-ink-600">{row.label}</span>
                    <span className="text-[13px] font-semibold tabular-nums text-ink-900">
                      {row.value}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-ink-100 pt-3 text-[12px] text-ink-400">
                Read on {formatDate(currentTime())} · conversion measured over the last{' '}
                {overview.period.conversionDays} days
              </p>
            </DashboardCard>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
