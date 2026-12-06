'use client';

import { CheckCircle2, Loader2, ShieldAlert, XCircle } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';

/**
 * The approval queue.
 *
 * Everything the assistant or the automation wanted to do, waiting for
 * somebody to decide. A financial decision and a legal decision are the two
 * that matter most, and they are marked as such — but the queue is one list,
 * because a person deciding should not have to look in four places.
 */

/** One request waiting for a decision. */
export interface ApprovalRequest {
  _id: string;
  kind: 'financial' | 'legal' | 'customer-message' | 'listing-change';
  title: string;
  detail: string;
  payload?: Record<string, unknown>;
  source?: string;
  status: string;
  createdAt: number;
}

/** How each kind is labelled. */
const KIND_LABELS: Record<ApprovalRequest['kind'], string> = {
  financial: 'Money',
  legal: 'Legal',
  'customer-message': 'Customer message',
  'listing-change': 'Listing change',
};

export function ApprovalQueue({ approvals }: { approvals: ApprovalRequest[] }) {
  const [pending, setPending] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [decided, setDecided] = React.useState<Record<string, string>>({});

  const decide = React.useCallback(
    async (approvalId: string, decision: 'approved' | 'rejected') => {
      setPending(approvalId);
      setError(null);

      try {
        const response = await fetch('/api/ai/approvals', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ approvalId, decision }),
        });

        const body = (await response.json()) as { error?: string };

        if (!response.ok) {
          setError(body.error ?? 'That decision could not be recorded.');
          return;
        }

        setDecided((current) => ({ ...current, [approvalId]: decision }));
      } catch {
        setError('The decision could not be recorded. Please try again.');
      } finally {
        setPending(null);
      }
    },
    [],
  );

  const waiting = approvals.filter((approval) => !decided[approval._id]);

  return (
    <div className="space-y-4">
      {error ? (
        <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {waiting.length === 0 ? (
        <Card>
          <CardContent className="py-4">
            <EmptyState
              layout="page"
              icon={CheckCircle2}
              title="Nothing is waiting for you"
              description="When the assistant or an automation wants to move money, change a lease or write to a customer, it lands here for a person to decide."
            />
          </CardContent>
        </Card>
      ) : (
        waiting.map((approval) => (
          <Card key={approval._id}>
            <CardContent className="space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        approval.kind === 'financial' || approval.kind === 'legal'
                          ? 'danger'
                          : 'default'
                      }
                      size="sm"
                    >
                      {approval.kind === 'financial' || approval.kind === 'legal' ? (
                        <ShieldAlert className="size-3.5" aria-hidden />
                      ) : null}
                      {KIND_LABELS[approval.kind]}
                    </Badge>
                    {approval.source ? (
                      <span className="text-xs text-ink-400">
                        Raised by{' '}
                        {approval.source === 'automation' ? 'an automation' : 'the assistant'}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="font-display text-base font-semibold text-ink-900">
                    {approval.title}
                  </h3>
                </div>
              </div>

              <p className="whitespace-pre-line text-sm leading-relaxed text-ink-700">
                {approval.detail}
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void decide(approval._id, 'approved')}
                  loading={pending === approval._id}
                  loadingText="Recording…"
                >
                  {!pending ? <CheckCircle2 className="size-4" aria-hidden /> : null}
                  Approve
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void decide(approval._id, 'rejected')}
                  disabled={pending === approval._id}
                >
                  <XCircle className="size-4" aria-hidden />
                  Reject
                </Button>
              </div>
            </CardContent>
          </Card>
        ))
      )}

      {pending ? (
        <p className="flex items-center gap-2 text-sm text-ink-500">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Recording your decision…
        </p>
      ) : null}
    </div>
  );
}
