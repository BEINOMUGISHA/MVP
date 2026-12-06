import { formatDate } from '@webinfo-net/shared';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { formatCurrency } from '@webinfo-net/shared';

import {
  presentSubscriptionStatus,
  subscriptionBadgeVariant,
  SUBSCRIPTION_LIMIT_LABELS,
  SUBSCRIPTION_LIMIT_ORDER,
  presentLimit,
  usageValueFor,
} from '@/lib/subscription';

import type { SubscriptionUsage } from '@webinfo-net/shared';

/**
 * How much of the agency's plan is being used.
 *
 * The counters are measured on demand, so they cannot drift away from the
 * records they summarise. A limit of `null` means unlimited and is drawn as a
 * full bar with the word "Unlimited" beside it — a meter with no ceiling
 * should not look like one that is nearly empty.
 */
export function UsagePanel({ usage }: { usage: SubscriptionUsage | null }) {
  if (!usage) return null;

  const rows = SUBSCRIPTION_LIMIT_ORDER.map((key) => {
    const limit = usage.limits[key];
    const used = usageValueFor(usage, key);

    const unlimited = limit === null;
    const exceeded = limit !== null && used > limit;
    const near = limit !== null && limit > 0 && used / limit >= 0.8;

    // A limit of null is unlimited and a limit of zero is a capability the
    // plan does not buy; both are drawn full, because neither is a meter
    // approaching its ceiling.
    const percentage = limit === null || limit === 0 ? 100 : Math.min(100, (used / limit) * 100);

    return {
      key,
      label: SUBSCRIPTION_LIMIT_LABELS[key],
      limit,
      used,
      unlimited,
      exceeded,
      near,
      percentage,
    };
  });

  return (
    <Card>
      <CardHeader eyebrow="Plan allowances">
        <CardTitle>What your plan allows</CardTitle>
      </CardHeader>

      <CardContent className="grid gap-5 sm:grid-cols-2">
        {rows.map((row) => (
          <Progress
            key={row.key}
            value={row.percentage}
            tone={row.exceeded ? 'danger' : row.near ? 'gold' : 'emerald'}
            label={row.label}
            valueLabel={
              row.unlimited
                ? `${row.used.toLocaleString('en-UG')} · Unlimited`
                : `${row.used.toLocaleString('en-UG')} of ${presentLimit(row.limit)}`
            }
          />
        ))}
      </CardContent>
    </Card>
  );
}

/**
 * The agency's plan and where it stands.
 *
 * This is the card an agency looks at first: what it is on, what it pays, when
 * the period ends and what happens next.
 */
export function SubscriptionSummaryCard({
  planName,
  planCode,
  status,
  billingCycle,
  amount,
  currency,
  currentPeriodStart,
  currentPeriodEnd,
  trialEndsAt,
  isTrialing,
  gracePeriodEndsAt,
  renewalCount,
  lastPaymentAt,
  daysRemaining,
}: {
  planName: string;
  planCode: string;
  status: string;
  billingCycle: string;
  amount: number;
  currency: string;
  currentPeriodStart: number;
  currentPeriodEnd: number;
  trialEndsAt?: number;
  /**
   * Whether the agency is on a trial right now.
   *
   * The server decides this, so that the screen and the backend cannot
   * disagree about it, and so that the render stays pure.
   */
  isTrialing: boolean;
  gracePeriodEndsAt?: number;
  renewalCount: number;
  lastPaymentAt?: number;
  daysRemaining: number;
}) {
  const presentation = presentSubscriptionStatus(status);

  // A trial and a paid period are both "the current period"; what differs is
  // which date ends it.
  const periodEndsAt = isTrialing && trialEndsAt ? trialEndsAt : currentPeriodEnd;

  return (
    <Card>
      <CardHeader eyebrow="Your plan">
        <div className="flex items-start justify-between gap-3">
          <CardTitle>{planName}</CardTitle>
          <Badge variant={subscriptionBadgeVariant(presentation.tone)}>{presentation.label}</Badge>
        </div>
        <p className="text-body-sm text-ink-500">
          {formatCurrency(amount)} {billingCycle === 'annual' ? 'a year' : 'a month'}
          {currency !== 'UGX' ? ` (${currency})` : ''}
        </p>
      </CardHeader>

      <CardContent className="grid gap-4 sm:grid-cols-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
            {isTrialing ? 'Trial ends' : 'Period ends'}
          </p>
          <p className="mt-1 text-[15px] font-semibold text-ink-900">{formatDate(periodEndsAt)}</p>
          <p className="text-[13px] text-ink-500">
            {daysRemaining > 0 ? `${daysRemaining} days left` : 'Ended'}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">Started</p>
          <p className="mt-1 text-[15px] font-semibold text-ink-900">
            {formatDate(currentPeriodStart)}
          </p>
          <p className="text-[13px] text-ink-500">
            {renewalCount > 0 ? `Renewed ${renewalCount}×` : 'First period'}
          </p>
        </div>

        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
            Last payment
          </p>
          <p className="mt-1 text-[15px] font-semibold text-ink-900">
            {lastPaymentAt ? formatDate(lastPaymentAt) : 'None yet'}
          </p>
          <p className="text-[13px] text-ink-500">
            {gracePeriodEndsAt
              ? `Grace until ${formatDate(gracePeriodEndsAt)}`
              : `Plan code ${planCode}`}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
