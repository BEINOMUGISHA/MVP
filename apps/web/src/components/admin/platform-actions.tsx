'use client';

import { RefreshCw, RotateCcw, Sprout } from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * The platform's housekeeping.
 *
 * Three things an administrator needs to be able to do, and none of them are
 * automatic:
 *
 *  - **Sweep** — turn the dates into facts: expire what has lapsed, apply
 *    the plan changes that were waiting for the end of a period, and bill for
 *    the periods that are about to start.
 *  - **Provision** — put the agencies that have no plan onto one.
 *  - **Seed the catalogue** — install the starting plans, for a deployment
 *    that has never had them.
 */
export function PlatformActions({
  hasPlans,
  agenciesWithoutPlan,
}: {
  hasPlans: boolean;
  agenciesWithoutPlan: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<string | null>(null);

  const run = async (action: string, label: string) => {
    setBusy(action);
    setError(null);
    setResult(null);

    try {
      const response = await fetch('/api/admin/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });

      const payload = (await response.json()) as {
        error?: string;
        result?: {
          expired?: number;
          applied?: number;
          invoiced?: number;
          provisioned?: string[];
          written?: string[];
        };
      };

      if (!response.ok) {
        setError(payload.error ?? 'That did not work. Please try again.');
        return;
      }

      const summary = payload.result;

      if (summary && 'expired' in summary) {
        setResult(
          `Swept: ${summary.expired ?? 0} expired, ${summary.applied ?? 0} plan changes applied, ${summary.invoiced ?? 0} invoices issued.`,
        );
      } else if (summary && 'provisioned' in summary) {
        setResult(
          summary.provisioned && summary.provisioned.length > 0
            ? `Put ${summary.provisioned.length} agencies on a plan: ${summary.provisioned.join(', ')}.`
            : 'Every agency already has a plan.',
        );
      } else if (summary && 'written' in summary) {
        setResult(
          summary.written && summary.written.length > 0
            ? `Installed: ${summary.written.join(', ')}.`
            : 'The starting plans are already installed.',
        );
      } else {
        setResult(`${label} finished.`);
      }

      router.refresh();
    } catch {
      setError('That did not work. Check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader eyebrow="Housekeeping">
        <CardTitle>Platform tasks</CardTitle>
        <p className="text-body-sm text-ink-500">
          The sweep never deletes anything. An expired subscription keeps every record it had; it
          loses the right to add to them.
        </p>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-danger/10 px-4 py-3 text-[13px] font-medium text-danger"
          >
            {error}
          </p>
        ) : null}

        {result ? (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-900">
            {result}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            size="sm"
            loading={busy === 'sweep'}
            loadingText="Sweeping…"
            onClick={() => run('sweep', 'The sweep')}
          >
            <RefreshCw className="size-4" aria-hidden />
            Sweep subscriptions
          </Button>

          <Button
            variant="outline"
            size="sm"
            loading={busy === 'provision'}
            loadingText="Provisioning…"
            onClick={() => run('provision', 'Provisioning')}
          >
            <RotateCcw className="size-4" aria-hidden />
            Put agencies without a plan on one
            {agenciesWithoutPlan > 0 ? ` (${agenciesWithoutPlan})` : ''}
          </Button>

          {!hasPlans ? (
            <Button
              variant="outline"
              size="sm"
              loading={busy === 'seed-plans'}
              loadingText="Installing…"
              onClick={() => run('seed-plans', 'Installing the plans')}
            >
              <Sprout className="size-4" aria-hidden />
              Install the starting plans
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
