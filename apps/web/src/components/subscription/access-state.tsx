import { AlertTriangle, CalendarClock, ShieldAlert } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { SubscriptionAccessSummary } from '@/lib/data/subscription-repository';

/** A compact status line shown while an agency's trial is active. */
export function TrialStatusBanner({ access }: { access: SubscriptionAccessSummary }) {
  if (access.status !== 'trialing' || !access.trialEndsAt) return null;

  const days = access.daysRemaining;
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-emerald-700/20 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <CalendarClock className="mt-0.5 size-5 shrink-0 text-emerald-800" aria-hidden />
        <div>
          <p className="font-semibold text-ink-900">
            {days === 0 ? 'Your free trial ends today' : `${days} days left in your free trial`}
          </p>
          <p className="mt-1 text-sm text-ink-600">
            Trial ends {new Date(access.trialEndsAt).toLocaleDateString('en-UG')} · Your agency team
            shares this plan.
          </p>
        </div>
      </div>
      <Button size="sm" variant="outline" asChild>
        <Link href="/dashboard/subscription">Review plans</Link>
      </Button>
    </div>
  );
}

/** The restricted access screen shared by protected dashboard routes. */
export function SubscriptionPaywall({
  access,
  verified,
  canManage,
}: {
  access: SubscriptionAccessSummary | null;
  verified: boolean;
  canManage: boolean;
}) {
  const endedTrial = access?.reason === 'trial-ended';
  const restricted = verified && access && !access.canWrite;

  return (
    <Card className="mx-auto max-w-3xl border-gold-500/30 shadow-sm">
      <CardContent className="flex flex-col gap-5 p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gold-500/15 text-gold-700">
            {verified ? <AlertTriangle className="size-5" aria-hidden /> : <ShieldAlert className="size-5" aria-hidden />}
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">WEB INFO-NET billing</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-ink-900">
              {!verified
                ? 'Subscription status unavailable'
                : endedTrial
                  ? 'Your free trial has ended'
                  : 'Subscription required to continue'}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-600">
              {!verified
                ? 'We could not verify your agency entitlement. Refresh this page or open billing to check the current status.'
                : canManage
                  ? 'Choose or renew an agency plan to continue using subscription controlled business features. Your existing records remain preserved, and essential tenancy and customer commitments remain available.'
                  : 'Your agency subscription has ended. Contact your agency owner or billing administrator to restore restricted business features. You do not need to buy a personal plan.'}
            </p>
            {restricted && access?.trialEndsAt ? (
              <p className="mt-2 text-sm text-ink-500">
                Trial ended {new Date(access.trialEndsAt).toLocaleDateString('en-UG')}.
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-3 border-t border-ink-100 pt-4">
          {canManage ? (
            <Button asChild>
              <Link href="/dashboard/subscription">View plans and billing</Link>
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link href="/support">Contact support</Link>
          </Button>
          <span className="inline-flex items-center gap-2 text-xs text-ink-500">
            <ShieldAlert className="size-4" aria-hidden /> Existing records stay safe.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
