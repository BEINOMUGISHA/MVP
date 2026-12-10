'use client';

import { CheckCheck, ClipboardList, PlayCircle, UserCheck, UserX } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * What an agent can do with a viewing.
 *
 * The agent is the one who agrees the appointment, hosts it and says what
 * happened afterwards, so this is where the lifecycle is driven from.
 */
export interface AgentViewingActionsProps {
  bookingId: string;
  status:
    | 'requested'
    | 'confirmed'
    | 'in-progress'
    | 'completed'
    | 'cancelled'
    | 'no-show'
    | 'rescheduled';
  /**
   * Whether the money for this viewing has arrived.
   *
   * A paid viewing is confirmed by the money, so the agency cannot confirm
   * one that has not been paid for. The button is held back rather than
   * failing when it is pressed.
   */
  paymentState?: 'free' | 'paid' | 'unpaid';
  /** Called when a change has been made, so the page can refresh. */
  onChanged?: () => void;
}

export function AgentViewingActions({
  bookingId,
  status,
  paymentState,
  onChanged,
}: AgentViewingActionsProps) {
  const [panel, setPanel] = React.useState<'none' | 'follow-up'>('none');
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{ tone: 'error' | 'success'; text: string } | null>(
    null,
  );

  /** A paid viewing waits for its money before it can be confirmed. */
  const awaitingPayment = paymentState === 'unpaid';

  /** Send an action to the backend. */
  async function send(body: Record<string, unknown>, successText: string) {
    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/dashboard/viewings/${encodeURIComponent(bookingId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        setMessage({ tone: 'error', text: result.error ?? 'That did not work. Please try again.' });
        return;
      }

      setMessage({ tone: 'success', text: successText });
      setPanel('none');
      onChanged?.();
    } catch {
      setMessage({ tone: 'error', text: 'That did not work. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  if (status === 'cancelled') {
    return (
      <p className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-500">
        This viewing was cancelled by the customer, and the credit has gone back to them.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {status === 'requested' || status === 'rescheduled' ? (
          awaitingPayment ? (
            <Button size="sm" variant="action" disabled>
              <CheckCheck aria-hidden />
              Confirm the viewing
            </Button>
          ) : (
            <Button
              size="sm"
              variant="action"
              loading={busy}
              onClick={() =>
                send({ action: 'confirm' }, 'The customer has been told it is confirmed.')
              }
            >
              <CheckCheck aria-hidden />
              Confirm the viewing
            </Button>
          )
        ) : null}

        {status === 'confirmed' ? (
          <Button
            size="sm"
            variant="primary"
            loading={busy}
            onClick={() => send({ action: 'start' }, 'The viewing is marked as under way.')}
          >
            <PlayCircle aria-hidden />
            Start the viewing
          </Button>
        ) : null}

        {status === 'confirmed' || status === 'in-progress' ? (
          <>
            <Button
              size="sm"
              variant="outline"
              loading={busy}
              onClick={() =>
                send(
                  { action: 'attendance', attended: true },
                  'The viewing is marked as completed.',
                )
              }
            >
              <UserCheck aria-hidden />
              They attended
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-danger"
              loading={busy}
              onClick={() =>
                send(
                  { action: 'attendance', attended: false },
                  'The viewing is marked as a no-show.',
                )
              }
            >
              <UserX aria-hidden />
              They did not come
            </Button>
          </>
        ) : null}

        {status === 'completed' || status === 'no-show' ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPanel(panel === 'follow-up' ? 'none' : 'follow-up')}
          >
            <ClipboardList aria-hidden />
            Add a follow-up
          </Button>
        ) : null}
      </div>

      {awaitingPayment ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          The customer has not paid for this viewing yet, so it cannot be confirmed. The address and
          the directions stay hidden from them until the payment arrives.
        </p>
      ) : null}

      {message ? (
        <p
          role="status"
          className={cn(
            'rounded-xl border px-4 py-3 text-[13px]',
            message.tone === 'error'
              ? 'border-danger/30 bg-danger/5 text-danger'
              : 'border-emerald-300 bg-emerald-50 text-emerald-800',
          )}
        >
          {message.text}
        </p>
      ) : null}

      {panel === 'follow-up' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-surface-canvas p-4">
          <p className="text-[13px] font-semibold text-ink-800">What needs doing?</p>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            placeholder="Call the customer, send the pack, price the offer…"
            className="w-full rounded-lg border border-ink-200 px-3 py-2 text-[13px] outline-none focus:border-emerald-500"
          />
          <Button
            size="sm"
            variant="action"
            disabled={note.trim().length === 0}
            loading={busy}
            onClick={() =>
              send({ action: 'follow-up', note }, 'The task has been added to your list.')
            }
          >
            Add the task
          </Button>
        </div>
      ) : null}
    </div>
  );
}
