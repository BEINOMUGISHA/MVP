import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import type { SubscriptionAccessSummary } from '@/lib/data/subscription-repository';

/**
 * The read-only banner.
 *
 * When a subscription lapses, the agency keeps everything it has — every
 * listing, every landlord, every lease stays exactly where it is and stays
 * readable. What stops is the adding.
 *
 * This banner is the honest version of that. It appears on the screen where
 * the agency works, not only on the billing screen, because a screen that
 * quietly refuses changes reads as a broken screen.
 *
 * It never says the data is gone, because the data is not gone. That is the
 * promise the whole design makes, and it is worth repeating in the one place
 * an agency is most likely to be frightened.
 */

/** What the banner says when the reason is one we do not know by name. */
const DEFAULT_COPY = {
  title: 'Your agency is read-only',
  detail:
    'Your subscription is not active, so adding is turned off. Renew to carry on working — everything you have is safe and still readable.',
};

/** Why the agency cannot write, in words an agency owner will recognise. */
const REASONS: Record<string, { title: string; detail: string }> = {
  'no-subscription': {
    title: 'Your agency is read-only',
    detail:
      'Your agency has no plan on the platform yet, so adding listings, inviting your team and recording landlords is turned off.',
  },
  'trial-ended': {
    title: 'Your trial has ended',
    detail:
      'Your free trial has run out. Choose a plan to carry on working exactly where you left off.',
  },
  'payment-due': {
    title: 'Your agency is read-only',
    detail:
      'Your payment is due. Settle it to keep working — everything you have is safe and still readable in the meantime.',
  },
  'grace-period': {
    title: 'Your agency is read-only',
    detail:
      'Your plan has lapsed and your grace period is running. Renew before it ends and nothing changes.',
  },
  cancelled: {
    title: 'Your agency is read-only',
    detail:
      'Your subscription has been cancelled. Renew it to carry on working — nothing you have has been removed.',
  },
  expired: {
    title: 'Your agency is read-only',
    detail:
      'Your subscription has expired. Renew it to carry on working — every listing, landlord and lease you had is still here.',
  },
};

/** The banner's props. */
export interface LapsedBannerProps {
  /** What the agency may do right now. */
  access: SubscriptionAccessSummary;
  /** Whether the person looking may manage the subscription. */
  canManage: boolean;
}

export function LapsedBanner({ access, canManage }: LapsedBannerProps) {
  const reason = access.reason ?? 'expired';
  const copy = REASONS[reason] ?? DEFAULT_COPY;

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-gold-500/40 bg-gold-500/10 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold-500/20 text-gold-700">
          <AlertTriangle className="size-[18px]" aria-hidden />
        </span>

        <div>
          <p className="font-display text-h6 font-bold text-ink-900">
            {access.planName ? `${access.planName}: ${copy.title}` : copy.title}
          </p>
          <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-ink-600">{copy.detail}</p>
          <p className="mt-1 text-[13px] text-ink-500">
            Everything you have is safe and still readable.
            {access.gracePeriodEndsAt
              ? ` Your grace period runs until ${new Date(access.gracePeriodEndsAt).toLocaleDateString('en-UG')}.`
              : ''}
          </p>
        </div>
      </div>

      {/* Only the people who can actually renew are sent to the button that
          renews. Sending everybody else there would land them on a screen
          they cannot use. */}
      {canManage ? (
        <Button size="sm" variant="outline" asChild className="shrink-0">
          <Link href="/dashboard/subscription">Renew your plan</Link>
        </Button>
      ) : null}
    </div>
  );
}
