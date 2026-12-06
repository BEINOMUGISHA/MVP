import { formatCompactCurrency, formatCurrency } from '@webinfo-net/shared';
import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import {
  AdminNotice,
  AdminUnreachable,
  MetricGrid,
  MetricTile,
  SectionHeading,
  SeriesChart,
  StatusPill,
} from '@/components/admin/admin-ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  getPlatformMetrics,
  getPlatformSeries,
  getPlatformTrends,
} from '@/lib/data/platform-admin-repository';

export const metadata: Metadata = {
  title: 'Analytics — Platform administration',
  description: 'How the platform is doing, against the period before.',
};

/** The rows of the comparison table. */
const TREND_ROWS: { key: string; label: string; money?: boolean }[] = [
  { key: 'agencies', label: 'Agencies joined' },
  { key: 'users', label: 'People signed up' },
  { key: 'properties', label: 'Listings added' },
  { key: 'publishedListings', label: 'Listings published' },
  { key: 'viewings', label: 'Viewings completed' },
  { key: 'deals', label: 'Deals completed' },
  { key: 'revenue', label: 'Money taken', money: true },
];

/**
 * The platform's numbers.
 *
 * The counts are "as the platform stands right now" and the money is
 * "everything that has ever happened", because revenue is cumulative. The
 * comparison is against the period before, so that a number becomes an
 * answer.
 */
