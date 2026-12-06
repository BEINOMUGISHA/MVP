'use client';

/**
 * The commission panels.
 *
 * These are the screens behind the two things an agency's money is managed
 * with: the ledger, which says what is owed and to whom, and the
 * settlements, which are the statements that pay it.
 *
 * The panels are deliberately thin. Every rule about what a commission may
 * do lives in the backend, and every figure on screen is worked out from the
 * records rather than stored beside them. What is left for the interface is
 * presentation, and the one decision it does make is which actions to offer:
 * a button is shown only where the move is actually allowed, so the reader is
 * never invited to do something the ledger will refuse.
 */
import { formatCurrency } from '@webinfo-net/shared';
import { CheckCircle2, HandCoins, ReceiptText, RotateCcw, ShieldCheck, Wallet } from 'lucide-react';
import * as React from 'react';
import { useRouter } from 'next/navigation';

import {
  DataTable,
  type DataTableColumn,
  type DataTableFilter,
} from '@/components/dashboard/data-table';
import { StatCard } from '@/components/dashboard/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';
import { decideCommission, runSettlementAction } from '@/lib/data/commission-client';
import type {
  BeneficiaryStatement,
  CommissionLedgerRecord,
  CommissionStatus,
  CommissionTotals,
  SettlementRecord,
} from '@/lib/data/types';

/* -------------------------------------------------------------------------- */
/* Presentation                                                                 */
/* -------------------------------------------------------------------------- */

/**
 * The tone a commission's status is shown in.
 *
 * A settled commission is money that has moved, so it reads as a success. A
 * reversed one is money that will not be paid, so it reads as a warning. The
 * states in between are all still in progress.
 */
function statusVariant(status: CommissionStatus): 'action' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'settled':
      return 'action';
    case 'reversed':
      return 'danger';
    case 'payable':
      return 'warning';
    default:
      return 'neutral';
  }
}

/** The status as a person reads it. */
const STATUS_LABELS: Record<CommissionStatus, string> = {
  calculated: 'Calculated',
  'pending-approval': 'Pending approval',
  approved: 'Approved',
  payable: 'Payable',
  settled: 'Settled',
  reversed: 'Reversed',
};

/** The beneficiary as a person reads it. */
const BENEFICIARY_LABELS: Record<string, string> = {
  platform: 'Platform',
  agency: 'Agency',
  'lead-agent': 'Lead agent',
  'co-agent': 'Co-agent',
  'referral-partner': 'Referral partner',
};

/**
 * A commission's status, as a badge.
 */
