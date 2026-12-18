import { CircleDollarSign, Receipt, TrendingUp, Wallet } from 'lucide-react';
import type { Metadata } from 'next';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import {
  ExpenseReportPanel,
  IncomeStatementPanel,
  LandlordPortfoliosPanel,
  LandlordStatementsPanel,
  PortfolioPropertiesPanel,
} from '@/components/dashboard/rental-panels';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import {
  getExpenseReport,
  getIncomeStatement,
  getLandlordPortfolios,
  getLandlordStatements,
  getPortfolioProperties,
  startOfMonth,
  startOfNextMonth,
} from '@/lib/data/rental-repository';
import { formatCount } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Financials — WEB INFO-NET',
  description: 'What your agency has billed, what it has collected and what it is owed.',
};

/**
 * The financial reports.
 *
 * The income statement keeps the two facts apart: what was *billed* and what
 * was *collected*. Confusing them would report money the agency has not been
 * paid as though it had, so the statement always shows both and the
 * difference between them.
 */
export default async function FinancialsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Financials"
      subtitle={context.agency?.name}
      requirePermission="report:read"
    >
      <FinancialsBody context={context} />
    </AgencyGate>
  );
}

/** The financials body. */
async function FinancialsBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  // The reporting period is the calendar month to date.
  const periodStart = startOfMonth();
  const periodEnd = startOfNextMonth();

  const [income, expenses, portfolios, statements, properties] = await Promise.all([
    getIncomeStatement(agency.id, periodStart, periodEnd),
    getExpenseReport(agency.id, periodStart, periodEnd),
    getLandlordPortfolios(agency.id, periodStart, periodEnd),
    getLandlordStatements(agency.id),
    getPortfolioProperties(agency.id, periodStart, periodEnd),
  ]);

  const portfolioIncome = portfolios.reduce((total, portfolio) => total + portfolio.totalIncome, 0);

  return (
    <AppShell
      title="Financials"
      subtitle={`${agency.name} · this month`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Billed"
            value={formatCount(income?.totalBilled ?? 0)}
            icon={Receipt}
            tone="emerald"
            footnote="What tenants have been charged"
          />

          <StatCard
            label="Collected"
            value={formatCount(income?.totalCollected ?? 0)}
            icon={TrendingUp}
            tone="green"
            footnote="Payments actually received"
          />

          <StatCard
            label="Outstanding"
            value={formatCount(income?.totalOutstanding ?? 0)}
            icon={CircleDollarSign}
            tone="gold"
            footnote="Billed but not yet paid"
          />

          <StatCard
            label="Landlord income"
            value={formatCount(portfolioIncome)}
            icon={Wallet}
            tone="ink"
            footnote="Collected on landlords' behalf"
          />
        </div>

        <DashboardCard
          title="Income statement"
          eyebrow="This month"
          description="Billed against collected, period by period."
        >
          {!income || income.lines.length === 0 ? (
            <EmptyState
              icon={TrendingUp}
              title="Nothing billed this month"
              description="Raise your leases' invoices and the income statement will fill in."
            />
          ) : (
            <IncomeStatementPanel lines={income.lines} />
          )}
        </DashboardCard>

        <DashboardCard
          title="Expenses"
          eyebrow="This month"
          description="What your agency spent on the properties it manages."
        >
          {!expenses || expenses.lines.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No expenses this month"
              description="Approved expenses against your properties will appear here."
            />
          ) : (
            <ExpenseReportPanel lines={expenses.lines} />
          )}
        </DashboardCard>

        <DashboardCard
          title="Properties on file"
          eyebrow="Who looks after what"
          description="Every property your agency manages for a landlord, and the people behind it."
        >
          {properties.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No properties on file"
              description="Record who owns a property and it will appear here."
            />
          ) : (
            <PortfolioPropertiesPanel rows={properties} />
          )}
        </DashboardCard>

        <DashboardCard
          title="Landlord portfolios"
          eyebrow="Who owns what"
          description="What each landlord's properties are earning."
        >
          {portfolios.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No landlord portfolios"
              description="Record who owns a property and their portfolio will appear here."
            />
          ) : (
            <LandlordPortfoliosPanel portfolios={portfolios} />
          )}
        </DashboardCard>

        <DashboardCard
          title="Landlord statements"
          eyebrow="Issued"
          description="The statements your agency has prepared for landlords."
        >
          {statements.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No statements yet"
              description="Generate a statement and it will appear here."
            />
          ) : (
            <LandlordStatementsPanel statements={statements} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
