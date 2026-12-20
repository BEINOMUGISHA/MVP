import { Banknote, Clock, Receipt, TrendingDown } from 'lucide-react';
import type { Metadata } from 'next';

import { formatCompactCurrency } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { PaymentReportPanel } from '@/components/dashboard/agency-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getPaymentReport } from '@/lib/data/agency-repository';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { formatCount, formatPercent, presentMonthKey } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Payment reports — WEB INFO-NET',
  description: 'Every payment your agency has taken, with its totals and an export.',
};

/**
 * The payment report.
 *
 * The report is a ledger, and it can be narrowed to a month with the `month`
 * query parameter — which is what the month picker on the page sets.
 */
export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const context = await getDashboardContext();
  const { month } = await searchParams;

  return (
    <AgencyGate
      context={context}
      title="Payment reports"
      subtitle={context.agency?.name}
      requirePermission="report:read"
      subscriptionRestricted
    >
      <ReportsBody context={context} month={month} />
    </AgencyGate>
  );
}

/** The report body. */
async function ReportsBody({
  context,
  month,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
  month?: string;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const agencyId = agency.id;

  const report = await getPaymentReport(agencyId, month ? { month } : undefined);

  const summary = report?.summary;
  const rows = report?.rows ?? [];

  return (
    <AppShell
      title="Payment reports"
      subtitle={month ? presentMonthKey(month) : `${agency.name} · all time`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total collected"
            value={formatCompactCurrency(summary?.total ?? 0)}
            icon={Banknote}
            tone="emerald"
            footnote={`${summary?.count ?? 0} payments in this report`}
          />

          <StatCard
            label="Rent collected"
            value={formatCompactCurrency(summary?.rentTotal ?? 0)}
            tone="green"
            footnote={
              summary && summary.total > 0
                ? `${formatPercent((summary.rentTotal / summary.total) * 100)} of the total`
                : 'Nothing collected yet'
            }
          />

          <StatCard
            label="Viewing packages sold"
            value={formatCompactCurrency(summary?.passTotal ?? 0)}
            tone="gold"
            footnote="Your agency's own product"
          />

          <StatCard
            label="Not yet settled"
            value={formatCompactCurrency(summary?.pendingTotal ?? 0)}
            icon={Clock}
            tone={summary?.failedTotal ? 'gold' : 'ink'}
            footnote={
              summary?.failedTotal
                ? `${formatCompactCurrency(summary.failedTotal)} failed`
                : 'Nothing outstanding'
            }
          />
        </div>

        <DashboardCard
          title="Payments"
          eyebrow={month ? presentMonthKey(month) : 'All time'}
          description="Every payment the agency has taken, with the export button on the right."
          flush
        >
          {rows.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No payments in this period"
              description="Rent collected on managed leases and viewing packages sold will appear here."
            />
          ) : (
            <PaymentReportPanel rows={rows} />
          )}
        </DashboardCard>

        {rows.length > 0 ? (
          <DashboardCard
            title="What the export contains"
            eyebrow="Notes"
            description="A short explanation for whoever reconciles the file."
          >
            <ul className="flex flex-col gap-3 text-[13px] text-ink-600">
              <li className="flex items-start gap-2">
                <TrendingDown className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  The export holds exactly the rows on screen — the same payments, the same period —
                  so the file and the screen never disagree.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <TrendingDown className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  Each row carries the currency it was paid in, so amounts from different currencies
                  are never added together by accident.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <TrendingDown className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  A cell beginning with a character a spreadsheet would read as a formula is
                  escaped, so opening the file cannot run anything.
                </span>
              </li>
            </ul>
            <p className="mt-4 border-t border-ink-100 pt-3 text-[12px] text-ink-400">
              {formatCount(rows.length)} rows in this report.
            </p>
          </DashboardCard>
        ) : null}
      </div>
    </AppShell>
  );
}
