'use client';

import { FileText, Handshake, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { formatDate, formatDateTime, formatRelativeTime } from '@webinfo-net/shared';

import { DataTable, type DataTableColumn } from '@/components/dashboard/data-table';
import { StatusBadge } from '@/components/dashboard/status-badge';
import { InAppPayment } from '@/components/payments/in-app-payment';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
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
import {
  acceptOffer,
  cancelTransaction,
  completeTransaction,
  declineSignature,
  generateAgreement,
  recordPayment,
  requestSignature,
  schedulePayment,
  sendAgreement,
  signAgreement,
} from '@/lib/data/transaction-client';
import type {
  AgreementDocumentRecord,
  AgreementRecord,
  AgreementSignatureRecord,
  NegotiationEvent,
  NegotiationOffer,
  NegotiationThread,
  TransactionPaymentRecord,
  TransactionRecord,
  TransactionStage,
} from '@/lib/data/types';
import { formatCount, presentStatus } from '@/lib/dashboard';

/**
 * The deal screens.
 *
 * A deal is a negotiation that turned into a contract, and then into money
 * owed. These panels show those three things in the order they happen, and
 * offer only the action the deal's own state allows — a button that the
 * backend would refuse is a button that should not be there.
 *
 * Every action goes through the server, which holds the session cookie, and
 * then refreshes the page so that what is on screen is what the backend now
 * holds. Nothing is updated optimistically: the backend's answer is the truth.
 */

/* -------------------------------------------------------------------------- */
/* Presentation helpers                                                         */
/* -------------------------------------------------------------------------- */

/** The wording for each stage a deal can be at. */
const STAGE_LABEL: Record<TransactionStage, string> = {
  negotiating: 'Negotiating',
  agreed: 'Agreed',
  documenting: 'Documenting',
  signing: 'Signing',
  'awaiting-payment': 'Awaiting payment',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

/**
 * The badge a stage is drawn in.
 *
 * A finished deal is calm, a cancelled one is alarming, and a deal waiting on
 * money is warm — the reader should be able to sort a pipeline by eye.
 */
const STAGE_VARIANT: Record<TransactionStage, BadgeProps['variant']> = {
  negotiating: 'neutral',
  agreed: 'outline',
  documenting: 'outline',
  signing: 'outline',
  'awaiting-payment': 'gold',
  completed: 'soft',
  cancelled: 'danger',
};

/** The wording for the agreement and signature statuses the backend uses. */
const AGREEMENT_STATUS_LABEL: Record<string, string> = {
  draft: 'Draft',
  sent: 'Sent',
  signed: 'Signed',
  executed: 'Executed',
  void: 'Void',
  'not-required': 'No signature needed',
  'awaiting-signatures': 'Awaiting signatures',
  'partially-signed': 'Partly signed',
  pending: 'Waiting',
  declined: 'Declined',
};

/** The parties who can be asked to sign, for the kind of deal being done. */
const PARTIES_BY_KIND = {
  rental: [
    { value: 'landlord', label: 'Landlord' },
    { value: 'tenant', label: 'Tenant' },
    { value: 'agent', label: 'Agent' },
  ],
  purchase: [
    { value: 'seller', label: 'Seller' },
    { value: 'buyer', label: 'Buyer' },
    { value: 'agent', label: 'Agent' },
  ],
} as const;

/** An amount with the currency it is in. */
function money(amount: number, currency: string): string {
  return `${formatCount(amount)} ${currency}`;
}

/**
 * A small status label, worded the same way wherever it appears.
 *
 * The shared wording is used for the statuses it knows; the agreement's own
 * vocabulary is used for the ones it does not.
 */
function StatusPill({ status }: { status: string }) {
  const known = presentStatus(status);
  const label = AGREEMENT_STATUS_LABEL[status] ?? known.label;
  const tone = status === 'signed' || status === 'executed' ? 'success' : known.tone;

  return <StatusBadge status={status} label={label} tone={tone} />;
}

/**
 * The stage a deal is at.
 *
 * The same badge is used in the pipeline table and on the deal's own page, so
 * a deal reads the same wherever it is seen.
 */
export function TransactionStageBadge({ stage }: { stage: TransactionStage }) {
  return (
    <Badge variant={STAGE_VARIANT[stage]} size="sm" dot>
      {STAGE_LABEL[stage]}
    </Badge>
  );
}

/* -------------------------------------------------------------------------- */
/* The pipeline                                                                 */
/* -------------------------------------------------------------------------- */

/** The pipeline table's props. */
export interface TransactionsPanelProps {
  /** The agency's deals. */
  transactions: TransactionRecord[];
}

/**
 * The agency's deals.
 *
 * Every column searches, sorts and exports, so a manager can find the one
 * deal they were asked about without asking anybody to filter it for them.
 */
export function TransactionsPanel({ transactions }: TransactionsPanelProps) {
  const columns: DataTableColumn<TransactionRecord>[] = [
    {
      key: 'title',
      header: 'Deal',
      sortValue: (row) => row.propertyTitle ?? row.title,
      searchValue: (row) => `${row.title} ${row.propertyTitle ?? ''} ${row.reference ?? ''}`,
      exportValue: (row) => row.propertyTitle ?? row.title,
      render: (row) => (
        <span className="min-w-0">
          <Link
            href={`/dashboard/transactions/${row.id}`}
            className="block truncate font-semibold text-ink-900 hover:text-emerald-700"
          >
            {row.propertyTitle ?? row.title}
          </Link>
          <span className="block truncate text-[12px] text-ink-500">
            {row.reference
              ? `Reference ${row.reference}`
              : row.kind === 'rental'
                ? 'Rental'
                : 'Sale'}
          </span>
        </span>
      ),
    },
    {
      key: 'kind',
      header: 'Kind',
      sortValue: (row) => row.kind,
      searchValue: (row) => row.kind,
      exportValue: (row) => row.kind,
      render: (row) => (
        <Badge variant="neutral" size="sm">
          {row.kind === 'rental' ? 'Rental' : 'Sale'}
        </Badge>
      ),
    },
    {
      key: 'stage',
      header: 'Stage',
      sortValue: (row) => row.stage,
      searchValue: (row) => STAGE_LABEL[row.stage],
      exportValue: (row) => STAGE_LABEL[row.stage],
      render: (row) => <TransactionStageBadge stage={row.stage} />,
    },
    {
      key: 'value',
      header: 'Deal value',
      numeric: true,
      sortValue: (row) => row.dealValue,
      exportValue: (row) => row.dealValue,
      render: (row) => (
        <span className="font-semibold text-ink-900">{money(row.dealValue, row.currency)}</span>
      ),
    },
    {
      key: 'agent',
      header: 'Lead agent',
      sortValue: (row) => row.leadAgentId ?? '',
      searchValue: (row) => row.leadAgentId ?? '',
      exportValue: (row) => row.leadAgentId ?? 'Unassigned',
      render: (row) =>
        row.leadAgentId ? (
          <Link
            href={`/dashboard/agents/${row.leadAgentId}`}
            className="font-medium text-emerald-700 hover:text-emerald-900"
          >
            View profile
          </Link>
        ) : (
          <span className="text-ink-400">Unassigned</span>
        ),
    },
    {
      key: 'updated',
      header: 'Updated',
      sortValue: (row) => row.updatedAt,
      exportValue: (row) => formatDate(row.updatedAt),
      render: (row) => (
        <span className="text-[12px] text-ink-500">{formatRelativeTime(row.updatedAt)}</span>
      ),
    },
  ];

  return (
    <DataTable
      data={transactions}
      columns={columns}
      rowKey={(row) => row.id}
      exportName="transactions"
      searchPlaceholder="Search deals…"
      emptyTitle="No deals yet"
      emptyDescription="Deals your agency has agreed will appear here."
      filters={[
        {
          key: 'stage',
          label: 'Stage',
          options: [
            { value: 'negotiating', label: 'Negotiating' },
            { value: 'agreed', label: 'Agreed' },
            { value: 'documenting', label: 'Documenting' },
            { value: 'signing', label: 'Signing' },
            { value: 'awaiting-payment', label: 'Awaiting payment' },
            { value: 'completed', label: 'Completed' },
            { value: 'cancelled', label: 'Cancelled' },
          ],
          value: (row) => row.stage,
        },
        {
          key: 'kind',
          label: 'Kind',
          options: [
            { value: 'rental', label: 'Rental' },
            { value: 'purchase', label: 'Sale' },
          ],
          value: (row) => row.kind,
        },
      ]}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* The negotiation                                                              */
/* -------------------------------------------------------------------------- */

/** The negotiation panel's props. */
export interface NegotiationPanelProps {
  /** The negotiation the deal came out of. */
  thread?: NegotiationThread | null;
  /** The offers, oldest first. */
  offers: NegotiationOffer[];
  /** The negotiation's history. */
  events: NegotiationEvent[];
}

/**
 * The negotiation behind the deal.
 *
 * The offers are shown in the order they were made, because the order is the
 * story: what was asked, what was offered back, what was agreed. The history
 * underneath it is the same story in the backend's own words.
 */
export function NegotiationPanel({ thread, offers, events }: NegotiationPanelProps) {
  if (!thread) {
    return (
      <EmptyState
        icon={Handshake}
        title="No negotiation on this deal"
        description="This deal was not opened through an offer, so there is nothing to show here."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-[13px] font-semibold text-ink-900">
          Offers
          <span className="ml-2 font-normal text-ink-500">{offers.length}</span>
        </h3>

        {offers.length === 0 ? (
          <p className="text-[13px] text-ink-500">No offers were made on this negotiation.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {offers.map((offer) => (
              <li
                key={offer.id}
                className="flex flex-col gap-2 rounded-xl border border-ink-100 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-display text-h5 font-bold text-ink-900">
                    {money(offer.amount, offer.currency)}
                  </span>
                  <StatusPill status={offer.status} />
                </div>

                <p className="text-[12px] text-ink-500">
                  {offer.offeredBy} · {formatRelativeTime(offer.createdAt)}
                  {offer.paymentPeriod ? ` · ${offer.paymentPeriod}` : ''}
                  {offer.termMonths ? ` · ${offer.termMonths} months` : ''}
                </p>

                {offer.conditions ? (
                  <p className="text-[13px] text-ink-700">{offer.conditions}</p>
                ) : null}

                {offer.rejectionReason ? (
                  <p className="text-[13px] text-danger">{offer.rejectionReason}</p>
                ) : null}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-[13px] font-semibold text-ink-900">
          History
          <span className="ml-2 font-normal text-ink-500">{events.length}</span>
        </h3>

        {events.length === 0 ? (
          <p className="text-[13px] text-ink-500">Nothing has happened on this negotiation yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {events.map((event) => (
              <li key={event.id} className="flex flex-col gap-1 border-l-2 border-ink-100 pl-4">
                <p className="text-[13px] font-medium text-ink-900">
                  {presentStatus(event.type).label}
                  {event.amount !== undefined && event.currency
                    ? ` — ${money(event.amount, event.currency)}`
                    : ''}
                </p>
                <p className="text-[12px] text-ink-500">
                  {event.actorName ?? 'Someone'} · {formatDateTime(event.createdAt)}
                </p>
                {event.note ? <p className="text-[13px] text-ink-700">{event.note}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* The agreement                                                                */
/* -------------------------------------------------------------------------- */

/** The agreement panel's props. */
export interface AgreementPanelProps {
  /** The agency the agreement belongs to. */
  agencyId: string;
  /** The deal the agreement is for. */
  transactionId: string;
  /** The agreement itself. */
  agreement?: AgreementRecord | null;
  /** The documents attached to it. */
  documents: AgreementDocumentRecord[];
  /** The signatures it is waiting on. */
  signatures: AgreementSignatureRecord[];
}

/**
 * The agreement, its documents and its signatures.
 *
 * The signatures carry their own actions: a waiting signature can be given
 * or refused from here, because an agreement nobody can act on is a dead end.
 */
export function AgreementPanel({
  agencyId,
  transactionId,
  agreement,
  documents,
  signatures,
}: AgreementPanelProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  async function run(
    key: string,
    action: () => Promise<{ ok: boolean; error?: string }>,
  ): Promise<void> {
    setBusy(key);
    setMessage(null);

    const result = await action();

    setBusy(null);

    if (!result.ok) {
      setMessage(result.error ?? 'The change could not be saved.');
      return;
    }

    router.refresh();
  }

  if (!agreement) {
    return (
      <EmptyState
        icon={FileText}
        title="No agreement yet"
        description="The paperwork for this deal has not been written yet."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {message ? (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger">
          {message}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-ink-900">{agreement.title}</h3>
          <StatusPill status={agreement.status} />
        </div>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
          {agreement.terms?.map((term) => (
            <div key={term.label} className="flex flex-col gap-0.5">
              <dt className="text-[12px] text-ink-500">{term.label}</dt>
              <dd className="text-[13px] font-medium text-ink-900">{term.value}</dd>
            </div>
          ))}
          <div className="flex flex-col gap-0.5">
            <dt className="text-[12px] text-ink-500">Type</dt>
            <dd className="text-[13px] font-medium text-ink-900">{agreement.type}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-[12px] text-ink-500">Amount</dt>
            <dd className="text-[13px] font-medium text-ink-900">
              {money(agreement.propertyAmount ?? 0, agreement.currency)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-[12px] text-ink-500">Expires</dt>
            <dd className="text-[13px] font-medium text-ink-900">
              {formatDate(agreement.expiresAt)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-[12px] text-ink-500">Signatures</dt>
            <dd className="text-[13px] font-medium text-ink-900">
              {agreement.signatureStatus
                ? (AGREEMENT_STATUS_LABEL[agreement.signatureStatus] ?? agreement.signatureStatus)
                : '—'}
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-[13px] font-semibold text-ink-900">
          Documents
          <span className="ml-2 font-normal text-ink-500">{documents.length}</span>
        </h3>

        {documents.length === 0 ? (
          <p className="text-[13px] text-ink-500">No document is attached to this agreement.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-ink-100">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {documents.map((document) => (
                  <TableRow key={document.id}>
                    <TableCell className="font-medium text-ink-900">{document.name}</TableCell>
                    <TableCell className="text-ink-700">{document.kind}</TableCell>
                    <TableCellNumber>{document.version}</TableCellNumber>
                    <TableCell>
                      <StatusPill status={document.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-[13px] font-semibold text-ink-900">
          Signatures
          <span className="ml-2 font-normal text-ink-500">{signatures.length}</span>
        </h3>

        {signatures.length === 0 ? (
          <p className="text-[13px] text-ink-500">Nobody has been asked to sign this agreement.</p>
        ) : (
          <div className="overflow-hidden rounded-xl border border-ink-100">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Party</TableHead>
                  <TableHead>Signer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Signed</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {signatures.map((signature) => (
                  <TableRow key={signature.id}>
                    <TableCell className="text-ink-700">{signature.party}</TableCell>
                    <TableCell className="font-medium text-ink-900">
                      {signature.signerName}
                    </TableCell>
                    <TableCell>
                      <StatusPill status={signature.status} />
                    </TableCell>
                    <TableCell className="text-ink-700">{formatDate(signature.signedAt)}</TableCell>
                    <TableCell>
                      {signature.status === 'pending' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            loading={busy === `sign-${signature.id}`}
                            onClick={() =>
                              void run(`sign-${signature.id}`, () =>
                                signAgreement(agencyId, transactionId, agreement.id, {
                                  signatureId: signature.id,
                                  signerName: signature.signerName,
                                }),
                              )
                            }
                          >
                            Mark signed
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busy === `decline-${signature.id}`}
                            onClick={() =>
                              void run(`decline-${signature.id}`, () =>
                                declineSignature(agencyId, transactionId, agreement.id, {
                                  signatureId: signature.id,
                                }),
                              )
                            }
                          >
                            Decline
                          </Button>
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* The money                                                                    */
/* -------------------------------------------------------------------------- */

/** The payments panel's props. */
export interface DealPaymentsPanelProps {
  /** The agency the deal belongs to. */
  agencyId: string;
  /** The deal the payments are on. */
  transactionId: string;
  /** The payments on the deal. */
  payments: TransactionPaymentRecord[];
}

/**
 * The payments on a deal.
 *
 * A payment that has not been received cannot be recorded by typing a number
 * in, because a number an agent typed in is a number nobody can check. So the
 * agency takes the money through the app first: it starts a payment, the
 * customer follows the instruction on their own phone, the provider confirms
 * it, and only then is the payment recorded against the deal.
 *
 * The amount is offered as the balance first, because that is what is nearly
 * always received.
 */
export function DealPaymentsPanel({ agencyId, transactionId, payments }: DealPaymentsPanelProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [amount, setAmount] = React.useState('');

  const outstanding = payments.reduce(
    (total, payment) => total + Math.max(0, payment.amount - payment.amountPaid),
    0,
  );

  /**
   * Record the payment, now that the provider has confirmed the money.
   *
   * The reference is the gateway's own, and the backend checks it against the
   * gateway's record: the payment has to exist, it has to have settled, it
   * has to be for this agency, for this amount and by this method.
   */
  async function record(
    payment: TransactionPaymentRecord,
    settled: { reference: string; method: string },
  ): Promise<void> {
    const value = Number(amount);

    setBusy(payment.id);
    setMessage(null);

    const result = await recordPayment(agencyId, transactionId, payment.id, {
      amount: value,
      method: settled.method,
      paymentReference: settled.reference,
    });

    setBusy(null);

    if (!result.ok) {
      setMessage(result.error ?? 'The payment could not be recorded.');
      return;
    }

    setEditing(null);
    setAmount('');
    router.refresh();
  }

  if (payments.length === 0) {
    return (
      <EmptyState
        icon={Wallet}
        title="Nothing is scheduled"
        description="The deposit, the instalments and the final payment are listed here once they are scheduled."
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {message ? (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger">
          {message}
        </p>
      ) : null}

      {busy ? <p className="text-[13px] text-ink-500">Recording the payment…</p> : null}

      <div className="overflow-hidden rounded-xl border border-ink-100">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kind</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Paid</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {payments.map((payment) => (
              <TableRow key={payment.id}>
                <TableCell className="font-medium text-ink-900">
                  {payment.kind.replace(/-/g, ' ')}
                </TableCell>
                <TableCellNumber>{money(payment.amount, payment.currency)}</TableCellNumber>
                <TableCellNumber>{money(payment.amountPaid, payment.currency)}</TableCellNumber>
                <TableCell>
                  <StatusPill status={payment.status} />
                </TableCell>
                <TableCell className="text-ink-700">{formatDate(payment.dueDate)}</TableCell>
                <TableCell>
                  {payment.status !== 'paid' && payment.status !== 'refunded' ? (
                    <div className="flex flex-col gap-2">
                      {editing === payment.id ? (
                        <div className="flex flex-col gap-2">
                          <Input
                            type="number"
                            min={0}
                            step={1}
                            value={amount}
                            onChange={(event) => setAmount(event.target.value)}
                            placeholder={String(payment.amount - payment.amountPaid)}
                            aria-label="Amount received"
                          />
                          {Number(amount) > 0 ? (
                            <InAppPayment
                              purpose="authorized-transaction"
                              agencyId={agencyId}
                              amount={Number(amount)}
                              relatedId={payment.id}
                              currency={payment.currency}
                              label={`Take ${money(Number(amount), payment.currency)}`}
                              onSettled={(settled) =>
                                void record(payment, {
                                  reference: settled.reference,
                                  method: settled.method,
                                })
                              }
                            />
                          ) : (
                            <p className="text-[12px] text-ink-500">
                              Enter the amount that was received to continue.
                            </p>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditing(null);
                              setAmount('');
                              setMessage(null);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditing(payment.id);
                            setAmount(String(payment.amount - payment.amountPaid));
                            setMessage(null);
                          }}
                        >
                          Record payment
                        </Button>
                      )}
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <p className="text-[13px] text-ink-500">
        {outstanding > 0
          ? `${money(outstanding, payments[0]?.currency ?? 'UGX')} is still outstanding.`
          : 'Everything scheduled on this deal has been received.'}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* What can be done next                                                        */
/* -------------------------------------------------------------------------- */

/** The deal actions panel's props. */
export interface CompleteDealPanelProps {
  /** The agency the deal belongs to. */
  agencyId: string;
  /** The deal itself. */
  transaction: TransactionRecord;
  /** The negotiation the deal came out of. */
  thread?: NegotiationThread | null;
  /** The offers made on the deal. */
  offers: NegotiationOffer[];
  /** The agreement, when there is one. */
  agreement?: AgreementRecord | null;
  /** The documents on the agreement. */
  documents: AgreementDocumentRecord[];
  /** The signatures on the agreement. */
  signatures: AgreementSignatureRecord[];
  /** The payments on the deal. */
  payments: TransactionPaymentRecord[];
}

/**
 * What can be done to this deal next.
 *
 * Only the moves the deal's own state allows are offered. The backend would
 * refuse the others anyway, with a message that reads like a complaint; it is
 * better not to ask.
 */
export function CompleteDealPanel({
  agencyId,
  transaction,
  thread,
  offers,
  agreement,
  documents,
  signatures,
  payments,
}: CompleteDealPanelProps) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);
  const [asking, setAsking] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const [party, setParty] = React.useState<string>(PARTIES_BY_KIND[transaction.kind][0].value);
  const [signerName, setSignerName] = React.useState('');
  const [reason, setReason] = React.useState('');

  const stage = transaction.stage;
  const closed = stage === 'completed' || stage === 'cancelled';

  const openOffer = offers.find(
    (offer) => offer.status === 'submitted' || offer.status === 'draft',
  );
  const acceptedOffer = thread?.acceptedOfferId
    ? offers.find((offer) => offer.id === thread.acceptedOfferId)
    : offers.find((offer) => offer.status === 'accepted');

  const draftDocument = documents.find((document) => document.status === 'draft');
  const pendingSignature = signatures.find((signature) => signature.status === 'pending');
  const finalPayment = payments.find(
    (payment) => payment.kind === 'final-payment' || payment.kind === 'balance',
  );
  const agreementSigned = agreement?.status === 'signed' || agreement?.status === 'executed';
  const agreementClosed =
    agreementSigned || agreement?.status === 'void' || agreement?.status === 'executed';
  const allPaid = payments.length > 0 && payments.every((payment) => payment.status === 'paid');

  const agreementTitle = `${
    transaction.kind === 'rental' ? 'Tenancy' : 'Sale'
  } agreement — ${transaction.propertyTitle ?? transaction.title}`;

  async function run(
    key: string,
    action: () => Promise<{ ok: boolean; error?: string }>,
  ): Promise<void> {
    setBusy(key);
    setMessage(null);

    const result = await action();

    setBusy(null);

    if (!result.ok) {
      setMessage(result.error ?? 'The change could not be saved.');
      return;
    }

    router.refresh();
  }

  if (closed) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[13px] text-ink-500">
          {stage === 'completed'
            ? `This deal was completed on ${formatDate(transaction.completedAt)}.`
            : `This deal was cancelled on ${formatDate(transaction.cancelledAt)}.`}
        </p>
        {transaction.cancellationReason ? (
          <p className="text-[13px] text-ink-700">{transaction.cancellationReason}</p>
        ) : null}
      </div>
    );
  }

  const canAccept = Boolean(openOffer);
  const canGenerate = !agreement && Boolean(acceptedOffer);
  const canSend = Boolean(agreement && draftDocument && !agreementClosed);
  const canRequestSignature = Boolean(agreement && !agreementClosed && !pendingSignature);
  const canScheduleFinalPayment = !finalPayment;
  const canComplete = Boolean(agreementSigned && allPaid);

  return (
    <div className="flex flex-col gap-4">
      {message ? (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger">
          {message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {canAccept && openOffer ? (
          <Button
            size="sm"
            loading={busy === 'accept'}
            onClick={() => void run('accept', () => acceptOffer(agencyId, openOffer.id))}
          >
            Accept offer
          </Button>
        ) : null}

        {canGenerate && acceptedOffer ? (
          <Button
            size="sm"
            loading={busy === 'generate'}
            onClick={() =>
              void run('generate', () =>
                generateAgreement(agencyId, transaction.id, acceptedOffer.id, {
                  title: agreementTitle,
                }),
              )
            }
          >
            Generate the agreement
          </Button>
        ) : null}

        {canSend && agreement && draftDocument ? (
          <Button
            size="sm"
            variant="outline"
            loading={busy === 'send'}
            onClick={() =>
              void run('send', () =>
                sendAgreement(agencyId, transaction.id, agreement.id, draftDocument.id),
              )
            }
          >
            Send the agreement
          </Button>
        ) : null}

        {canRequestSignature && agreement ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setAsking((was) => !was);
              setCancelling(false);
              setMessage(null);
            }}
          >
            Ask for a signature
          </Button>
        ) : null}

        {canScheduleFinalPayment ? (
          <Button
            size="sm"
            variant="outline"
            loading={busy === 'schedule'}
            onClick={() =>
              void run('schedule', () =>
                schedulePayment(agencyId, transaction.id, {
                  kind: 'final-payment',
                  amount: transaction.dealValue,
                  currency: transaction.currency,
                }),
              )
            }
          >
            Schedule the final payment
          </Button>
        ) : null}

        {canComplete ? (
          <Button
            size="sm"
            loading={busy === 'complete'}
            onClick={() =>
              void run('complete', () => completeTransaction(agencyId, transaction.id))
            }
          >
            Complete the deal
          </Button>
        ) : null}

        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setReason('');
            setCancelling((was) => !was);
            setAsking(false);
            setMessage(null);
          }}
        >
          Cancel the deal
        </Button>
      </div>

      {asking && canRequestSignature && agreement ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-ink-50/60 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-1.5">
              <label htmlFor="signature-party" className="text-[12px] font-medium text-ink-700">
                Who is signing
              </label>
              <Select
                id="signature-party"
                value={party}
                onChange={(event) => setParty(event.target.value)}
                options={PARTIES_BY_KIND[transaction.kind].map((option) => ({
                  value: option.value,
                  label: option.label,
                }))}
              />
            </div>

            <div className="flex flex-1 flex-col gap-1.5">
              <label htmlFor="signature-name" className="text-[12px] font-medium text-ink-700">
                Their name
              </label>
              <Input
                id="signature-name"
                value={signerName}
                onChange={(event) => setSignerName(event.target.value)}
                placeholder="Full name"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              loading={busy === 'request-signature'}
              onClick={() =>
                void run('request-signature', () =>
                  requestSignature(agencyId, transaction.id, agreement.id, {
                    party,
                    signerName: signerName.trim(),
                  }),
                )
              }
            >
              Ask them to sign
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {cancelling ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-ink-50/60 p-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cancel-reason" className="text-[12px] font-medium text-ink-700">
              Why is the deal being cancelled
            </label>
            <Input
              id="cancel-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="The buyer went with another agency"
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="danger"
              loading={busy === 'cancel'}
              onClick={() =>
                void run('cancel', () =>
                  cancelTransaction(agencyId, transaction.id, reason.trim() || 'Cancelled.'),
                )
              }
            >
              Cancel the deal
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCancelling(false)}>
              Keep the deal
            </Button>
          </div>
        </div>
      ) : null}

      {!canComplete ? (
        <p className="text-[13px] text-ink-500">
          {!agreementSigned
            ? 'The deal cannot be completed until the agreement has been signed.'
            : payments.length === 0
              ? 'The deal cannot be completed until its payments have been scheduled and received.'
              : 'The deal cannot be completed until every payment has been received.'}
        </p>
      ) : null}
    </div>
  );
}
