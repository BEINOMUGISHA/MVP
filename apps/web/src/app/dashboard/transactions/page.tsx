import { CircleDollarSign, Handshake, Hourglass, Trophy } from 'lucide-react';
import type { Metadata } from 'next';

import { startOfMonth } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import { TransactionsPanel } from '@/components/dashboard/transaction-panels';
import { AppShell } from '@/components/layout/app-shell';
import { EmptyState } from '@/components/ui/states';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { getTransactions } from '@/lib/data/transaction-repository';
import { formatCount } from '@/lib/dashboard';
import { currentTime } from '@/lib/server/clock';

export const metadata: Metadata = {
  title: 'Transactions — WEB INFO-NET',
  description: 'The deals your agency has on, and how far each one has got.',
};

/**
 * The deal pipeline.
 *
 * A deal is a negotiation that became a contract and then became money owed.
 * This screen shows where every one of them stands, so that a manager can see
 * which deal is waiting on a signature and which one is waiting on a payment
 * without asking anybody.
 */
export default async function TransactionsPage() {
  const context = await getDashboardContext();

  return (
    <AgencyGate
      context={context}
      title="Transactions"
      subtitle={context.agency?.name}
      requirePermission="offer:manage"
    >
      <TransactionsBody context={context} />
    </AgencyGate>
  );
}

/** The transactions body. */
async function TransactionsBody({
  context,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const transactions = await getTransactions(agency.id);

  const live = transactions.filter(
    (transaction) => transaction.stage !== 'completed' && transaction.stage !== 'cancelled',
  );

  const totalValue = live.reduce((total, transaction) => total + transaction.dealValue, 0);

  const awaitingPayment = transactions.filter(
    (transaction) => transaction.stage === 'awaiting-payment',
  );

  const monthStart = startOfMonth(currentTime());

  const completedThisMonth = transactions.filter(
    (transaction) => (transaction.completedAt ?? 0) >= monthStart,
  );

  return (
    <AppShell
      title="Transactions"
      subtitle={`${agency.name} · ${transactions.length} deals`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
    >
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Live deal value"
            value={formatCount(totalValue)}
            icon={CircleDollarSign}
            tone="emerald"
            footnote={`${live.length} deals still open`}
          />

          <StatCard
            label="In progress"
            value={formatCount(live.length)}
            icon={Handshake}
            tone="ink"
            footnote="Negotiating, agreeing, signing"
          />

          <StatCard
            label="Awaiting payment"
            value={formatCount(awaitingPayment.length)}
            icon={Hourglass}
            tone="gold"
            footnote="Money still owed on these deals"
          />

          <StatCard
            label="Completed this month"
            value={formatCount(completedThisMonth.length)}
            icon={Trophy}
            tone="green"
            footnote="Deals finished since the month began"
          />
        </div>

        <DashboardCard
          title="Deals"
          eyebrow="The pipeline"
          description="Search, sort, filter and export every deal your agency has."
          flush
        >
          {transactions.length === 0 ? (
            <EmptyState
              icon={Handshake}
              title="No deals yet"
              description="When your agency agrees a deal with a client, it will appear here."
            />
          ) : (
            <TransactionsPanel transactions={transactions} />
          )}
        </DashboardCard>
      </div>
    </AppShell>
  );
}
