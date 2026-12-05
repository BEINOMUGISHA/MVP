'use client';

import { BadgeCheck, CircleAlert, CircleSlash, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { formatCurrency, formatDateTime } from '@webinfo-net/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import type {
  GatewayPayment,
  GatewayPendingRefund,
  GatewayProvider,
  GatewayReconciliation,
} from '@/lib/data/types';

/**
 * The administrator's reconciliation dashboard.
 *
 * The question this screen answers is simple: **do the platform's books and
 * the providers' books agree?**
 *
 * It shows three things:
 *
 *  - **which providers are running**, and whether each is taking real money or
 *    running in the sandbox. A provider in the sandbox is labelled, because a
 *    payment that moves no money must never look like one that does.
 *  - **every disagreement** between the two sets of books, and what it is.
 *  - **the settled payments nobody has signed off**, and the refunds that are
 *    still waiting for a person.
 */
export function ReconciliationDashboard({
  summary,
  payments,
  pendingRefunds,
}: {
  summary: GatewayReconciliation | null;
  payments: GatewayPayment[];
  pendingRefunds: GatewayPendingRefund[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  /** Sign a payment off. */
  const signOff = async (reference: string) => {
    setBusy(reference);
    setError(null);

    try {
      const response = await fetch('/api/payments/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reference }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The payment could not be signed off.');
        return;
      }

      router.refresh();
    } catch {
      setError('The payment could not be signed off. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  const providers = summary?.providers ?? [];
  const discrepancies = summary?.discrepancies ?? [];
  const totals = summary?.totals;

  const outstanding = payments.filter(
    (payment) => payment.status === 'succeeded' && !payment.reconciled,
  );

  return (
    <div className="flex flex-col gap-8">
      {error ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/5 p-3 text-[13px] text-danger"
        >
          <CircleSlash className="mt-px size-4 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {/* The providers                                                      */}
      {/* ---------------------------------------------------------------- */}
      <section aria-labelledby="providers" className="flex flex-col gap-4">
        <div>
          <h2 id="providers" className="font-display text-h5 font-bold text-ink-900">
            Payment providers
          </h2>
          <p className="text-[13px] text-ink-500">
            A provider takes real money only when its own credentials are configured. Everything
            else runs in the sandbox, where no money moves.
          </p>
        </div>

        {providers.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-[13px] text-ink-500">
              No payment providers are configured on this deployment.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {providers.map((provider) => (
              <ProviderCard key={provider.key} provider={provider} />
            ))}
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* The figures                                                        */}
      {/* ---------------------------------------------------------------- */}
      {totals ? (
        <section aria-labelledby="figures" className="flex flex-col gap-4">
          <div>
            <h2 id="figures" className="font-display text-h5 font-bold text-ink-900">
              The books
            </h2>
            <p className="text-[13px] text-ink-500">
              What the platform recorded, beside what the providers reported.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Figure
              label="Settled"
              value={formatCurrency(totals.settledAmount)}
              detail={`${totals.settledCount} payment${totals.settledCount === 1 ? '' : 's'} confirmed`}
            />
            <Figure
              label="Provider reported"
              value={formatCurrency(totals.settlementAmount)}
              detail={`${totals.settlementCount} line${totals.settlementCount === 1 ? '' : 's'} in the providers' books`}
            />
            <Figure
              label="Awaiting sign-off"
              value={String(outstanding.length)}
              detail="Settled, but nobody has checked it against the provider"
            />
            <Figure
              label="Disagreements"
              value={String(discrepancies.length)}
              detail={discrepancies.length === 0 ? 'The books agree' : 'Needs a person to look'}
              tone={discrepancies.length === 0 ? 'calm' : 'alarming'}
            />
          </div>
        </section>
      ) : null}

      {/* ---------------------------------------------------------------- */}
      {/* The disagreements                                                 */}
      {/* ---------------------------------------------------------------- */}
      <section aria-labelledby="discrepancies" className="flex flex-col gap-4">
        <div>
          <h2 id="discrepancies" className="font-display text-h5 font-bold text-ink-900">
            Disagreements
          </h2>
          <p className="text-[13px] text-ink-500">
            Every difference between what the platform recorded and what the provider reported.
          </p>
        </div>

        {discrepancies.length === 0 ? (
          <Card>
            <CardContent className="flex items-center gap-3 py-6">
              <ShieldCheck className="size-5 shrink-0 text-emerald-700" aria-hidden />
              <p className="text-[13px] text-ink-600">
                The two sets of books agree. Every payment the platform recorded as settled has a
                matching line in the provider&rsquo;s books.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Problem</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead className="text-right">Expected</TableHead>
                  <TableHead className="text-right">Reported</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {discrepancies.map((discrepancy) => (
                  <TableRow key={`${discrepancy.kind}-${discrepancy.reference}`}>
                    <TableCell className="font-mono text-[12px] text-ink-700">
                      {discrepancy.reference}
                    </TableCell>
                    <TableCell>
                      <Badge size="sm" variant="danger" dot>
                        {discrepancy.kind.replace(/-/g, ' ')}
                      </Badge>
                      <p className="mt-1 text-[12px] text-ink-500">{discrepancy.message}</p>
                    </TableCell>
                    <TableCell className="capitalize text-ink-600">
                      {discrepancy.provider}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink-700">
                      {discrepancy.expectedAmount === undefined
                        ? '—'
                        : formatCurrency(discrepancy.expectedAmount)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink-700">
                      {discrepancy.actualAmount === undefined
                        ? '—'
                        : formatCurrency(discrepancy.actualAmount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* The payments waiting to be signed off                             */}
      {/* ---------------------------------------------------------------- */}
      <section aria-labelledby="outstanding" className="flex flex-col gap-4">
        <div>
          <h2 id="outstanding" className="font-display text-h5 font-bold text-ink-900">
            Awaiting sign-off
          </h2>
          <p className="text-[13px] text-ink-500">
            Payments the provider confirmed and nobody has yet checked against its books.
          </p>
        </div>

        {outstanding.length === 0 ? (
          <Card>
            <CardContent className="py-6 text-center text-[13px] text-ink-500">
              Nothing is waiting. Every settled payment has been checked.
            </CardContent>
          </Card>
        ) : (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Settled</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {outstanding.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="font-mono text-[12px] text-ink-700">
                      {payment.reference}
                    </TableCell>
                    <TableCell className="text-ink-600">
                      {payment.purpose.replace(/-/g, ' ')}
                    </TableCell>
                    <TableCell className="capitalize text-ink-600">{payment.provider}</TableCell>
                    <TableCell className="whitespace-nowrap text-ink-600">
                      {formatDateTime(payment.settledAt)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={payment.status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-ink-900">
                      {formatCurrency(payment.amount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => signOff(payment.reference)}
                        loading={busy === payment.reference}
                      >
                        <BadgeCheck aria-hidden />
                        Sign off
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* The refunds waiting for a person                                  */}
      {/* ---------------------------------------------------------------- */}
      {pendingRefunds.length > 0 ? (
        <section aria-labelledby="refunds" className="flex flex-col gap-4">
          <div>
            <h2 id="refunds" className="font-display text-h5 font-bold text-ink-900">
              Refunds to complete
            </h2>
            <p className="text-[13px] text-ink-500">
              These refunds have been recorded but the money has not gone back yet. A provider that
              cannot return money itself leaves this for a person to finish.
            </p>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Payment</TableHead>
                  <TableHead>Refund reference</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pendingRefunds.map((refund) => (
                  <TableRow key={refund.id}>
                    <TableCell className="font-mono text-[12px] text-ink-700">
                      {refund.reference}
                    </TableCell>
                    <TableCell className="font-mono text-[12px] text-ink-700">
                      {refund.refundReference}
                    </TableCell>
                    <TableCell className="capitalize text-ink-600">{refund.provider}</TableCell>
                    <TableCell className="text-ink-600">{refund.reason ?? '—'}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-ink-900">
                      {formatCurrency(refund.amount)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </section>
      ) : null}
    </div>
  );
}

/**
 * One provider and how it is running.
 */
function ProviderCard({ provider }: { provider: GatewayProvider }) {
  const live = provider.mode === 'live';
  const disabled = provider.mode === 'disabled';

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-[15px]">{provider.label}</CardTitle>
          <Badge size="sm" variant={live ? 'soft' : disabled ? 'neutral' : 'warning'} dot>
            {provider.mode}
          </Badge>
        </div>
        <CardDescription className="text-[12px]">
          {provider.capabilities.methods.join(' · ')}
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-wrap gap-1.5">
          <Capability enabled={provider.capabilities.callbacks} label="Callbacks" />
          <Capability enabled={provider.capabilities.statusChecks} label="Status checks" />
          <Capability enabled={provider.capabilities.refunds} label="Refunds" />
          <Capability enabled={provider.capabilities.reversals} label="Reversals" />
        </ul>

        {provider.note ? (
          <p
            className={
              live
                ? 'text-[12px] text-ink-500'
                : 'flex items-start gap-1.5 rounded-lg bg-warning/10 p-2 text-[12px] text-warning-dark'
            }
          >
            {!live ? <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden /> : null}
            <span>{provider.note}</span>
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * One thing a provider can or cannot do.
 */
function Capability({ enabled, label }: { enabled: boolean; label: string }) {
  return (
    <li
      className={
        enabled
          ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800'
          : 'rounded-full bg-ink-100 px-2 py-0.5 text-[11px] font-semibold text-ink-500'
      }
    >
      {label}
      {!enabled ? ' — no' : ''}
    </li>
  );
}

/**
 * One figure.
 */
function Figure({
  label,
  value,
  detail,
  tone = 'calm',
}: {
  label: string;
  value: string;
  detail: string;
  tone?: 'calm' | 'alarming';
}) {
  return (
    <Card>
      <CardContent className="py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">
          {label}
        </p>
        <p
          className={
            tone === 'alarming'
              ? 'mt-1 font-display text-h4 font-bold text-danger'
              : 'mt-1 font-display text-h4 font-bold text-ink-900'
          }
        >
          {value}
        </p>
        <p className="mt-1 text-[12px] text-ink-500">{detail}</p>
      </CardContent>
    </Card>
  );
}

/**
 * The state of a payment, as a badge.
 */
function StatusBadge({ status }: { status: string }) {
  const variant =
    status === 'succeeded'
      ? 'soft'
      : status === 'failed' || status === 'reversed'
        ? 'danger'
        : status === 'refunded' || status === 'partially-refunded'
          ? 'warning'
          : 'info';

  return (
    <Badge size="sm" variant={variant} dot>
      {status.replace(/-/g, ' ')}
    </Badge>
  );
}