export function CommissionStatusBadge({ status }: { status: CommissionStatus }) {
  return (
    <Badge variant={statusVariant(status)} size="sm" dot>
      {STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

/* -------------------------------------------------------------------------- */
/* Totals                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The ledger's totals.
 *
 * The figures are split three ways, because they answer three different
 * questions: what has been earned, what is still owed, and what has already
 * been paid.
 */
export function CommissionTotalsGrid({ totals }: { totals: CommissionTotals }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Earned"
        value={formatCurrency(totals.totalAmount)}
        footnote={`${totals.count} commission${totals.count === 1 ? '' : 's'} on the ledger`}
        icon={Wallet}
      />
      <StatCard
        label="Outstanding"
        value={formatCurrency(totals.outstandingAmount)}
        footnote="Approved and payable, not yet settled"
        icon={HandCoins}
      />
      <StatCard
        label="Settled"
        value={formatCurrency(totals.settledAmount)}
        footnote="Paid against an authorised settlement"
        icon={CheckCircle2}
      />
      <StatCard
        label="Reversed"
        value={formatCurrency(totals.reversedAmount)}
        footnote="Calculated and then withdrawn"
        icon={RotateCcw}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* The ledger                                                                   */
/* -------------------------------------------------------------------------- */

/** The ledger panel's props. */
export interface CommissionLedgerPanelProps {
  /** The agency the ledger belongs to. */
  agencyId: string;
  /** The records on the ledger. */
  records: CommissionLedgerRecord[];
}

/**
 * The commission ledger.
 *
 * Each row carries the actions that the commission's own state allows: a
 * calculated commission can be submitted, one awaiting approval can be
 * approved or refused, and one that has been paid can still be reversed.
 */
export function CommissionLedgerPanel({ agencyId, records }: CommissionLedgerPanelProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  async function run(
    commissionId: string,
    action: 'submit' | 'approve' | 'reject' | 'reverse',
  ): Promise<void> {
    setBusy(commissionId);
    setMessage(null);

    const result = await decideCommission(agencyId, commissionId, action);

    setBusy(null);

    if (!result.ok) {
      setMessage(result.error ?? 'The change could not be saved.');
      return;
    }

    router.refresh();
  }

  const columns: DataTableColumn<CommissionLedgerRecord>[] = [
    {
      key: 'beneficiary',
      header: 'Beneficiary',
      render: (row) => (
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold text-ink-900">
            {row.agentName ??
              row.partnerName ??
              row.beneficiaryLabel ??
              BENEFICIARY_LABELS[row.beneficiaryType] ??
              row.beneficiaryType}
          </span>
          <span className="text-[12px] text-ink-500">
            {BENEFICIARY_LABELS[row.beneficiaryType] ?? row.beneficiaryType}
          </span>
        </div>
      ),
      sortValue: (row) =>
        row.agentName ?? row.partnerName ?? BENEFICIARY_LABELS[row.beneficiaryType] ?? '',
      searchValue: (row) =>
        `${row.agentName ?? ''} ${row.partnerName ?? ''} ${row.beneficiaryLabel ?? ''} ${BENEFICIARY_LABELS[row.beneficiaryType] ?? ''}`,
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      render: (row) => formatCurrency(row.amount),
      sortValue: (row) => row.amount,
      exportValue: (row) => row.amount,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <CommissionStatusBadge status={row.status} />,
      sortValue: (row) => row.status,
      searchValue: (row) => STATUS_LABELS[row.status] ?? row.status,
    },
    {
      key: 'rule',
      header: 'Share',
      render: (row) =>
        row.share === undefined
          ? '—'
          : row.shareType === 'fixed'
            ? `${formatCurrency(row.share)} fixed`
            : `${row.share}%`,
      sortValue: (row) => row.share ?? 0,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          {row.status === 'calculated' ? (
            <Button
              size="sm"
              variant="outline"
              loading={busy === row.id}
              onClick={() => void run(row.id, 'submit')}
            >
              Submit for approval
            </Button>
          ) : null}

          {row.status === 'pending-approval' ? (
            <>
              <Button
                size="sm"
                loading={busy === row.id}
                onClick={() => void run(row.id, 'approve')}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={busy === row.id}
                onClick={() => void run(row.id, 'reject')}
              >
                Refuse
              </Button>
            </>
          ) : null}

          {row.status === 'reversed' ? (
            <span className="text-[12px] text-ink-400">{row.reversalReason ?? 'Reversed'}</span>
          ) : null}

          {row.status !== 'reversed' ? (
            <Button
              size="sm"
              variant="ghost"
              loading={busy === row.id}
              onClick={() => void run(row.id, 'reverse')}
            >
              Reverse
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  const filters: DataTableFilter<CommissionLedgerRecord>[] = [
    {
      key: 'status',
      label: 'Status',
      options: [
        { value: 'calculated', label: 'Calculated' },
        { value: 'pending-approval', label: 'Pending approval' },
        { value: 'approved', label: 'Approved' },
        { value: 'payable', label: 'Payable' },
        { value: 'settled', label: 'Settled' },
        { value: 'reversed', label: 'Reversed' },
      ],
      value: (row) => row.status,
    },
    {
      key: 'beneficiary',
      label: 'Beneficiary',
      options: [
        { value: 'platform', label: 'Platform' },
        { value: 'agency', label: 'Agency' },
        { value: 'lead-agent', label: 'Lead agent' },
        { value: 'co-agent', label: 'Co-agent' },
        { value: 'referral-partner', label: 'Referral partner' },
      ],
      value: (row) => row.beneficiaryType,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      {message ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          {message}
        </p>
      ) : null}

      <DataTable
        data={records}
        columns={columns}
        rowKey={(row) => row.id}
        filters={filters}
        exportName="commissions"
        searchPlaceholder="Search beneficiaries…"
        emptyTitle="No commissions yet"
        emptyDescription="A commission is worked out when a deal is completed."
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* A beneficiary's statement                                                     */
/* -------------------------------------------------------------------------- */

/**
 * A beneficiary's own financial statement.
 *
 * This is the view an agent, a co-agent or a referral partner sees: what
 * they have earned, what is still moving through approval, and what has
 * already been paid. The lines are gathered by beneficiary, so three deals
 * are one line rather than three.
 */
export function BeneficiaryStatementPanel({ statement }: { statement: BeneficiaryStatement }) {
  if (statement.statement.lines.length === 0) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="Nothing to show yet"
        description="Once a deal is completed, what this beneficiary has earned appears here."
        layout="page"
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="overflow-hidden rounded-xl border border-ink-200 bg-white">
        <table className="w-full border-collapse text-left">
          <thead className="bg-ink-50/80">
            <tr>
              <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                Beneficiary
              </th>
              <th className="px-5 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                Deals
              </th>
              <th className="px-5 py-3 text-right text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-100">
            {statement.statement.lines.map((line) => (
              <tr key={`${line.beneficiaryType}-${line.userId ?? line.partnerId ?? line.label}`}>
                <td className="px-5 py-4 text-[13px] font-semibold text-ink-900">{line.label}</td>
                <td className="px-5 py-4 text-[13px] text-ink-700">{line.count}</td>
                <td className="px-5 py-4 text-right text-[13px] font-semibold tabular-nums text-ink-900">
                  {formatCurrency(line.amount)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-ink-100 bg-ink-50/60">
            <tr>
              <td className="px-5 py-4 text-[13px] font-bold text-ink-900" colSpan={2}>
                Total
              </td>
              <td className="px-5 py-4 text-right text-[13px] font-bold tabular-nums text-ink-900">
                {formatCurrency(statement.statement.totalAmount)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <CommissionTotalsGrid totals={statement.totals} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Settlements                                                                  */
/* -------------------------------------------------------------------------- */

/** The settlements panel's props. */
export interface SettlementPanelProps {
  /** The agency the settlements belong to. */
  agencyId: string;
  /** The settlement statements. */
  settlements: SettlementRecord[];
}

/**
 * The settlement statements.
 *
 * A statement is built, then authorised, then paid. Only an authorised
 * statement can be paid against — that is the rule the whole commission
 * engine turns on — so the buttons are offered in that order and never
 * ahead of it.
 */
export function SettlementPanel({ agencyId, settlements }: SettlementPanelProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  async function run(settlement: SettlementRecord, action: 'authorize' | 'pay'): Promise<void> {
    setBusy(settlement.id);
    setMessage(null);

    const result = await runSettlementAction(agencyId, action, {
      settlementId: settlement.id,
      amount: settlement.totalAmount,
      method: 'bank-transfer',
    });

    setBusy(null);

    if (!result.ok) {
      setMessage(result.error ?? 'The change could not be saved.');
      return;
    }

    router.refresh();
  }

  if (settlements.length === 0) {
    return (
      <EmptyState
        icon={ShieldCheck}
        title="No settlements yet"
        description="A settlement statement is built from the commissions that are approved and ready to be paid."
        layout="page"
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {message ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-700">
          {message}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {settlements.map((settlement) => (
          <article
            key={settlement.id}
            className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-white p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h3 className="font-display text-h5 font-bold text-ink-900">
                  {settlement.label ??
                    BENEFICIARY_LABELS[settlement.beneficiaryType] ??
                    settlement.beneficiaryType}
                </h3>
                <p className="text-[12px] text-ink-500">
                  {settlement.lineItems.length} commission
                  {settlement.lineItems.length === 1 ? '' : 's'} ·{' '}
                  {new Date(settlement.periodStart).toLocaleDateString('en-UG')} –{' '}
                  {new Date(settlement.periodEnd).toLocaleDateString('en-UG')}
                </p>
              </div>

              <Badge
                size="sm"
                variant={
                  settlement.status === 'paid'
                    ? 'action'
                    : settlement.status === 'authorized'
                      ? 'warning'
                      : settlement.status === 'void'
                        ? 'danger'
                        : 'neutral'
                }
                dot
              >
                {settlement.status}
              </Badge>
            </div>

            <p className="font-display text-h3 font-bold tabular-nums text-ink-900">
              {formatCurrency(settlement.totalAmount)}
            </p>

            {settlement.authorizedAt ? (
              <p className="text-[12px] text-ink-500">
                Authorised {new Date(settlement.authorizedAt).toLocaleDateString('en-UG')}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {settlement.status === 'draft' ? (
                <Button
                  size="sm"
                  loading={busy === settlement.id}
                  onClick={() => void run(settlement, 'authorize')}
                >
                  Authorise
                </Button>
              ) : null}

              {settlement.status === 'authorized' ? (
                <Button
                  size="sm"
                  loading={busy === settlement.id}
                  onClick={() => void run(settlement, 'pay')}
                >
                  Mark as paid
                </Button>
              ) : null}

              {settlement.status === 'paid' ? (
                <span className="inline-flex items-center gap-1.5 text-[12px] text-green-700">
                  <CheckCircle2 className="size-4" aria-hidden />
                  Settled
                </span>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
