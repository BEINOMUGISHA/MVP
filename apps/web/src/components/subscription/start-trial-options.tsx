'use client';

import { Check, Play } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@webinfo-net/shared';

import type { PlanOption } from '@/lib/data/subscription-repository';

/** Choose an agency plan and begin its configured initial free trial. */
export function StartTrialOptions({
  agencyId,
  options,
}: {
  agencyId: string;
  options: PlanOption[];
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const start = async (planCode: string) => {
    setBusy(planCode);
    setError(null);
    try {
      const response = await fetch('/api/subscription/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agencyId, planCode, billingCycle: 'monthly', startTrial: true }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? 'The free trial could not be started. Try again.');
        return;
      }
      router.refresh();
    } catch {
      setError('The free trial could not be started. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby="trial-plan-heading">
      <div>
        <h2 id="trial-plan-heading" className="font-display text-h4 font-bold text-ink-900">
          Choose a plan for your free trial
        </h2>
        <p className="mt-1 text-sm text-ink-500">
          No payment is due during the free trial. Your agency team shares the same subscription.
        </p>
      </div>
      {error ? <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">{error}</p> : null}
      {options.length ? (
        <div className="grid gap-4 lg:grid-cols-3">
          {options.map((option) => (
            <Card key={option.code}>
              <CardHeader>
                <CardTitle>{option.name}</CardTitle>
                <p className="text-sm text-ink-500">{option.description}</p>
                <p className="font-display text-h5 font-bold text-ink-900">
                  {formatCurrency(option.monthlyPrice)} <span className="text-sm font-medium">/ month after trial</span>
                </p>
                <p className="text-sm font-semibold text-emerald-800">
                  {option.trialDays}-day free trial
                </p>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <ul className="flex flex-col gap-2">
                  {option.features.map((feature) => (
                    <li key={feature} className="flex gap-2 text-sm text-ink-600">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button
                  className="mt-auto w-full"
                  disabled={busy !== null}
                  loading={busy === option.code}
                  loadingText="Starting trial…"
                  onClick={() => void start(option.code)}
                >
                  <Play className="size-4" aria-hidden />
                  Start free trial
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-ink-200 bg-white p-4 text-sm text-ink-600">
          Plans are temporarily unavailable. Contact support and try again shortly.
        </p>
      )}
    </section>
  );
}
