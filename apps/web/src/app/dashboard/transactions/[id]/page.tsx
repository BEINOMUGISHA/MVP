import { ArrowLeft, CircleDollarSign, Percent } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { formatDate } from '@webinfo-net/shared';

import { AgencyGate } from '@/components/dashboard/agency-gate';
import { DashboardCard, StatCard } from '@/components/dashboard/stat-card';
import {
  AgreementPanel,
  CompleteDealPanel,
  DealPaymentsPanel,
  NegotiationPanel,
  TransactionStageBadge,
} from '@/components/dashboard/transaction-panels';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import {
  Table,
  TableBody,
  TableCell,
  TableCellNumber,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getDashboardContext } from '@/lib/data/dashboard-context';
import { getTransaction } from '@/lib/data/transaction-repository';
import type { CommissionLedgerRecord } from '@/lib/data/types';
import { formatCount, formatPercent, presentStatus, statusBadgeVariant } from '@/lib/dashboard';

export const metadata: Metadata = {
  title: 'Deal — WEB INFO-NET',
  description: 'One deal: the negotiation, the agreement, the payments and what it has earned.',
};

/**
 * One deal.
 *
 * The page is reached from the deal pipeline. The backend refuses the read
 * for anybody who is not in the agency, so the id in the URL cannot be used
 * to look at somebody else's deal.
 */
export default async function TransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const context = await getDashboardContext();
  const { id } = await params;

  return (
    <AgencyGate
      context={context}
      title="Deal"
      subtitle={context.agency?.name}
      requirePermission="offer:manage"
    >
      <TransactionDetailBody context={context} transactionId={id} />
    </AgencyGate>
  );
}

/** The deal detail body. */
async function TransactionDetailBody({
  context,
  transactionId,
}: {
  context: Awaited<ReturnType<typeof getDashboardContext>>;
  transactionId: string;
}) {
  const agency = context.agency;

  if (!agency) return null;

  const detail = await getTransaction(transactionId);

  if (!detail) {
    notFound();
  }

  const { transaction, thread, offers, events, agreement, documents, signatures, payments } =
    detail;

  const commissions = detail.commissions;

  const commissionTotal = commissions
    .filter((commission) => commission.status !== 'reversed')
    .reduce((total, commission) => total + commission.amount, 0);

  const outstanding = payments.reduce(
    (total, payment) => total + Math.max(0, payment.amount - payment.amountPaid),
    0,
  );

  return (
    <AppShell
      title={transaction.propertyTitle ?? transaction.title}
      subtitle={`${agency.name} · ${transaction.kind === 'rental' ? 'Rental' : 'Sale'}`}
      userName={context.userName}
      userAvatarUrl={context.userAvatarUrl}
      agencyName={agency.name}
      permissions={context.permissions}
      actions={
        <Button size="sm" variant="outline" asChild>
          <Link href="/dashboard/transactions">
            <ArrowLeft aria-hidden />
            All deals
          </Link>
        </Button>
      }
    >
      <div className="flex flex-col gap-6">
        {/* The deal itself. */}
        <Card>
          <CardContent className="flex flex-col gap-5 p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-h4 font-bold tracking-[-0.014em] text-ink-900">
                {transaction.propertyTitle ?? transaction.title}
              </h2>
              <TransactionStageBadge stage={transaction.stage} />
              <Badge variant="neutral" size="sm">
                {transaction.kind === 'rental' ? 'Rental' : 'Sale'}
              </Badge>
            </div>

            <p className="text-[12px] text-ink-400">
              {transaction.reference ? `Reference ${transaction.reference} · ` : ''}
              Opened {formatDate(transaction.createdAt)}
              {transaction.completedAt ? ` · completed ${formatDate(transaction.completedAt)}` : ''}
              {transaction.cancelledAt ? ` · cancelled ${formatDate(transaction.cancelledAt)}` : ''}
            </p>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Deal value"
            value={formatCount(transaction.dealValue)}
            icon={CircleDollarSign}
            tone="emerald"
            footnote={transaction.currency}
          />

          <StatCard
            label="Outstanding"
            value={formatCount(outstanding)}
            tone="gold"
            footnote="Money still owed on this deal"
          />

          <StatCard
            label="Commission earned"
            value={formatCount(commissionTotal)}
            icon={Percent}
            tone="green"
            footnote={`${commissions.length} share${commissions.length === 1 ? '' : 's'} on the deal`}
          />

          <StatCard
            label="Stage"
            value={transaction.stage.replace(/-/g, ' ')}
            tone="ink"
            footnote={`Updated ${formatDate(transaction.updatedAt)}`}
          />
        </div>

        <DashboardCard
          title="Next steps"
          eyebrow="What can be done"
          description="Only the moves this deal's own state allows are offered."
        >
          <CompleteDealPanel
            agencyId={agency.id}
            transaction={transaction}
            thread={thread}
            offers={offers}
            agreement={agreement}
            documents={documents}
            signatures={signatures}
            payments={payments}
          />
        </DashboardCard>

        <DashboardCard
          title="Negotiation"
          eyebrow="How it was agreed"
          description="The offers that were made, and what happened to each of them."
        >
          <NegotiationPanel thread={thread} offers={offers} events={events} />
        </DashboardCard>

        <DashboardCard
          title="Agreement"
          eyebrow="The paperwork"
          description="The terms, the documents and the signatures."
        >
          <AgreementPanel
            agencyId={agency.id}
            transactionId={transaction.id}
            agreement={agreement}
            documents={documents}
            signatures={signatures}
          />
        </DashboardCard>

        <DashboardCard
          title="Payments"
          eyebrow="The money"
          description="What was scheduled on this deal, and what has been received."
        >
          <DealPaymentsPanel
            agencyId={agency.id}
            transactionId={transaction.id}
            payments={payments}
          />
        </DashboardCard>

        <DashboardCard
          title="Commission"
          eyebrow="What it earned"
          description="The shares written to the ledger when this deal completed."
        >
          <CommissionTable commissions={commissions} />
        </DashboardCard>
      </div>
    </AppShell>
  );
}

/**
 * The commission this deal earned.
 *
 * Each share is listed separately, because a deal pays the agency, the agent
 * and anybody else named in the rule — and a reader wants to see who got
 * what.
 */
function CommissionTable({ commissions }: { commissions: CommissionLedgerRecord[] }) {
  if (commissions.length === 0) {
    return (
      <EmptyState
        icon={Percent}
        title="Nothing earned yet"
        description="The commission is worked out when the deal completes, and waits for approval after that."
      />
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-ink-100">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Beneficiary</TableHead>
            <TableHead>Basis</TableHead>
            <TableHead>Rate</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {commissions.map((commission) => (
            <TableRow key={commission.id}>
              <TableCell className="font-medium text-ink-900">
                {commission.agentName ??
                  commission.partnerName ??
                  commission.beneficiaryLabel ??
                  commission.beneficiaryType}
              </TableCell>
              <TableCell className="text-ink-700">{commission.basis}</TableCell>
              <TableCellNumber>{formatPercent(commission.rate, 1)}</TableCellNumber>
              <TableCellNumber>
                {formatCount(commission.amount)} {commission.currency}
              </TableCellNumber>
              <TableCell>
                <Badge
                  variant={statusBadgeVariant(presentStatus(commission.status).tone)}
                  size="sm"
                  dot
                >
                  {presentStatus(commission.status).label}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
