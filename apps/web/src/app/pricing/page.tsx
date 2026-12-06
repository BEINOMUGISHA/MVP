import { Check, Sparkles } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { formatCurrency } from '@webinfo-net/shared';

import { listPublicPlans } from '@/lib/data/subscription-repository';
import {
  describeCapability,
  presentLimit,
  SUBSCRIPTION_LIMIT_LABELS,
  SUBSCRIPTION_LIMIT_ORDER,
} from '@/lib/subscription';

export const metadata: Metadata = {
  title: 'Plans for agencies — WEB INFO-NET',
  description:
    'Plans for independent property agencies: property management, viewings, landlords, branding and analytics. Start free, change whenever you need to.',
  alternates: { canonical: '/pricing' },
};

/**
 * The pricing page.
 *
 * The plans are read from the platform's own catalogue, so what is advertised
 * here is exactly what an agency will be sold when it subscribes. An
 * administrator who changes a price or an allowance changes this page too —
 * there is no second copy of the pricing to drift out of step.
 */
export default async function PricingPage() {
  const plans = await listPublicPlans();

  const visible = plans.filter((plan) => plan.isPublic);

  return (
    <div>
      <section className="bg-emerald-950 py-16 text-white sm:py-20">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.12em] text-emerald-200">
            <Sparkles className="size-3.5" aria-hidden />
            For agencies
          </span>

          <h1 className="mt-5 font-display text-h1 font-bold tracking-[-0.02em]">
            A plan that fits the agency you are
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-body-lg text-emerald-100/90">
            Start free, grow into the plan you need, and change whenever your work changes. Your
            listings and your landlords stay yours whichever plan you are on.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        {visible.length === 0 ? (
          <p className="text-center text-body-lg text-ink-500">
            Our plans are being updated. Please check back shortly.
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            {visible.map((plan) => (
              <article
                key={plan.code}
                className={[
                  'flex flex-col gap-5 rounded-2xl border bg-white p-6 shadow-sm',
                  plan.rank === Math.min(...visible.map((entry) => entry.rank))
                    ? 'border-emerald-600/40'
                    : 'border-ink-200/80',
                ].join(' ')}
              >
                <div>
                  <h2 className="font-display text-h3 font-bold text-ink-900">{plan.name}</h2>
                  <p className="mt-2 text-body-sm leading-relaxed text-ink-500">
                    {plan.description}
                  </p>
                </div>

                <div>
                  <p className="font-display text-h2 font-bold text-ink-900">
                    {formatCurrency(plan.monthlyPrice)}
                    <span className="text-body-sm font-medium text-ink-500"> /month</span>
                  </p>
                  <p className="mt-1 text-[13px] text-ink-500">
                    {formatCurrency(plan.annualPrice)} a year
                  </p>
                  {plan.trialDays > 0 ? (
                    <p className="mt-1 text-[13px] font-medium text-emerald-700">
                      {plan.trialDays}-day free trial
                    </p>
                  ) : null}
                </div>

                <ul className="flex flex-col gap-2">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-[13px] text-ink-700">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
                      {feature}
                    </li>
                  ))}
                </ul>

                <dl className="flex flex-col gap-1 border-t border-ink-100 pt-4">
                  {SUBSCRIPTION_LIMIT_ORDER.map((key) => (
                    <div
                      key={key}
                      className="flex items-baseline justify-between gap-3 text-[13px]"
                    >
                      <dt className="text-ink-500">{SUBSCRIPTION_LIMIT_LABELS[key]}</dt>
                      <dd className="font-semibold tabular-nums text-ink-900">
                        {presentLimit(plan.limits[key])}
                      </dd>
                    </div>
                  ))}
                </dl>

                {plan.capabilities.length > 0 ? (
                  <div className="rounded-xl bg-emerald-50/70 p-4">
                    <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-emerald-800">
                      Also included
                    </p>
                    <ul className="mt-1.5 flex flex-col gap-0.5">
                      {plan.capabilities.map((capability) => (
                        <li key={capability} className="text-[13px] text-emerald-900">
                          {describeCapability(capability).label}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="mt-auto pt-2">
                  <Button asChild className="w-full">
                    <Link href="/register?intent=agency">Start with {plan.name}</Link>
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}

        <p className="mt-10 text-center text-body-sm text-ink-500">
          Every plan includes basic property management, standard listings and basic reports. Need
          something outside these?{' '}
          <Link href="/contact" className="font-semibold text-emerald-700 hover:text-emerald-900">
            Talk to us about a custom plan
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
