import { CalendarCheck, Handshake, Home, Wallet } from 'lucide-react';
import * as React from 'react';

import { formatCompactCurrency } from '@webinfo-net/shared';

import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import type { AgencyOverview } from '@/lib/data/types';
import { buildFunnel, formatCount, formatPercent, presentMonthKey } from '@/lib/dashboard';

/**
 * The agency dashboard widgets.
 *
 * Four primary signals lead the page. Portfolio, pipeline and finance details
 * sit below as compact summaries so every number remains available without
 * making the dashboard feel like a wall of equal-weight cards.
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
      <section
        aria-label="Agency performance"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total properties"
          value={properties.total}
          format={formatCount}
          icon={Home}
          tone="emerald"
          footnote={`${properties.published} published · ${properties.draft} in draft`}
        />
        <StatCard
          label="Open enquiries"
          value={leads.openEnquiries}
          format={formatCount}
          icon={Handshake}
          tone="green"
          footnote={`${leads.newThisWeek} new in the last 7 days`}
        />
        <StatCard
          label="Today's viewings"
          value={viewings.today}
          format={formatCount}
          icon={CalendarCheck}
          tone="gold"
          footnote={`${viewings.thisWeek} this week · ${viewings.completedThisMonth} completed this month`}
        />
        <StatCard
          label="Monthly revenue"
          value={formatCompactCurrency(revenue.total)}
          icon={Wallet}
          tone="emerald"
          delta={revenue.trend.direction === 'flat' ? undefined : revenue.trend.percentage}
          deltaLabel="vs last month"
          footnote={`${monthLabel} · ${formatCompactCurrency(revenue.previousTotal)} last month`}
        />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <DashboardCard
          title="Portfolio and pipeline"
          eyebrow="At a glance"
          description="Availability, occupancy and customer demand."
        >
          <div className="grid grid-cols-2 gap-2.5">
            <CompactMetric
              label="Available properties"
              value={formatCount(properties.available)}
              detail={`${formatPercent(properties.availabilityRate)} of portfolio`}
            />
            <CompactMetric
              label="Occupied properties"
              value={formatCount(properties.occupied)}
              detail={`${formatPercent(properties.occupancyRate)} occupancy`}
            />
            <CompactMetric
              label="Team members"
              value={formatCount(agents.total)}
              detail={
                agents.newThisMonth > 0
                  ? `${agents.newThisMonth} joined this month`
                  : `${agents.inactive} inactive`
              }
            />
            <CompactMetric
              label="Leads on file"
              value={formatCount(leads.total)}
              detail={`${leads.newLast30Days} new in the last 30 days`}
            />
          </div>
        </DashboardCard>

        <DashboardCard
          title="Finance and viewing passes"
          eyebrow={monthLabel}
          description="Receivables, commissions and paid viewing access."
        >
          <div className="grid grid-cols-2 gap-2.5">
            <CompactMetric
              label="Outstanding payments"
              value={formatCompactCurrency(revenue.outstanding)}
              detail={
                revenue.overdueInvoices > 0
                  ? `${revenue.overdueInvoices} overdue · ${formatPercent(revenue.arrearsRate)} arrears`
                  : `${formatPercent(revenue.arrearsRate)} arrears`
              }
            />
            <CompactMetric
              label="Pending commissions"
              value={formatCompactCurrency(commissions.pendingAmount)}
              detail={`${commissions.pendingCount} awaiting payment`}
            />
            <CompactMetric
              label="Viewing-pass sales"
              value={formatCount(passSales.thisMonth)}
              detail={`${formatCompactCurrency(passSales.revenueThisMonth)} collected this month`}
            />
            <CompactMetric
              label="Commission paid"
              value={formatCompactCurrency(commissions.paidAmount)}
              detail="Paid out to the team"
            />
          </div>
        </DashboardCard>
      </div>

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

function CompactMetric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-ink-50/80 p-3">
      <p className="truncate text-[11px] font-medium text-ink-500">{label}</p>
      <p className="mt-1 truncate font-display text-lg font-bold tabular-nums text-ink-900">
        {value}
      </p>
      <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-ink-500">{detail}</p>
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

/** Six-month pipeline and cash collection trends from the agency's own records. */
export function MonthlyTrendChart({ overview }: { overview: AgencyOverview }) {
  const months = overview.monthlyTrends;
  const maxActivity = Math.max(1, ...months.flatMap((month) => [month.enquiries, month.viewings]));
  const maxRevenue = Math.max(1, ...months.map((month) => month.revenue));

  return (
    <DashboardCard
      title="Six-month performance"
      eyebrow="Trends"
      description="Track enquiry demand, scheduled viewings and collected revenue month by month."
      action={
        <Badge variant="outline" size="sm">
          Last 6 months
        </Badge>
      }
    >
      <div className="grid gap-7 xl:grid-cols-[1.15fr_1fr]">
        <section aria-labelledby="pipeline-trend-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 id="pipeline-trend-heading" className="text-[13px] font-semibold text-ink-900">
              Pipeline activity
            </h3>
            <div className="flex gap-3 text-[11px] text-ink-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-emerald-700" aria-hidden /> Enquiries
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-gold-500" aria-hidden /> Viewings
              </span>
            </div>
          </div>
          <div
            role="img"
            aria-label={`Monthly enquiries and scheduled viewings: ${months
              .map(
                (month) =>
                  `${presentMonthKey(month.monthKey)}: ${month.enquiries} enquiries, ${month.viewings} viewings`,
              )
              .join('; ')}`}
            className="grid grid-cols-6 gap-2"
          >
            {months.map((month) => (
              <div key={month.monthKey} className="min-w-0 text-center">
                <div className="flex h-32 items-end justify-center gap-1 rounded-lg bg-ink-50/80 px-1.5 py-2">
                  <span
                    title={`${month.enquiries} enquiries`}
                    className="w-2.5 rounded-t-sm bg-emerald-700 transition-[height] duration-500"
                    style={{
                      height: `${month.enquiries ? Math.max(4, (month.enquiries / maxActivity) * 100) : 0}%`,
                    }}
                  />
                  <span
                    title={`${month.viewings} viewings`}
                    className="w-2.5 rounded-t-sm bg-gold-500 transition-[height] duration-500"
                    style={{
                      height: `${month.viewings ? Math.max(4, (month.viewings / maxActivity) * 100) : 0}%`,
                    }}
                  />
                </div>
                <p className="mt-2 truncate text-[10px] font-semibold text-ink-500">
                  {presentMonthKey(month.monthKey).split(' ')[0]}
                </p>
                <p className="text-[10px] tabular-nums text-ink-400">
                  {month.enquiries} / {month.viewings}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="revenue-trend-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 id="revenue-trend-heading" className="text-[13px] font-semibold text-ink-900">
              Collected revenue
            </h3>
            <span className="text-[11px] text-ink-400">UGX</span>
          </div>
          <div
            role="img"
            aria-label={`Monthly collected revenue: ${months
              .map(
                (month) =>
                  `${presentMonthKey(month.monthKey)}: ${formatCompactCurrency(month.revenue)}`,
              )
              .join('; ')}`}
            className="grid grid-cols-6 gap-2"
          >
            {months.map((month) => (
              <div key={month.monthKey} className="min-w-0 text-center">
                <div className="flex h-32 items-end rounded-lg bg-ink-50/80 px-1.5 py-2">
                  <span
                    title={formatCompactCurrency(month.revenue)}
                    className="w-full rounded-t-sm bg-gradient-to-t from-emerald-800 to-emerald-500 transition-[height] duration-500"
                    style={{
                      height: `${month.revenue ? Math.max(4, (month.revenue / maxRevenue) * 100) : 0}%`,
                    }}
                  />
                </div>
                <p className="mt-2 truncate text-[10px] font-semibold text-ink-500">
                  {presentMonthKey(month.monthKey).split(' ')[0]}
                </p>
                <p className="truncate text-[10px] tabular-nums text-ink-400">
                  {formatCompactCurrency(month.revenue)}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </DashboardCard>
  );
}
