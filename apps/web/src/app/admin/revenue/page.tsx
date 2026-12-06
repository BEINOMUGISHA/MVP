import { formatCompactCurrency, formatCurrency } from '@webinfo-net/shared';
import type { Metadata } from 'next';

import { AdminFrame } from '@/components/admin/admin-shell';
import {
  AdminNotice,
  AdminTable,
  AdminUnreachable,
  DetailList,
  MetricGrid,
  MetricTile,
  SectionHeading,
  SeriesChart,
  type AdminColumn,
} from '@/components/admin/admin-ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getPlatformContext } from '@/lib/data/platform-context';
import {
  getPlatformFinance,
  getPlatformMetrics,
  getPlatformSeries,
} from '@/lib/data/platform-admin-repository';

export const metadata: Metadata = {
  title: 'Revenue — Platform administration',
  description: 'Where the money comes from, and how much of it the platform keeps.',
};

/** One line of the revenue breakdown. */
interface RevenueLine {
  key: string;
  label: string;
  amount: number;
  note: string;
}

/**
 * The revenue report.
 *
 * The screen is explicit about one thing that revenue reports usually
 * gloss over: rent and property-management fees are pass-through money. The
 * platform moves them between a tenant and an agency; it does not keep
 * them, and counting them would make the platform look richer than it is.
 */
export default async function AdminRevenuePage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; message?: string }>;
}) {
  const context = await getPlatformContext();
  const { notice, message } = await searchParams;

  const [metrics, finance, series] = await Promise.all([
    getPlatformMetrics(),
    getPlatformFinance(),
    getPlatformSeries(30),
  ]);

  const lines: RevenueLine[] = metrics
    ? [
        {
          key: 'subscription',
          label: 'Subscription revenue',
          amount: metrics.subscriptionRevenue,
          note: 'Agencies paying to use the platform',
        },
        {
          key: 'viewing-pass',
          label: 'Viewing-pass revenue',
          amount: metrics.viewingPassRevenue,
          note: `${metrics.viewingPassSales.toLocaleString('en-UG')} passes sold`,
        },
        {
          key: 'commission',
          label: 'Platform commission',
          amount: metrics.commissionRevenue,
          note: "The platform's share of completed deals",
        },
      ]
    : [];

  const total = metrics?.platformRevenue ?? 0;

  const lineColumns: AdminColumn<RevenueLine>[] = [
    {
      key: 'line',
      header: 'Line',
      render: (row) => (
        <div>
          <p className="font-semibold text-ink-900">{row.label}</p>
          <p className="text-[12px] text-ink-500">{row.note}</p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      render: (row) => formatCurrency(row.amount),
    },
    {
      key: 'share',
      header: 'Share',
      numeric: true,
      render: (row) => (total === 0 ? '—' : `${Math.round((row.amount / total) * 100)}%`),
    },
  ];

  return (
    <AdminFrame
      context={context}
      title="Revenue"
      subtitle="Where the money comes from. Rent and management fees are pass-through money the platform moves but does not keep, so they are not in these figures."
    >
      <div className="flex flex-col gap-8">
        <AdminNotice notice={notice} message={message} />

        {!metrics ? (
          <AdminUnreachable what="The revenue report" />
        ) : (
          <>
            <section>
              <SectionHeading
                title="Where the money comes from"
                description="Counted from the payment ledger — a payment that succeeded, less what has been refunded."
              />
              <AdminTable
                columns={lineColumns}
                rows={[
                  ...lines,
                  {
                    key: 'total',
                    label: 'Total platform revenue',
                    amount: total,
                    note: 'Everything the platform keeps',
                  },
                ]}
                rowKey={(row) => row.key}
                emptyMessage="No revenue has been taken yet."
              />
            </section>

            {finance ? (
              <section>
                <SectionHeading
                  title="Money in and money out"
                  description="What the platform has taken, given back and still owes."
                />
                <Card>
                  <CardContent>
                    <DetailList
                      items={[
                        { label: 'Collected', value: formatCurrency(finance.collected) },
                        { label: 'Refunded', value: formatCurrency(finance.refunded) },
                        { label: 'Net', value: formatCurrency(finance.net) },
                        {
                          label: 'Unsettled commission',
                          value: formatCurrency(finance.unsettled),
                        },
                        {
                          label: 'Settled commission',
                          value: formatCurrency(finance.settledCommissions),
                        },
                        {
                          label: 'Refunds waiting for a decision',
                          value: finance.pendingRefunds.toLocaleString('en-UG'),
                        },
                        {
                          label: 'Payments not signed off',
                          value: finance.unreconciled.toLocaleString('en-UG'),
                        },
                        { label: 'Currency', value: finance.currency },
                        {
                          label: 'As at',
                          value: new Date(finance.generatedAt).toLocaleString('en-UG'),
                        },
                      ]}
                    />
                  </CardContent>
                </Card>
              </section>
            ) : null}

            <section>
              <SectionHeading
                title="Transaction value"
                description="What the deals on the platform were worth. This is the agencies' money, not the platform's."
              />
              <MetricGrid>
                <MetricTile
                  label="Rental value"
                  value={formatCompactCurrency(metrics.rentalTransactionValue)}
                  hint={`${metrics.rentalTransactions.toLocaleString('en-UG')} rentals`}
                />
                <MetricTile
                  label="Sales value"
                  value={formatCompactCurrency(metrics.salesTransactionValue)}
                  hint={`${metrics.salesTransactions.toLocaleString('en-UG')} sales`}
                />
                <MetricTile
                  label="Rental transactions"
                  value={metrics.rentalTransactions.toLocaleString('en-UG')}
                />
                <MetricTile
                  label="Sales transactions"
                  value={metrics.salesTransactions.toLocaleString('en-UG')}
                />
                <MetricTile
                  label="Viewing passes sold"
                  value={metrics.viewingPassSales.toLocaleString('en-UG')}
                />
              </MetricGrid>
            </section>

            {series ? (
              <section>
                <SectionHeading
                  title="Daily revenue"
                  description="Money taken per day over the last 30 days."
                />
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
              </section>
            ) : null}
          </>
        )}
      </div>
    </AdminFrame>
  );
}
