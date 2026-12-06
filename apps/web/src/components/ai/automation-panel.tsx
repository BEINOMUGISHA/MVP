'use client';

import { Loader2, Play } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/toggle';

/**
 * The automation screen.
 *
 * Seven triggers, each one switched on or off, with the rules that say how
 * far it looks and whether a person signs off before anything reaches a
 * customer.
 *
 * Nothing here sends a message on its own. The switch that matters is the
 * one at the bottom of each card: with it on, the workflow drafts and waits.
 */

/** A workflow as it comes back from the backend. */
export interface AutomationWorkflow {
  _id: string;
  kind: string;
  isEnabled: boolean;
  config?: {
    limit?: number;
    withinDays?: number;
    requireApproval?: boolean;
    notifyAgent?: boolean;
  };
  lastRunAt?: number;
}

/** Every trigger the platform knows how to run. */
const TRIGGERS: Array<{
  kind: string;
  label: string;
  description: string;
  withinDays: number;
}> = [
  {
    kind: 'new-enquiry',
    label: 'New enquiries',
    description:
      'Tells the agent about an enquiry that has not been answered, and drafts a reply for them to send.',
    withinDays: 1,
  },
  {
    kind: 'viewing-reminder',
    label: 'Viewing reminders',
    description: 'Reminds the agent about a viewing that is coming up.',
    withinDays: 7,
  },
  {
    kind: 'payment-confirmation',
    label: 'Payment confirmations',
    description:
      'Raises a request to confirm a payment that has been taken but not matched to an invoice.',
    withinDays: 7,
  },
  {
    kind: 'rent-reminder',
    label: 'Rent reminders',
    description: 'Drafts a reminder for rent that falls due.',
    withinDays: 7,
  },
  {
    kind: 'lease-expiry',
    label: 'Lease expiry',
    description:
      'Raises a request when a lease runs out. The platform will not change a lease itself.',
    withinDays: 60,
  },
  {
    kind: 'follow-up',
    label: 'Follow-ups',
    description: 'Tells the agent about a viewing that has happened and not been followed up.',
    withinDays: 7,
  },
  {
    kind: 'subscription-renewal',
    label: 'Subscription renewals',
    description: 'Reminds the agency that its plan is about to renew.',
    withinDays: 30,
  },
];

