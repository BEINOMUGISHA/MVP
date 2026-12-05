import { CalendarClock, Clock, CreditCard, History, Ticket, Wallet } from 'lucide-react';

import { formatDate, formatDateTime } from '@webinfo-net/shared';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { CreditReason, PassStatus, PassWallet, WalletPass } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * The customer's wallet.
 *
 * A customer who has bought a pass has one question: *how many viewings can I
 * still make?* The answer is four numbers, and they add up:
 *
 * ```
 *   total = available + reserved + consumed
 * ```
 *
 * - **available** — what they may spend right now;
 * - **reserved** — what is spoken for by a viewing that is still to come;
 * - **consumed** — what has been spent on viewings that happened.
 *
 * So the wallet leads with the four numbers, and everything else — the passes,
 * the bookings, the transaction history — explains how they got that way.
 *
 * The wallet is a *read* surface. Nothing here changes a balance: the credits
 * move only when a booking is made, a viewing happens or a cancellation is
 * accepted, and every one of those movements is on the ledger underneath.
 */

/** The label shown for each kind of credit movement. */
const REASON_LABEL: Record<CreditReason, string> = {
  issue: 'Credits added',
  reserve: 'Reserved for a viewing',
  release: 'Credit returned',
  consume: 'Viewing completed',
  refund: 'Pass refunded',
  expire: 'Credits expired',
  adjustment: 'Adjustment',
};

/** The badge variant used for each kind of credit movement. */
const REASON_VARIANT: Record<CreditReason, 'soft' | 'info' | 'gold' | 'danger' | 'neutral'> = {
  issue: 'soft',
  reserve: 'info',
  release: 'neutral',
  consume: 'gold',
  refund: 'danger',
  expire: 'danger',
  adjustment: 'neutral',
};

/** The badge variant used for each pass status. */
const STATUS_VARIANT: Record<PassStatus, 'soft' | 'gold' | 'danger' | 'neutral'> = {
  active: 'soft',
  exhausted: 'gold',
  expired: 'danger',
  revoked: 'danger',
};

/** A readable label for a pass status. */
const STATUS_LABEL: Record<PassStatus, string> = {
  active: 'Active',
  exhausted: 'Fully used',
  expired: 'Expired',
  revoked: 'Refunded',
};

/**
 * One figure in the credit block.
 */
function CreditFigure({
  label,
  value,
  tone,
  hint,
}: {
  label: string;
  value: number;
  tone: 'default' | 'muted' | 'gold';
  hint: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span
        className={cn(
          'font-display text-3xl font-bold tabular-nums leading-none',
          tone === 'default' && 'text-white',
          tone === 'muted' && 'text-white/70',
          tone === 'gold' && 'text-gold-400',
        )}
      >
        {value}
      </span>
      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-white/50">
        {label}
      </span>
      <span className="text-[11px] leading-tight text-white/40">{hint}</span>
    </div>
  );
}

/**
 * The credit block — the four numbers, and how they divide up.
 */
