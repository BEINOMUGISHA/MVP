'use client';

import { ArrowRight, Check, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@webinfo-net/shared';

import {
  capabilitiesGained,
  capabilitiesLost,
  describeCapability,
  presentLimit,
  SUBSCRIPTION_LIMIT_LABELS,
  SUBSCRIPTION_LIMIT_ORDER,
} from '@/lib/subscription';

import type { PlanOption } from '@/lib/data/subscription-repository';

/**
 * The plan switcher.
 *
 * Each plan is shown with what it costs, what it would add and what it would
 * take away, so the agency can decide without a phone call.
 *
 * The direction of the change is decided by the backend from the two plans'
 * ranks — the screen does not get to say "upgrade" and mean something the
 * server disagrees with. An upgrade applies at once; a downgrade waits for
 * the end of the period already paid for.
 */
export function PlanSwitcher({
  options,
  currentPlanCode,
  currentCapabilities,
  busyAction,
  onAction,
}: {
  options: PlanOption[];
  currentPlanCode?: string;
  currentCapabilities: readonly string[];
  busyAction: string | null;
  onAction: (planCode: string) => void;
}) {
  if (options.length === 0) return null;

  return (
    <Card>
      <CardHeader eyebrow="Plans">
        <CardTitle>Change your plan</CardTitle>
        <p className="text-body-sm text-ink-500">
          Upgrades apply straight away. Downgrades start at the end of the period you have already
          paid for.
        </p>
      </CardHeader>

      <CardContent className="grid gap-4 lg:grid-cols-3">
        {options.map((option) => {
          const gained = capabilitiesGained(currentCapabilities as never, option.capabilities);
          const lost = capabilitiesLost(currentCapabilities as never, option.capabilities);

          const isCurrent = option.code === currentPlanCode;

          return (
            <article
              key={option.code}
              className={[
                'flex flex-col gap-4 rounded-xl border p-5',
                isCurrent ? 'border-emerald-600/40 bg-emerald-50/40' : 'border-ink-200/80 bg-white',
              ].join(' ')}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-display text-h5 font-bold text-ink-900">{option.name}</h4>
                  <p className="mt-1 text-[13px] leading-relaxed text-ink-500">
                    {option.description}
                  </p>
                </div>

                {isCurrent ? (
                  <Badge variant="soft">Current</Badge>
                ) : option.kind === 'upgrade' ? (
                  <Badge variant="gold">
                    <TrendingUp className="size-3" aria-hidden />
                    Upgrade
                  </Badge>
                ) : option.kind === 'downgrade' ? (
                  <Badge variant="outline">
                    <TrendingDown className="size-3" aria-hidden />
                    Downgrade
                  </Badge>
                ) : (
                  <Badge variant="outline">
                    <Minus className="size-3" aria-hidden />
                    Switch
                  </Badge>
                )}
              </div>

              <p className="font-display text-h4 font-bold text-ink-900">
                {formatCurrency(option.monthlyPrice)}
                <span className="text-[13px] font-medium text-ink-500"> /month</span>
              </p>
              <p className="-mt-2 text-[13px] text-ink-500">
                {formatCurrency(option.annualPrice)} a year
              </p>

              <ul className="flex flex-col gap-1.5">
                {option.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-[13px] text-ink-600">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" aria-hidden />
                    {feature}
                  </li>
                ))}
              </ul>

              <dl className="grid gap-1 border-t border-ink-100 pt-3">
                {SUBSCRIPTION_LIMIT_ORDER.slice(0, 4).map((key) => (
                  <div key={key} className="flex items-baseline justify-between gap-3 text-[13px]">
                    <dt className="text-ink-500">{SUBSCRIPTION_LIMIT_LABELS[key]}</dt>
                    <dd className="font-semibold tabular-nums text-ink-900">
                      {presentLimit(option.limits[key])}
                    </dd>
                  </div>
                ))}
              </dl>

              {!isCurrent && gained.length > 0 ? (
                <div className="rounded-lg bg-emerald-50/70 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-800">
                    You gain
                  </p>
                  <ul className="mt-1 flex flex-col gap-0.5">
                    {gained.map((capability) => (
                      <li key={capability} className="text-[13px] text-emerald-900">
                        {describeCapability(capability).label}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!isCurrent && lost.length > 0 ? (
                <div className="rounded-lg bg-ink-50 p-3">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-500">
                    You lose
                  </p>
                  <ul className="mt-1 flex flex-col gap-0.5">
                    {lost.map((capability) => (
                      <li key={capability} className="text-[13px] text-ink-600">
                        {describeCapability(capability).label}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!isCurrent && option.changeBlockedReason ? (
                <p className="rounded-lg bg-gold-500/10 p-3 text-[13px] leading-relaxed text-ink-700">
                  {option.changeBlockedReason}
                </p>
              ) : null}

              <div className="mt-auto pt-2">
                <Button
                  variant={option.kind === 'upgrade' ? 'primary' : 'outline'}
                  className="w-full"
                  disabled={!option.canChange || busyAction !== null}
                  loading={busyAction === option.code}
                  loadingText="Saving…"
                  onClick={() => onAction(option.code)}
                >
                  {option.kind === 'upgrade' ? (
                    <>
                      Upgrade to {option.name}
                      <ArrowRight className="size-4" aria-hidden />
                    </>
                  ) : option.kind === 'downgrade' ? (
                    `Move to ${option.name} at period end`
                  ) : (
                    `Switch to ${option.name}`
                  )}
                </Button>
              </div>
            </article>
          );
        })}
      </CardContent>
    </Card>
  );
}
