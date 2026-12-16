'use client';

import {
  CalendarClock,
  CheckCheck,
  Compass,
  CreditCard,
  Loader2,
  MessageSquarePlus,
  XCircle,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * What a customer can do with a viewing.
 *
 * The actions offered depend on where the booking is: a requested viewing is
 * waiting for the agent, a confirmed one can be acknowledged, moved or
 * called off, and a completed one can be rated.
 */
export interface ViewingActionsProps {
  bookingId: string;
  status:
    | 'requested'
    | 'confirmed'
    | 'in-progress'
    | 'completed'
    | 'cancelled'
    | 'no-show'
    | 'rescheduled';
  /** Whether the customer has acknowledged the appointment. */
  hasAcknowledged: boolean;
  /** Whether the customer has already left feedback. */
  hasFeedback: boolean;
  /** The listing the viewing is for, so the slots can be looked up. */
  propertyId: string;
  /** Called when a change has been made, so the page can refresh. */
  onChanged?: () => void;
}

/** A slot on offer. */
interface SlotOption {
  id: string;
  start: number;
  end: number;
  label: string;
  available: boolean;
}

export function ViewingActions({
  bookingId,
  status,
  hasAcknowledged,
  hasFeedback,
  propertyId,
  onChanged,
}: ViewingActionsProps) {
  const router = useRouter();
  const [panel, setPanel] = React.useState<'none' | 'reschedule' | 'cancel' | 'feedback'>('none');
  const [decisionResult, setDecisionResult] = React.useState<{
    decision: 'ready-to-pay' | 'view-another';
    transactionId: string | null;
    landlordNotified: boolean;
    noExtraFeeEligible: boolean;
    creditsRemaining: number;
    browseUrl: string;
  } | null>(null);
  const [date, setDate] = React.useState<string | null>(null);
  const [slots, setSlots] = React.useState<SlotOption[]>([]);
  const [slot, setSlot] = React.useState<SlotOption | null>(null);
  const [reason, setReason] = React.useState('');
  const [rating, setRating] = React.useState(5);
  const [comment, setComment] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{ tone: 'error' | 'success'; text: string } | null>(
    null,
  );

  /** The next three weeks, as local dates. */
  const dates = React.useMemo(() => {
    const today = new Date();
    const days: { key: string; label: string }[] = [];

    for (let offset = 1; offset <= 21; offset += 1) {
      const day = new Date(today);
      day.setDate(today.getDate() + offset);

      days.push({
        key: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(
          day.getDate(),
        ).padStart(2, '0')}`,
        label: new Intl.DateTimeFormat('en-UG', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
        }).format(day),
      });
    }

    return days;
  }, []);

  /** Load the slots for a date. */
  React.useEffect(() => {
    if (panel !== 'reschedule' || !date) return;

    let cancelled = false;

    fetch(
      `/api/viewings/slots?propertyId=${encodeURIComponent(propertyId)}&date=${encodeURIComponent(date)}`,
    )
      .then(async (response) => {
        const body = (await response.json()) as { slots?: SlotOption[] };
        if (cancelled) return;
        setSlots(body.slots ?? []);
        setSlot(null);
      })
      .catch(() => {
        if (!cancelled) setMessage({ tone: 'error', text: 'The slots could not be loaded.' });
      });

    return () => {
      cancelled = true;
    };
  }, [panel, date, propertyId]);

  /** Send an action to the backend. */
  async function send(body: Record<string, unknown>, successText: string) {
    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/viewings/${encodeURIComponent(bookingId)}`, {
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

  /** Leave feedback on a viewing that has happened. */
  async function sendFeedback() {
    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/viewings/${encodeURIComponent(bookingId)}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, comment }),
      });

      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        setMessage({ tone: 'error', text: result.error ?? 'The feedback was not saved.' });
        return;
      }

      setMessage({ tone: 'success', text: 'Thank you — that has been sent to the agent.' });
      setPanel('none');
      onChanged?.();
    } catch {
      setMessage({ tone: 'error', text: 'The feedback was not saved.' });
    } finally {
      setBusy(false);
    }
  }

  /** Step 09-10: customer chooses Ready to Pay or View Another Property after viewing. */
  async function submitDecision(decision: 'ready-to-pay' | 'view-another') {
    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch(`/api/viewings/${encodeURIComponent(bookingId)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });

      const body = (await response.json()) as {
        result?: {
          decision: 'ready-to-pay' | 'view-another';
          transactionId: string | null;
          landlordNotified: boolean;
          noExtraFeeEligible: boolean;
          creditsRemaining: number;
          browseUrl: string;
        };
        error?: string;
      };

      if (!response.ok || !body.result) {
        setMessage({
          tone: 'error',
          text: body.error ?? 'Could not record your choice. Please try again.',
        });
        return;
      }

      setDecisionResult(body.result);
      setMessage({
        tone: 'success',
        text:
          decision === 'ready-to-pay'
            ? body.result.landlordNotified
              ? 'Agent and landlord notified that you are ready to pay.'
              : 'Agent notified that you are ready to pay and will prepare your final agreement.'
            : body.result.noExtraFeeEligible
              ? `Viewing pass active (${body.result.creditsRemaining} credit remaining) — choose your next property with no extra viewing fee.`
              : 'Explore other verified properties ready to tour.',
      });
      onChanged?.();

      if (decision === 'ready-to-pay' && body.result.transactionId) {
        router.push(`/deals/${body.result.transactionId}`);
      } else if (decision === 'view-another') {
        router.push(body.result.browseUrl);
      }
    } catch {
      setMessage({ tone: 'error', text: 'Could not record your choice. Check your connection.' });
    } finally {
      setBusy(false);
    }
  }

  const canAcknowledge = status === 'confirmed' && !hasAcknowledged;
  const canMove = status === 'requested' || status === 'confirmed' || status === 'rescheduled';
  const canCancel = status === 'requested' || status === 'confirmed' || status === 'rescheduled';
  const canRate = status === 'completed' && !hasFeedback;
  const canDecideAfterViewing =
    status === 'confirmed' || status === 'in-progress' || status === 'completed';

  if (status === 'cancelled' || status === 'no-show') {
    return (
      <p className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-500">
        This viewing is over, so there is nothing more to do with it.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {canAcknowledge ? (
          <Button
            size="sm"
            variant="primary"
            loading={busy}
            onClick={() => send({ action: 'acknowledge' }, 'Thank you — the agent has been told.')}
          >
            <CheckCheck aria-hidden />I will be there
          </Button>
        ) : null}

        {canMove ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPanel(panel === 'reschedule' ? 'none' : 'reschedule')}
          >
            <CalendarClock aria-hidden />
            Move the time
          </Button>
        ) : null}

        {canRate ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPanel(panel === 'feedback' ? 'none' : 'feedback')}
          >
            <MessageSquarePlus aria-hidden />
            Leave feedback
          </Button>
        ) : null}

        {canCancel ? (
          <Button
            size="sm"
            variant="outline"
            className="text-danger"
            onClick={() => setPanel(panel === 'cancel' ? 'none' : 'cancel')}
          >
            <XCircle aria-hidden />
            Cancel
          </Button>
        ) : null}
      </div>

      {canDecideAfterViewing ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <p className="text-[12px] font-bold uppercase tracking-wide text-emerald-900">
            Choose after viewing
          </p>
          <p className="mt-1 text-[12px] text-ink-600">
            Done touring the property? Let your agent and landlord know whether you want to proceed
            to final payment or browse another property.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="action"
              disabled={busy}
              onClick={() => void submitDecision('ready-to-pay')}
            >
              <CreditCard aria-hidden />
              Ready to Pay
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void submitDecision('view-another')}
            >
              <Compass aria-hidden />
              View Another Property — No extra viewing fee
            </Button>
          </div>
          {decisionResult?.transactionId ? (
            <p className="mt-2 text-[12px] font-semibold text-emerald-800">
              Deal created — redirecting to final payment…
            </p>
          ) : null}
        </div>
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

      {panel === 'reschedule' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-surface-canvas p-4">
          <p className="text-[13px] font-semibold text-ink-800">Pick another time</p>

          <ul className="flex gap-2 overflow-x-auto pb-1">
            {dates.map((entry) => (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={() => setDate(entry.key)}
                  className={cn(
                    'shrink-0 rounded-lg border px-3 py-2 text-[12px] font-semibold transition-colors',
                    date === entry.key
                      ? 'border-emerald-600 bg-emerald-700 text-white'
                      : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-300',
                  )}
                >
                  {entry.label}
                </button>
              </li>
            ))}
          </ul>

          {date ? (
            slots.length > 0 ? (
              <ul className="grid gap-2 sm:grid-cols-3">
                {slots.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      disabled={!entry.available}
                      onClick={() => setSlot(entry)}
                      className={cn(
                        'w-full rounded-lg border px-3 py-2 text-[12px] font-semibold transition-colors',
                        !entry.available
                          ? 'cursor-not-allowed border-ink-150 bg-ink-50 text-ink-400 line-through'
                          : slot?.start === entry.start
                            ? 'border-emerald-600 bg-emerald-700 text-white'
                            : 'border-ink-200 bg-white text-ink-800 hover:border-emerald-300',
                      )}
                    >
                      {entry.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-ink-500">There are no slots on that day.</p>
            )
          ) : (
            <p className="text-[13px] text-ink-500">Choose a day first.</p>
          )}

          <Button
            size="sm"
            variant="action"
            disabled={!slot || busy}
            loading={busy}
            onClick={() =>
              send(
                {
                  action: 'reschedule',
                  scheduledFor: slot!.start,
                  slotEnd: slot!.end,
                  slot: 'afternoon',
                },
                'The new time has been asked for. The agent will confirm it.',
              )
            }
          >
            Ask for this time
          </Button>
        </div>
      ) : null}

      {panel === 'cancel' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-surface-canvas p-4">
          <p className="text-[13px] font-semibold text-ink-800">Cancel this viewing</p>
          <p className="text-[12px] text-ink-500">
            The credit comes back to your wallet, so you can book another time.
          </p>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            placeholder="Why are you cancelling? (optional)"
            className="w-full rounded-lg border border-ink-200 px-3 py-2 text-[13px] outline-none focus:border-emerald-500"
          />
          <Button
            size="sm"
            variant="outline"
            className="text-danger"
            loading={busy}
            onClick={() => send({ action: 'cancel', reason }, 'The viewing has been cancelled.')}
          >
            Cancel the viewing
          </Button>
        </div>
      ) : null}

      {panel === 'feedback' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-surface-canvas p-4">
          <p className="text-[13px] font-semibold text-ink-800">How was the viewing?</p>

          <div className="flex gap-2" role="group" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                aria-pressed={rating === value}
                className={cn(
                  'size-9 rounded-lg border text-[13px] font-bold transition-colors',
                  rating === value
                    ? 'border-emerald-600 bg-emerald-700 text-white'
                    : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-300',
                )}
              >
                {value}
              </button>
            ))}
          </div>

          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={3}
            placeholder="What did you think? (optional)"
            className="w-full rounded-lg border border-ink-200 px-3 py-2 text-[13px] outline-none focus:border-emerald-500"
          />

          <Button size="sm" variant="action" loading={busy} onClick={sendFeedback}>
            Send the feedback
          </Button>
        </div>
      ) : null}

      {busy && panel === 'none' ? (
        <p className="flex items-center gap-2 text-[12px] text-ink-500">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Saving…
        </p>
      ) : null}
    </div>
  );
}