function CreditBlock({ wallet }: { wallet: PassWallet }) {
  const total = Math.max(wallet.totalCredits, 1);
  const availableShare = (wallet.availableCredits / total) * 100;
  const reservedShare = (wallet.reservedCredits / total) * 100;
  const consumedShare = (wallet.consumedCredits / total) * 100;

  return (
    <section
      aria-labelledby="wallet-credits"
      className="overflow-hidden rounded-2xl bg-emerald-950 text-white shadow-sm"
    >
      <div className="flex flex-col gap-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-white/10">
              <Wallet className="size-4 text-gold-400" aria-hidden />
            </span>
            <div>
              <h2
                id="wallet-credits"
                className="font-display text-h5 font-bold tracking-[-0.014em] text-white"
              >
                Viewing credits
              </h2>
              <p className="text-[12px] text-white/50">
                One credit authorises one viewing.
              </p>
            </div>
          </div>

          {wallet.status === 'active' ? (
            <Badge variant="gold" size="sm" dot>
              Pass active
            </Badge>
          ) : wallet.status === 'spent' ? (
            <Badge variant="neutral" size="sm" dot>
              Fully used
            </Badge>
          ) : (
            <Badge variant="neutral" size="sm" dot>
              No passes
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
          <CreditFigure
            label="Total"
            value={wallet.totalCredits}
            tone="default"
            hint="Every credit you bought"
          />
          <CreditFigure
            label="Available"
            value={wallet.availableCredits}
            tone="gold"
            hint="Ready to book now"
          />
          <CreditFigure
            label="Reserved"
            value={wallet.reservedCredits}
            tone="muted"
            hint="Held for a booked viewing"
          />
          <CreditFigure
            label="Consumed"
            value={wallet.consumedCredits}
            tone="muted"
            hint="Spent on completed viewings"
          />
        </div>

        {/* How the credits divide up. */}
        <div>
          <div
            className="flex h-2 overflow-hidden rounded-full bg-white/10"
            role="img"
            aria-label={`${wallet.availableCredits} available, ${wallet.reservedCredits} reserved and ${wallet.consumedCredits} consumed`}
          >
            <span
              className="block h-full bg-gold-400"
              style={{ width: `${availableShare}%` }}
            />
            <span
              className="block h-full bg-emerald-400"
              style={{ width: `${reservedShare}%` }}
            />
            <span
              className="block h-full bg-white/25"
              style={{ width: `${consumedShare}%` }}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] text-white/60">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-gold-400" aria-hidden />
              Available
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-emerald-400" aria-hidden />
              Reserved
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-white/25" aria-hidden />
              Consumed
            </span>
          </div>
        </div>

        {wallet.expiresAt ? (
          <p className="flex items-center gap-2 border-t border-white/10 pt-4 text-[12px] text-white/60">
            <CalendarClock className="size-4 shrink-0 text-gold-400" aria-hidden />
            Your earliest pass expires on{' '}
            <span className="font-semibold text-white/90">{formatDate(wallet.expiresAt)}</span>.
          </p>
        ) : null}
      </div>
    </section>
  );
}

/**
 * One pass, with its own balance and its own terms.
 */
function PassCard({ pass }: { pass: WalletPass }) {
  return (
    <Card className="h-full">
      <CardHeader
        eyebrow={
          pass.promoLabel ? (
            <span className="text-gold-600">{pass.promoLabel}</span>
          ) : undefined
        }
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>{pass.packageName}</CardTitle>
            <CardDescription className="mt-1">
              {pass.creditsTotal} credit{pass.creditsTotal === 1 ? '' : 's'} · valid for{' '}
              {Math.max(0, Math.round((pass.expiresAt - pass.issuedAt) / 86_400_000))} days
            </CardDescription>
          </div>
          <Badge variant={STATUS_VARIANT[pass.effectiveStatus]} size="sm" dot>
            {STATUS_LABEL[pass.effectiveStatus]}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <dl className="grid grid-cols-3 gap-3 rounded-xl bg-ink-50/70 p-3">
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-400">
              Available
            </dt>
            <dd className="font-display text-lg font-bold tabular-nums text-ink-900">
              {pass.creditsAvailable}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-400">
              Reserved
            </dt>
            <dd className="font-display text-lg font-bold tabular-nums text-ink-900">
              {pass.creditsReserved}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-400">
              Used
            </dt>
            <dd className="font-display text-lg font-bold tabular-nums text-ink-900">
              {pass.creditsConsumed}
            </dd>
          </div>
        </dl>

        <p className="flex items-center gap-2 text-[12px] text-ink-500">
          <Clock className="size-3.5 shrink-0" aria-hidden />
          {pass.effectiveStatus === 'active'
            ? `${pass.daysRemaining} day${pass.daysRemaining === 1 ? '' : 's'} left · expires ${formatDate(pass.expiresAt)}`
            : `Expired ${formatDate(pass.expiresAt)}`}
        </p>

        {pass.cancellationPolicy || pass.reschedulingPolicy || pass.refundPolicy ? (
          <dl className="flex flex-col gap-2 border-t border-ink-100 pt-3 text-[12px] leading-relaxed">
            {pass.cancellationPolicy ? (
              <div>
                <dt className="font-semibold text-ink-700">Cancellation</dt>
                <dd className="text-ink-500">{pass.cancellationPolicy}</dd>
              </div>
            ) : null}
            {pass.reschedulingPolicy ? (
              <div>
                <dt className="font-semibold text-ink-700">Rescheduling</dt>
                <dd className="text-ink-500">{pass.reschedulingPolicy}</dd>
              </div>
            ) : null}
            {pass.refundPolicy ? (
              <div>
                <dt className="font-semibold text-ink-700">Refunds</dt>
                <dd className="text-ink-500">{pass.refundPolicy}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * The wallet itself.
 */
export function CreditWallet({ wallet }: { wallet: PassWallet }) {
  return (
    <div className="flex flex-col gap-6">
      <CreditBlock wallet={wallet} />

      {/* The passes */}
      <section aria-labelledby="wallet-passes" className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <Ticket className="size-4 text-emerald-700" aria-hidden />
          <h2 id="wallet-passes" className="font-display text-h5 font-bold text-ink-900">
            Your passes
          </h2>
          <span className="text-[12px] text-ink-400">
            {wallet.passCount} held · {wallet.activePassCount} usable
          </span>
        </div>

        {wallet.passes.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {wallet.passes.map((pass) => (
              <PassCard key={pass.id} pass={pass} />
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="text-body-sm text-ink-500">
                You have not bought a viewing pass yet.
              </p>
            </CardContent>
          </Card>
        )}
      </section>

      {/* The bookings */}
      {wallet.bookings.length > 0 ? (
        <section aria-labelledby="wallet-bookings" className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <CalendarClock className="size-4 text-emerald-700" aria-hidden />
            <h2 id="wallet-bookings" className="font-display text-h5 font-bold text-ink-900">
              Your viewings
            </h2>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Booked for</TableHead>
                  <TableHead>Credit</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wallet.bookings.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell>
                      <span className="block font-semibold text-ink-900">
                        {formatDateTime(booking.scheduledFor)}
                      </span>
                      <span className="block text-[12px] capitalize text-ink-500">
                        {booking.slot}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge
                        size="sm"
                        variant={
                          booking.creditState === 'consumed'
                            ? 'gold'
                            : booking.creditState === 'reserved'
                              ? 'info'
                              : 'neutral'
                        }
                      >
                        {booking.creditState}
                      </Badge>
                    </TableCell>
                    <TableCell className="capitalize text-ink-600">{booking.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </section>
      ) : null}

      {/* The transaction history */}
      <section aria-labelledby="wallet-transactions" className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <History className="size-4 text-emerald-700" aria-hidden />
          <h2
            id="wallet-transactions"
            className="font-display text-h5 font-bold text-ink-900"
          >
            Transaction history
          </h2>
          <span className="text-[12px] text-ink-400">
            Every movement of every credit
          </span>
        </div>

        {wallet.transactions.length > 0 ? (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>What happened</TableHead>
                  <TableHead className="text-right">Change</TableHead>
                  <TableHead className="text-right">Left available</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wallet.transactions.map((entry) => (
                  <TableRow key={entry.id}>
                    <TableCell className="whitespace-nowrap text-ink-600">
                      {formatDateTime(entry.createdAt)}
                    </TableCell>
                    <TableCell>
                      <Badge size="sm" variant={REASON_VARIANT[entry.reason]}>
                        {REASON_LABEL[entry.reason]}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-ink-900">
                      {entry.availableDelta > 0 ? '+' : ''}
                      {entry.availableDelta}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-ink-600">
                      {entry.availableAfter}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="text-body-sm text-ink-500">
                No credits have moved yet.
              </p>
            </CardContent>
          </Card>
        )}
      </section>

      {/* The payments that bought the passes */}
      {wallet.payments.length > 0 ? (
        <section aria-labelledby="wallet-payments" className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <CreditCard className="size-4 text-emerald-700" aria-hidden />
            <h2 id="wallet-payments" className="font-display text-h5 font-bold text-ink-900">
              Payments
            </h2>
          </div>

          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {wallet.payments.map((payment) => (
                  <TableRow key={payment.id}>
                    <TableCell className="font-mono text-[12px] text-ink-700">
                      {payment.paymentReference}
                    </TableCell>
                    <TableCell className="capitalize text-ink-600">{payment.method}</TableCell>
                    <TableCell>
                      <Badge
                        size="sm"
                        variant={
                          payment.status === 'verified'
                            ? 'soft'
                            : payment.status === 'failed'
                              ? 'danger'
                              : payment.status === 'refunded'
                                ? 'warning'
                                : 'info'
                        }
                      >
                        {payment.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-ink-900">
                      UGX {payment.amount.toLocaleString('en-UG')}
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
