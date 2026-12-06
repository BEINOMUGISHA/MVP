'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';

import { PlanSwitcher } from './plan-switcher';

import type { PlanOption } from '@/lib/data/subscription-repository';

/**
 * The subscription's actions.
 *
 * Everything an agency can do to its own billing lives here: move plan,
 * cancel, come back. The backend decides what each request actually means —
 * whether a plan change is an upgrade or a downgrade comes from the two
 * plans' ranks, not from what the screen asked for.
 */
export function SubscriptionActions({
  agencyId,
  options,
  currentPlanCode,
  currentCapabilities,
  canCancel,
  cancelledAtPeriodEnd,
}: {
  agencyId: string;
  options: PlanOption[];
  currentPlanCode?: string;
  currentCapabilities: readonly string[];
  /** Whether the agency may cancel at all. */
  canCancel: boolean;
  /** Whether a cancellation is already waiting for the end of the period. */
  cancelledAtPeriodEnd: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = React.useState(false);

  const call = async (
    key: string,
    path: string,
    body: Record<string, unknown>,
  ): Promise<boolean> => {
    setBusy(key);
    setError(null);

    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(payload.error ?? 'The change could not be saved. Please try again.');
        return false;
      }

      router.refresh();
      return true;
    } catch {
      setError('The change could not be saved. Check your connection and try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const changePlan = async (planCode: string) => {
    await call(`plan:${planCode}`, '/api/subscription/change-plan', {
      agencyId,
      planCode,
    });
  };

  const cancel = async (atPeriodEnd: boolean) => {
    const ok = await call('cancel', '/api/subscription/cancel', { agencyId, atPeriodEnd });

    if (ok) setConfirmingCancel(false);
  };

  const resume = async () => {
    await call('resume', '/api/subscription/resume', { agencyId });
  };

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-danger/10 px-4 py-3 text-[13px] font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      <PlanSwitcher
        options={options}
        currentPlanCode={currentPlanCode}
        currentCapabilities={currentCapabilities}
        busyAction={busy}
        onAction={changePlan}
      />

      {canCancel ? (
        <div className="rounded-2xl border border-ink-200/80 bg-white p-5">
          <h3 className="font-display text-h5 font-bold text-ink-900">Cancel your subscription</h3>
          <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-500">
            Cancelling stops the billing. It does not delete anything: your listings, leases and
            landlord records stay exactly where they are, and you can come back at any time.
          </p>

          {!confirmingCancel ? (
            <Button
              variant="ghost"
              size="sm"
              className="mt-3"
              onClick={() => setConfirmingCancel(true)}
              disabled={busy !== null}
            >
              Cancel my subscription
            </Button>
          ) : (
            <div className="mt-4 flex flex-col gap-3 rounded-xl bg-ink-50 p-4">
              <p className="text-[13px] font-semibold text-ink-800">How would you like to stop?</p>

              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy !== null}
                  loading={busy === 'cancel'}
                  loadingText="Cancelling…"
                  onClick={() => cancel(true)}
                >
                  At the end of the period I have paid for
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busy !== null}
                  loading={busy === 'cancel'}
                  loadingText="Cancelling…"
                  onClick={() => cancel(false)}
                >
                  Stop now
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy !== null}
                  onClick={() => setConfirmingCancel(false)}
                >
                  Keep my subscription
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : cancelledAtPeriodEnd ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-ink-200/80 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-h5 font-bold text-ink-900">
              Your subscription is cancelled
            </h3>
            <p className="mt-1 text-[13px] text-ink-500">
              It ends at the close of the period you have already paid for. You can change your mind
              until then.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy !== null}
            loading={busy === 'resume'}
            loadingText="Resuming…"
            onClick={resume}
          >
            Keep my subscription
          </Button>
        </div>
      ) : null}
    </div>
  );
}