export function AutomationPanel({
  agencyId,
  workflows,
}: {
  agencyId: string;
  workflows: AutomationWorkflow[];
}) {
  /**
   * The workflows the server sent, indexed by trigger.
   *
   * The server is the record of what is saved, so this is derived rather than
   * copied into state — a copy would have to be kept in step with the server
   * and would eventually drift from it.
   */
  const saved = React.useMemo(() => {
    const byKind: Record<string, AutomationWorkflow> = {};
    for (const workflow of workflows) byKind[workflow.kind] = workflow;
    return byKind;
  }, [workflows]);

  /** The changes made here but not yet confirmed by the server. */
  const [overrides, setOverrides] = React.useState<Record<string, Partial<AutomationWorkflow>>>({});
  const [pending, setPending] = React.useState<string | null>(null);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<string | null>(null);

  /** The workflow for a trigger, with any local change applied. */
  const current = React.useCallback(
    (kind: string): AutomationWorkflow | undefined => {
      const base = saved[kind];
      const override = overrides[kind];
      if (!base && !override) return undefined;
      return {
        _id: base?._id ?? kind,
        kind,
        isEnabled: override?.isEnabled ?? base?.isEnabled ?? false,
        config: { ...base?.config, ...override?.config },
        lastRunAt: base?.lastRunAt,
      };
    },
    [overrides, saved],
  );

  const save = React.useCallback(
    async (kind: string, changes: Partial<AutomationWorkflow>) => {
      setPending(kind);
      setError(null);
      setMessage(null);

      const existing = current(kind);

      try {
        const response = await fetch('/api/automation/workflows', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            agencyId,
            workflowId: existing?._id,
            kind,
            isEnabled: changes.isEnabled ?? existing?.isEnabled ?? true,
            limit: changes.config?.limit ?? existing?.config?.limit,
            withinDays: changes.config?.withinDays ?? existing?.config?.withinDays,
            requireApproval:
              changes.config?.requireApproval ?? existing?.config?.requireApproval ?? true,
            notifyAgent: changes.config?.notifyAgent ?? existing?.config?.notifyAgent ?? true,
          }),
        });

        const body = (await response.json()) as { id?: string; error?: string };

        if (!response.ok) {
          setError(body.error ?? 'That workflow could not be saved.');
          return;
        }

        setOverrides((currentOverrides) => ({
          ...currentOverrides,
          [kind]: {
            _id: body.id ?? existing?._id ?? kind,
            isEnabled: changes.isEnabled ?? existing?.isEnabled ?? true,
            config: {
              limit: changes.config?.limit ?? existing?.config?.limit ?? 20,
              withinDays: changes.config?.withinDays ?? existing?.config?.withinDays ?? 7,
              requireApproval:
                changes.config?.requireApproval ?? existing?.config?.requireApproval ?? true,
              notifyAgent: changes.config?.notifyAgent ?? existing?.config?.notifyAgent ?? true,
            },
          },
        }));

        setMessage('Saved.');
      } catch {
        setError('That workflow could not be saved. Please try again.');
      } finally {
        setPending(null);
      }
    },
    [agencyId, current],
  );

  const runNow = React.useCallback(async () => {
    setRunning(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch('/api/automation/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agencyId }),
      });

      const body = (await response.json()) as { acted?: number; error?: string };

      if (!response.ok) {
        setError(body.error ?? 'The workflows could not be run.');
        return;
      }

      setMessage(
        body.acted === 0
          ? 'Nothing was waiting to be done.'
          : `Finished. ${body.acted} ${body.acted === 1 ? 'item was' : 'items were'} acted on.`,
      );
    } catch {
      setError('The workflows could not be run. Please try again.');
    } finally {
      setRunning(false);
    }
  }, [agencyId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-600">
          Each trigger reads your agency&rsquo;s own records. Nothing reaches a customer without a
          person releasing it.
        </p>
        <Button variant="outline" size="sm" onClick={() => void runNow()} loading={running}>
          {!running ? <Play className="size-4" aria-hidden /> : null}
          Run now
        </Button>
      </div>

      {error ? (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {message ? (
        <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{message}</p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {TRIGGERS.map((trigger) => {
          const workflow = current(trigger.kind);
          const enabled = workflow?.isEnabled ?? false;
          const requireApproval = workflow?.config?.requireApproval ?? true;

          return (
            <Card key={trigger.kind}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-ink-900">
                      {trigger.label}
                    </h3>
                    <p className="mt-1 text-sm text-ink-600">{trigger.description}</p>
                  </div>
                  <Switch
                    checked={enabled}
                    onCheckedChange={(checked) => void save(trigger.kind, { isEnabled: checked })}
                    aria-label={`Turn ${trigger.label} on or off`}
                    disabled={pending === trigger.kind}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={enabled ? 'soft' : 'neutral'} size="sm">
                    {enabled ? 'On' : 'Off'}
                  </Badge>
                  <Badge variant="neutral" size="sm">
                    Looks {workflow?.config?.withinDays ?? trigger.withinDays} days ahead
                  </Badge>
                  {workflow?.lastRunAt ? (
                    <span className="text-xs text-ink-400">
                      Last ran {new Date(workflow.lastRunAt).toLocaleDateString('en-UG')}
                    </span>
                  ) : (
                    <span className="text-xs text-ink-400">Has not run yet</span>
                  )}
                </div>

                <label className="flex items-start gap-3 rounded-lg bg-ink-50 px-3 py-2.5">
                  <input
                    type="checkbox"
                    className="mt-0.5 size-4 rounded border-ink-300"
                    checked={requireApproval}
                    onChange={(event) =>
                      void save(trigger.kind, {
                        config: { ...workflow?.config, requireApproval: event.target.checked },
                      })
                    }
                    disabled={pending === trigger.kind}
                  />
                  <span className="text-sm text-ink-700">
                    <span className="font-medium text-ink-900">Wait for a person.</span> The
                    workflow drafts what it wants to say and a person releases it. Turn this off
                    only for the actions the platform can take back.
                  </span>
                </label>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {running ? (
        <p className="flex items-center gap-2 text-sm text-ink-500">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Reading the records…
        </p>
      ) : null}
    </div>
  );
}
