import {
  Banknote,
  Building2,
  CalendarCheck,
  Handshake,
  Home,
  Percent,
  TrendingUp,
  UserRoundCheck,
  Users,
  Wallet,
} from 'lucide-react';
import * as React from 'react';

import { formatCompactCurrency } from '@webinfo-net/shared';

import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import type { AgencyOverview } from '@/lib/data/types';
import { buildFunnel, formatCount, formatPercent, presentMonthKey } from '@/lib/dashboard';

/**
 * The agency dashboard widgets.
 *
 * Eleven numbers and one funnel, laid out so that the eye reads them in the
 * order a manager actually asks the questions:
 *
 *   the portfolio → the people → the pipeline → the diary → the money
 *
 * The first row is the state of the business, the second row is the work in
 * hand, and the third row is the money. That ordering matters more than the
 * individual numbers: a manager does not read "revenue" before "properties",
 * because revenue is a consequence of the other two.
 */

/** The widget grid. */
export interface AgencyWidgetGridProps {
  /** The figures to show. */
  overview: AgencyOverview;
  className?: string;
}

export function AgencyWidgetGrid({ overview, className }: AgencyWidgetGridProps) {
  const { properties, agents, leads, viewings, passSales, revenue, commissions } = overview;

  const monthLabel = presentMonthKey(overview.period.monthKey);

  return (
    <div className={className}>
      {/* The state of the business. */}
      <section aria-labelledby="widgets-portfolio" className="flex flex-col gap-4">
        <h2 id="widgets-portfolio" className="sr-only">
          Portfolio
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total properties"
            value={properties.total}
            format={formatCount}
            icon={Home}
            tone="emerald"
            footnote={`${properties.published} published · ${properties.draft} in draft`}
          />

          <StatCard
            label="Available properties"
            value={properties.available}
            format={formatCount}
            icon={Building2}
            tone="green"
            footnote={`${formatPercent(properties.availabilityRate)} of the portfolio`}
          />

          <StatCard
            label="Occupied properties"
            value={properties.occupied}
            format={formatCount}
            icon={UserRoundCheck}
            tone="gold"
            footnote={`${formatPercent(properties.occupancyRate)} occupancy`}
          />

          <StatCard
            label="Total agents"
            value={agents.total}
            format={formatCount}
            icon={Users}
            tone="ink"
            footnote={
              agents.newThisMonth > 0
                ? `${agents.newThisMonth} joined this month`
                : `${agents.inactive} no longer active`
            }
          />
        </div>
      </section>

      {/* The work in hand. */}
      <section aria-labelledby="widgets-pipeline" className="mt-4 flex flex-col gap-4">
        <h2 id="widgets-pipeline" className="sr-only">
          Pipeline and diary
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="New leads"
            value={leads.newLast30Days}
            format={formatCount}
            icon={TrendingUp}
            tone="green"
            footnote={`${leads.newThisWeek} in the last 7 days · ${leads.openEnquiries} open enquiries`}
          />

          <StatCard
            label="Today's viewings"
            value={viewings.today}
            format={formatCount}
            icon={CalendarCheck}
            tone="emerald"
            footnote={`${viewings.thisWeek} this week · ${viewings.completedThisMonth} completed this month`}
          />

          <StatCard
            label="Viewing-pass sales"
            value={passSales.thisMonth}
            format={formatCount}
            icon={Handshake}
            tone="gold"
            footnote={`${formatCompactCurrency(passSales.revenueThisMonth)} this month`}
          />

          <StatCard
            label="Customers on file"
            value={leads.total}
            format={formatCount}
            icon={Users}
            tone="ink"
            footnote={`${leads.newThisMonth} added this month`}
          />
        </div>
      </section>

      {/* The money. */}
      <section aria-labelledby="widgets-money" className="mt-4 flex flex-col gap-4">
        <h2 id="widgets-money" className="sr-only">
          Money
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard
            label="Monthly revenue"
            value={formatCompactCurrency(revenue.total)}
            icon={Wallet}
            tone="emerald"
            delta={revenue.trend.direction === 'flat' ? undefined : revenue.trend.percentage}
            deltaLabel="vs last month"
            footnote={`${monthLabel} · ${formatCompactCurrency(revenue.previousTotal)} last month`}
          />

          <StatCard
            label="Outstanding payments"
            value={formatCompactCurrency(revenue.outstanding)}
            icon={Banknote}
            tone={revenue.overdueInvoices > 0 ? 'gold' : 'ink'}
            footnote={
              revenue.overdueInvoices > 0
                ? `${revenue.overdueInvoices} overdue · ${formatPercent(revenue.arrearsRate)} of everything billed`
                : `${formatPercent(revenue.arrearsRate)} of everything billed`
            }
          />

          <StatCard
            label="Pending commissions"
            value={formatCompactCurrency(commissions.pendingAmount)}
            icon={Percent}
            tone="gold"
            footnote={`${commissions.pendingCount} awaiting payment · ${formatCompactCurrency(commissions.paidAmount)} paid out`}
          />
        </div>
      </section>

      {/* The funnel. */}
      <div className="mt-4">
        <DashboardCard
          title="Conversion rates"
          eyebrow="Funnel"
          description={`How enquiries became deals over the last ${overview.period.conversionDays} days.`}
        >
          <ConversionFunnel overview={overview} />
        </DashboardCard>
      </div>
    </div>
  );
}

/**
 * The conversion funnel.
 *
 * Each step shows the share that made it through and how many that was, so a
 * manager can see both the rate and the size of the step behind it.
 */
function ConversionFunnel({ overview }: { overview: AgencyOverview }) {
  const steps = buildFunnel(overview);

  return (
    <ul className="flex flex-col gap-4">
      {steps.map((step) => (
        <li key={step.label} className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-ink-900">{step.label}</p>
              <p className="text-[12px] text-ink-500">{step.description}</p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="text-[12px] tabular-nums text-ink-500">
                {step.numerator} of {step.denominator}
              </span>
              <Badge variant={step.percentage >= 50 ? 'soft' : 'neutral'} size="sm">
                {formatPercent(step.percentage)}
              </Badge>
            </div>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-[width] duration-500 ease-standard"
              style={{ width: `${Math.min(100, Math.max(0, step.percentage))}%` }}
              role="presentation"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