export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; message?: string }>;
}) {
  const context = await getPlatformContext();
  const { notice, message } = await searchParams;

  const [metrics, series, trends] = await Promise.all([
    getPlatformMetrics(),
    getPlatformSeries(30),
    getPlatformTrends(30),
  ]);

  return (
    <AdminFrame
      context={context}
      title="Analytics"
      subtitle="How the platform is doing, and whether it is doing more of it than last month."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        {!metrics ? (
          <AdminUnreachable what="The platform analytics" />
        ) : (
          <>
            <section>
              <SectionHeading
                title="Marketplace"
                description="How many agencies, people and listings are on the platform."
              />
              <MetricGrid>
                <MetricTile
                  label="Total agencies"
                  value={metrics.totalAgencies.toLocaleString('en-UG')}
                  hint={`${metrics.activeAgencies.toLocaleString('en-UG')} active`}
                />
                <MetricTile
                  label="Active agencies"
                  value={metrics.activeAgencies.toLocaleString('en-UG')}
                  hint="Verified, active and subscribed"
                  tone="positive"
                />
                <MetricTile
                  label="Total users"
                  value={metrics.totalUsers.toLocaleString('en-UG')}
                  hint={`${metrics.activeUsers.toLocaleString('en-UG')} not suspended`}
                />
                <MetricTile
                  label="Total properties"
                  value={metrics.totalProperties.toLocaleString('en-UG')}
                  hint={`${metrics.publishedListings.toLocaleString('en-UG')} published`}
                />
                <MetricTile
                  label="Published listings"
                  value={metrics.publishedListings.toLocaleString('en-UG')}
                  hint={`${metrics.pendingReviewListings.toLocaleString('en-UG')} waiting for review`}
                  tone="positive"
                />
                <MetricTile
                  label="Viewing-pass sales"
                  value={metrics.viewingPassSales.toLocaleString('en-UG')}
                  hint={`${metrics.completedViewings.toLocaleString('en-UG')} viewings completed`}
                />
              </MetricGrid>
            </section>

            <section>
              <SectionHeading
                title="Transactions"
                description="The deals and the viewings that actually finished."
              />
              <MetricGrid>
                <MetricTile
                  label="Completed viewings"
                  value={metrics.completedViewings.toLocaleString('en-UG')}
                  hint={`${metrics.bookedViewings.toLocaleString('en-UG')} booked`}
                />
                <MetricTile
                  label="Rental transactions"
                  value={metrics.rentalTransactions.toLocaleString('en-UG')}
                  hint={formatCompactCurrency(metrics.rentalTransactionValue)}
                />
                <MetricTile
                  label="Sales transactions"
                  value={metrics.salesTransactions.toLocaleString('en-UG')}
                  hint={formatCompactCurrency(metrics.salesTransactionValue)}
                />
                <MetricTile
                  label="Commission settled"
                  value={formatCurrency(metrics.commissionSettlements)}
                  hint={`${formatCurrency(metrics.commissionOutstanding)} still owed`}
                />
                <MetricTile
                  label="Refunds issued"
                  value={formatCurrency(metrics.refundsIssued)}
                  hint={`${formatCurrency(metrics.refundsPending)} waiting`}
                />
              </MetricGrid>
            </section>

            <section>
              <SectionHeading
                title="Revenue"
                description="Counted from the payment ledger. Rent and management fees are pass-through money the platform moves but does not keep, so they are not in these figures."
              />
              <MetricGrid>
                <MetricTile
                  label="Platform revenue"
                  value={formatCurrency(metrics.platformRevenue)}
                  hint="Subscriptions, viewing passes and commission"
                  tone="positive"
                />
                <MetricTile
                  label="Subscription revenue"
                  value={formatCurrency(metrics.subscriptionRevenue)}
                  hint="Agencies paying to use the platform"
                />
                <MetricTile
                  label="Viewing-pass revenue"
                  value={formatCurrency(metrics.viewingPassRevenue)}
                  hint={`${metrics.viewingPassSales.toLocaleString('en-UG')} passes sold`}
                />
                <MetricTile
                  label="Commission revenue"
                  value={formatCurrency(metrics.commissionRevenue)}
                  hint="The platform's share of completed deals"
                />
                <MetricTile
                  label="Commission settlements"
                  value={formatCurrency(metrics.commissionSettlements)}
                  hint="Money paid to the people who earned it"
                />
              </MetricGrid>
            </section>

            {trends ? (
              <section>
                <SectionHeading
                  title="Against the last 30 days"
                  description="The same window, one period earlier, for comparison."
                />
                <Card>
                  <CardHeader>
                    <CardTitle>What changed</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="flex flex-col divide-y divide-ink-100">
                      {TREND_ROWS.map((row) => {
                        const entry = trends[row.key];
                        if (!entry) return null;

                        const change =
                          entry.previous === 0
                            ? entry.current === 0
                              ? 0
                              : 1
                            : (entry.current - entry.previous) / entry.previous;
                        const direction =
                          change > 0.0001 ? 'up' : change < -0.0001 ? 'down' : 'flat';

                        return (
                          <li
                            key={row.key}
                            className="flex flex-wrap items-center justify-between gap-3 py-3"
                          >
                            <p className="text-[13px] font-semibold text-ink-900">{row.label}</p>
                            <div className="flex items-center gap-4">
                              <span className="text-[12px] text-ink-500">
                                {row.money
                                  ? formatCurrency(entry.previous)
                                  : entry.previous.toLocaleString('en-UG')}{' '}
                                before
                              </span>
                              <span className="text-[13px] font-semibold tabular-nums text-ink-900">
                                {row.money
                                  ? formatCurrency(entry.current)
                                  : entry.current.toLocaleString('en-UG')}{' '}
                                now
                              </span>
                              <StatusPill
                                label={
                                  direction === 'flat'
                                    ? 'no change'
                                    : `${direction === 'up' ? '+' : ''}${Math.round(change * 100)}%`
                                }
                                tone={
                                  direction === 'flat'
                                    ? 'neutral'
                                    : direction === 'up'
                                      ? 'positive'
                                      : 'danger'
                                }
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </CardContent>
                </Card>
              </section>
            ) : null}

            {series ? (
              <section>
                <SectionHeading
                  title="The last 30 days"
                  description="One bar per day. A day with no activity is drawn flat rather than left out, so a gap looks like a gap."
                />
                <div className="grid gap-4 lg:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle>Money taken</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <SeriesChart
                        points={series.revenue}
                        label="Money taken per day"
                        format={(value) => formatCompactCurrency(value)}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Viewings completed</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <SeriesChart points={series.viewings} label="Viewings completed per day" />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Agencies joined</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <SeriesChart points={series.agencies} label="Agencies joined per day" />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Deals completed</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <SeriesChart points={series.deals} label="Deals completed per day" />
                    </CardContent>
                  </Card>
                </div>
              </section>
            ) : null}
          </>
        )}
      </div>
    </AdminFrame>
  );
}
