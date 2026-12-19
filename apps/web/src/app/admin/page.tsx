import { formatCurrency } from '@webinfo-net/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ShieldCheck } from 'lucide-react';

import { AdminFrame } from '@/components/admin/admin-shell';
import { RoleWelcome } from '@/components/onboarding/role-welcome';
import type { UserRole } from '@webinfo-net/shared';
import {
  DateCell,
  MetricGrid,
  MetricTile,
  SectionHeading,
  StatusPill,
} from '@/components/admin/admin-ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getPlatformContext } from '@/lib/data/platform-context';
import { getPlatformMetrics, getPlatformOverview } from '@/lib/data/platform-admin-repository';

export const metadata: Metadata = {
  title: 'Platform overview — WEB INFO-NET',
  description: 'How the platform is doing, and which queues need a person to work on them.',
};

/**
 * The platform's overview.
 *
 * The first question an administrator has in the morning is "is anything
 * wrong?", and the answer is two questions: how are the numbers, and what is
 * waiting in a queue. The page answers both, in that order.
 *
 * Every figure is counted from the same tables the rest of the platform
 * reads, so the overview cannot drift away from the reality it describes.
 */
export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; message?: string }>;
}) {
  const context = await getPlatformContext();
  const { notice, message } = await searchParams;

  const [overview, metrics] = await Promise.all([getPlatformOverview(), getPlatformMetrics()]);

  const queues = overview?.queues;
  const firstUse = Boolean(
    overview &&
    overview.counts.agencies === 0 &&
    overview.counts.users === 0 &&
    overview.counts.properties === 0 &&
    overview.counts.viewingPassSales === 0 &&
    overview.counts.completedViewings === 0 &&
    overview.counts.rentalTransactions === 0 &&
    overview.counts.salesTransactions === 0,
  );

  /** A queue that has work in it. */
  function queueTile(
    label: string,
    value: number | undefined,
    href: string,
    tone: 'warning' | 'danger' | 'neutral',
  ) {
    return (
      <a href={href} className="block">
        <MetricTile label={label} value={(value ?? 0).toLocaleString('en-UG')} tone={tone} />
      </a>
    );
  }

  return (
    <AdminFrame
      context={context}
      title="Platform overview"
      subtitle="How WEB INFO-NET is doing, and what is waiting for a person."
    >
      <div className="flex flex-col gap-8">
        {firstUse ? (
          <RoleWelcome
            role={context.role as UserRole}
            name={context.userName}
            description="Your platform console is ready. Platform activity and review queues will appear here when there is work to manage."
            action={{ label: 'Review agency area', href: '/admin/agencies' }}
          />
        ) : null}
        {notice && message ? (
          <Card
            className={
              notice === 'ok'
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-danger/40 bg-danger/5'
            }
          >
            <CardContent>
              <p
                className={
                  notice === 'ok'
                    ? 'text-[13px] font-semibold text-emerald-900'
                    : 'text-[13px] font-semibold text-danger'
                }
              >
                {message}
              </p>
            </CardContent>
          </Card>
        ) : null}

        <section className="flex flex-col gap-4 rounded-2xl border border-sky-200 bg-gradient-to-br from-white to-sky-50/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-800 text-white">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-ink-900">
                Payment receipt verification
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-ink-600">
                Open the payment audit screen to verify a receipt QR or check its unique receipt number against the confirmed payment record.
              </p>
            </div>
          </div>
          <Link
            href="/admin/payments"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-blue-700/30"
          >
            Open verifier <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>

        {overview && !firstUse ? (
          <section>
            <SectionHeading
              title="The marketplace"
              description="How many agencies, people and listings are on the platform."
            />
            <MetricGrid>
              <MetricTile
                label="Agencies"
                value={overview.counts.agencies.toLocaleString('en-UG')}
                hint={`${overview.counts.activeAgencies.toLocaleString('en-UG')} active and verified`}
              />
              <MetricTile
                label="People"
                value={overview.counts.users.toLocaleString('en-UG')}
                hint={
                  overview.counts.suspendedUsers > 0
                    ? `${overview.counts.suspendedUsers.toLocaleString('en-UG')} suspended`
                    : 'Nobody suspended'
                }
                tone={overview.counts.suspendedUsers > 0 ? 'warning' : 'neutral'}
              />
              <MetricTile
                label="Listings"
                value={overview.counts.properties.toLocaleString('en-UG')}
                hint={`${overview.counts.publishedListings.toLocaleString('en-UG')} published`}
              />
              <MetricTile
                label="Viewing passes sold"
                value={overview.counts.viewingPassSales.toLocaleString('en-UG')}
                hint={`${overview.counts.completedViewings.toLocaleString('en-UG')} viewings completed`}
              />
              <MetricTile
                label="Deals completed"
                value={(
                  overview.counts.rentalTransactions + overview.counts.salesTransactions
                ).toLocaleString('en-UG')}
                hint={`${overview.counts.rentalTransactions.toLocaleString('en-UG')} rentals, ${overview.counts.salesTransactions.toLocaleString('en-UG')} sales`}
              />
            </MetricGrid>
          </section>
        ) : null}

        {metrics && !firstUse ? (
          <section>
            <SectionHeading
              title="The money"
              description="Counted from the payment ledger. Rent and management fees are pass-through money the platform moves but does not keep, so they are not in these figures."
            />
            <MetricGrid>
              <MetricTile
                label="Platform revenue"
                value={formatCurrency(metrics.platformRevenue)}
                hint="Subscriptions, viewing passes and commission"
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
                hint={`${formatCurrency(metrics.commissionOutstanding)} owed to agents`}
              />
              <MetricTile
                label="Commission settled"
                value={formatCurrency(metrics.commissionSettlements)}
                hint={`${formatCurrency(metrics.refundsIssued)} refunded`}
              />
            </MetricGrid>
          </section>
        ) : null}

        {queues && !firstUse ? (
          <section>
            <SectionHeading
              title="What needs a person"
              description="The queues that wait for a decision. Each one links to the screen where the work is done."
            />
            <MetricGrid>
              {queueTile(
                'Agencies to approve',
                queues.pendingApprovals,
                '/admin/approvals',
                queues.pendingApprovals > 0 ? 'warning' : 'neutral',
              )}
              {queueTile(
                'Listings to moderate',
                queues.pendingListings,
                '/admin/listings',
                queues.pendingListings > 0 ? 'warning' : 'neutral',
              )}
              {queueTile(
                'Refunds to decide',
                queues.pendingRefunds,
                '/admin/refunds',
                queues.pendingRefunds > 0 ? 'warning' : 'neutral',
              )}
              {queueTile(
                'Disputes open',
                queues.openDisputes,
                '/admin/disputes',
                queues.openDisputes > 0 ? 'warning' : 'neutral',
              )}
              {queueTile(
                'Fraud signals',
                queues.openFraudSignals,
                '/admin/fraud',
                queues.openFraudSignals > 0 ? 'danger' : 'neutral',
              )}
              {queueTile(
                'Payments unsigned',
                queues.unreconciledPayments,
                '/admin/payments',
                queues.unreconciledPayments > 0 ? 'danger' : 'neutral',
              )}
            </MetricGrid>
          </section>
        ) : null}

        {overview && overview.recentActivity.length > 0 ? (
          <section>
            <SectionHeading
              title="Lately"
              description="The last ten things a member of platform staff did."
            />
            <Card>
              <CardHeader>
                <CardTitle>Recent activity</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="flex flex-col divide-y divide-ink-100">
                  {overview.recentActivity.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ink-900">
                          {entry.action}
                        </p>
                        <p className="text-[12px] text-ink-500">{entry.entityType}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <StatusPill
                          label={entry.outcome}
                          tone={
                            entry.outcome === 'success'
                              ? 'positive'
                              : entry.outcome === 'denied'
                                ? 'warning'
                                : 'danger'
                          }
                        />
                        <DateCell value={entry.createdAt} />
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </section>
        ) : null}

        {overview ? (
          <section>
            <SectionHeading
              title="The full picture"
              description="Every figure the platform reports."
            />
            <Card>
              <CardContent>
                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {metrics ? (
                    <>
                      <OverviewFact
                        label="Total agencies"
                        value={metrics.totalAgencies.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Active agencies"
                        value={metrics.activeAgencies.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Total users"
                        value={metrics.totalUsers.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Total properties"
                        value={metrics.totalProperties.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Published listings"
                        value={metrics.publishedListings.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Viewing-pass sales"
                        value={metrics.viewingPassSales.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Completed viewings"
                        value={metrics.completedViewings.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Rental transactions"
                        value={metrics.rentalTransactions.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Sales transactions"
                        value={metrics.salesTransactions.toLocaleString('en-UG')}
                      />
                      <OverviewFact
                        label="Platform revenue"
                        value={formatCurrency(metrics.platformRevenue)}
                      />
                      <OverviewFact
                        label="Subscription revenue"
                        value={formatCurrency(metrics.subscriptionRevenue)}
                      />
                      <OverviewFact
                        label="Commission settlements"
                        value={formatCurrency(metrics.commissionSettlements)}
                      />
                    </>
                  ) : null}
                </dl>
              </CardContent>
            </Card>
          </section>
        ) : null}
      </div>
    </AdminFrame>
  );
}

/** One labelled figure. */
function OverviewFact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">{label}</dt>
      <dd className="mt-1 font-display text-h4 font-bold tabular-nums text-ink-900">{value}</dd>
    </div>
  );
}
