import { Building2, CalendarCheck, Handshake, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { formatDate } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { AgencyWidgetGrid } from '@/components/dashboard/agency-widgets';
import { DashboardCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { LapsedBanner } from '@/components/subscription/lapsed-banner';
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
import { getAgentPerformanceRows, getAgencyOverview } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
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

  return (
    <AgencyGate
      context={context}
      title="Dashboard"
      subtitle={context.agency?.name}
      requirePermission="report:read"
    >
      <AgencyDashboard context={context} />
    </AgencyGate>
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

  const performance = await getAgentPerformanceRows(agencyId);

  return (
    <AppShell
      title="Dashboard"
      subtitle={`${agency.name} · ${overview.period.monthKey}`}
      userName={context.userName}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        {/* A lapsed subscription takes agency work away, so it is said first —
            before anything else on the screen. */}
        {access && !access.canWrite ? (
          <LapsedBanner
            access={access}
            canManage={context.permissions.includes('subscription:manage')}
          />
        ) : null}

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

        <AgencyWidgetGrid overview={overview} />

        {/* Two tables: the team and the diary. */}
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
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
                  detail: `${overview.properties.total} listings under management`,
                },
                {
                  href: '/dashboard/viewings',
                  icon: CalendarCheck,
                  title: 'Viewings',
                  detail: `${overview.viewings.today} booked for today`,
                },
                {
                  href: '/dashboard/leads',
                  icon: Handshake,
                  title: 'Leads',
                  detail: `${overview.leads.openEnquiries} enquiries still open`,
                },
                {
                  href: '/dashboard/agents',
                  icon: Users,
                  title: 'Agents',
                  detail: `${overview.agents.total} people in the agency`,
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
      </div>
    </AppShell>
  );
}
