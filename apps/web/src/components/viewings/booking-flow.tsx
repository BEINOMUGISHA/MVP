'use client';

import { CalendarDays, Check, Clock, Loader2, MapPin, TicketCheck } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * The booking flow.
 *
 * A customer picks the properties, then the date, then the slot, and then
 * confirms. The four steps are shown one at a time, because a customer who
 * is choosing a date does not want to be choosing a slot at the same time.
 *
 * The slot list comes from the backend, and it is the backend that decides
 * which slots are free: the customer is never offered a slot that another
 * booking already holds.
 */

/** A listing the customer may view. */
export interface BookingProperty {
  id: string;
  title: string;
  district?: string;
  imageUrl?: string | null;
}

/** How many days ahead a customer may book. */
const BOOKING_HORIZON_DAYS = 21;

/** How many properties one booking may carry. */
const MAX_PROPERTIES = 10;

export interface BookingFlowProps {
  /** The listings the customer's pass reaches. */
  properties: BookingProperty[];
  /** The pass to book with. */
  entitlementId: string;
  /** How many credits are still available. */
  availableCredits: number;
  /** Called once the booking has been made. */
  onBooked?: (bookingIds: string[]) => void;
}

export function BookingFlow({
  properties,
  entitlementId,
  availableCredits,
  onBooked,
}: BookingFlowProps) {
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [date, setDate] = React.useState<string | null>(null);
  const [slots, setSlots] = React.useState<
    Array<{ id: string; start: number; end: number; label: string; available: boolean }>
  >([]);
  const [slot, setSlot] = React.useState<{ start: number; end: number; label: string } | null>(
    null,
  );
  const [loadingSlots, setLoadingSlots] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  /** The next three weeks, as local dates. */
  const dates = React.useMemo(() => {
    const today = new Date();
    const days: { key: string; weekday: string; day: string; month: string }[] = [];

    for (let offset = 1; offset <= BOOKING_HORIZON_DAYS; offset += 1) {
      const day = new Date(today);
      day.setDate(today.getDate() + offset);

      days.push({
        key: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(
          day.getDate(),
        ).padStart(2, '0')}`,
        weekday: new Intl.DateTimeFormat('en-UG', { weekday: 'short' }).format(day),
        day: String(day.getDate()),
        month: new Intl.DateTimeFormat('en-UG', { month: 'short' }).format(day),
      });
    }

    return days;
  }, []);

  /** The credits the booking will need. */
  const creditsNeeded = selected.length;

  /** Add or remove a listing from the selection. */
  function toggleProperty(propertyId: string) {
    setError(null);
    setSelected((current) => {
      if (current.includes(propertyId)) {
        return current.filter((id) => id !== propertyId);
      }
      if (current.length >= MAX_PROPERTIES) return current;
      return [...current, propertyId];
    });
  }

  /** Load the slots for the chosen date. */
  React.useEffect(() => {
    if (step !== 3 || !date || selected.length === 0) return;

    let cancelled = false;

    const propertyId = selected[0]!;

    fetch(
      `/api/viewings/slots?propertyId=${encodeURIComponent(propertyId)}&date=${encodeURIComponent(date)}`,
    )
      .then(async (response) => {
        const body = (await response.json()) as { slots?: typeof slots; error?: string };
        if (cancelled) return;
        if (!response.ok) {
          setError(body.error ?? 'The slots could not be loaded.');
          return;
        }
        setSlots(body.slots ?? []);
      })
      .catch(() => {
        if (!cancelled) setError('The slots could not be loaded. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });

    return () => {
      cancelled = true;
    };
  }, [step, date, selected]);

  /** Send the booking. */
  async function submit() {
    if (!date || !slot) return;

    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/viewings/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyIds: selected,
          entitlementId,
          scheduledFor: slot.start,
          slotEnd: slot.end,
        }),
      });

      const body = (await response.json()) as { bookings?: Array<{ id: string }>; error?: string };

      if (!response.ok) {
        setError(body.error ?? 'The viewing could not be booked.');
        return;
      }

      onBooked?.((body.bookings ?? []).map((booking) => booking.id));
    } catch {
      setError('The viewing could not be booked. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const selectedProperties = properties.filter((property) => selected.includes(property.id));

  return (
    <div className="flex flex-col gap-6">
      {/* The steps */}
      <ol className="flex flex-wrap items-center gap-2 text-[12px] font-semibold">
        {(['Properties', 'Date', 'Time', 'Confirm'] as const).map((label, index) => {
          const number = (index + 1) as 1 | 2 | 3 | 4;
          const isCurrent = step === number;
          const isDone = step > number;

          return (
            <li key={label} className="flex items-center gap-2">
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-full text-[11px]',
                  isCurrent || isDone ? 'bg-emerald-800 text-white' : 'bg-ink-100 text-ink-500',
                )}
                aria-hidden
              >
                {isDone ? <Check className="size-3.5" /> : number}
              </span>
              <span className={cn(isCurrent ? 'text-ink-900' : 'text-ink-500')}>{label}</span>
              {index < 3 ? <span className="h-px w-4 bg-ink-200" aria-hidden /> : null}
            </li>
          );
        })}
      </ol>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-[13px] text-danger"
        >
          {error}
        </p>
      ) : null}

      {/* Step one — the properties */}
      {step === 1 ? (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">
              Which properties do you want to see?
            </h2>
            <p className="mt-1 text-[13px] text-ink-500">
              Choose up to {MAX_PROPERTIES}. Each property uses one viewing credit.
            </p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2">
            {properties.map((property) => {
              const isSelected = selected.includes(property.id);

              return (
                <li key={property.id}>
                  <button
                    type="button"
                    onClick={() => toggleProperty(property.id)}
                    aria-pressed={isSelected}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-ink-200 bg-white hover:border-emerald-300',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border',
                        isSelected ? 'border-emerald-700 bg-emerald-700' : 'border-ink-300',
                      )}
                      aria-hidden
                    >
                      {isSelected ? <Check className="size-3.5 text-white" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink-900">
                        {property.title}
                      </span>
                      {property.district ? (
                        <span className="mt-0.5 flex items-center gap-1 text-[12px] text-ink-500">
                          <MapPin className="size-3" aria-hidden />
                          {property.district}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] text-ink-500">
              {selected.length} selected · {creditsNeeded} credit{creditsNeeded === 1 ? '' : 's'}{' '}
              needed · {availableCredits} available
            </p>
            <Button
              variant="action"
              disabled={selected.length === 0 || creditsNeeded > availableCredits}
              onClick={() => setStep(2)}
            >
              Choose a date
            </Button>
          </div>
        </div>
      ) : null}

      {/* Step two — the date */}
      {step === 2 ? (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">Which day suits you?</h2>
            <p className="mt-1 text-[13px] text-ink-500">
              Viewings can be booked up to {BOOKING_HORIZON_DAYS} days ahead.
            </p>
          </div>

          <ul className="flex gap-2 overflow-x-auto pb-2">
            {dates.map((entry) => (
              <li key={entry.key}>
                <button
                  type="button"
                  onClick={() => {
                    setDate(entry.key);
                    setSlot(null);
                    setSlots([]);
                    setLoadingSlots(true);
                    setStep(3);
                  }}
                  className={cn(
                    'flex w-[4.25rem] shrink-0 flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 transition-colors',
                    'border-ink-200 bg-white hover:border-emerald-400 hover:bg-emerald-50',
                  )}
                >
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-500">
                    {entry.weekday}
                  </span>
                  <span className="font-display text-lg font-bold text-ink-900">{entry.day}</span>
                  <span className="text-[11px] text-ink-500">{entry.month}</span>
                </button>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" size="sm" onClick={() => setStep(1)}>
              Back
            </Button>
          </div>
        </div>
      ) : null}

      {/* Step three — the slot */}
      {step === 3 ? (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">What time?</h2>
            <p className="mt-1 text-[13px] text-ink-500">
              These are the slots the agent is free for on the day you chose.
            </p>
          </div>

          {loadingSlots ? (
            <p className="flex items-center gap-2 text-[13px] text-ink-500">
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Loading the slots…
            </p>
          ) : slots.length === 0 ? (
            <p className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-600">
              There are no slots on that day. Please choose another one.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-3">
              {slots.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    disabled={!entry.available}
                    onClick={() =>
                      setSlot({ start: entry.start, end: entry.end, label: entry.label })
                    }
                    className={cn(
                      'flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-[13px] font-semibold transition-colors',
                      !entry.available
                        ? 'cursor-not-allowed border-ink-150 bg-ink-50 text-ink-400 line-through'
                        : slot?.start === entry.start
                          ? 'border-emerald-600 bg-emerald-700 text-white'
                          : 'border-ink-200 bg-white text-ink-800 hover:border-emerald-300 hover:bg-emerald-50',
                    )}
                  >
                    <Clock className="size-3.5" aria-hidden />
                    {entry.label}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" size="sm" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button variant="action" disabled={!slot} onClick={() => setStep(4)}>
              Review the booking
            </Button>
          </div>
        </div>
      ) : null}

      {/* Step four — the confirmation */}
      {step === 4 ? (
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">Check it over</h2>
            <p className="mt-1 text-[13px] text-ink-500">
              The agent will confirm the appointment. You will be told as soon as they do, and the
              address and the directions will open up then.
            </p>
          </div>

          <div className="rounded-xl border border-ink-200 bg-surface-canvas p-4">
            <dl className="flex flex-col gap-3 text-[13px]">
              <div className="flex items-start justify-between gap-4">
                <dt className="flex items-center gap-2 font-semibold text-ink-700">
                  <MapPin className="size-4" aria-hidden />
                  Properties
                </dt>
                <dd className="text-right text-ink-800">
                  {selectedProperties.map((property) => property.title).join(', ')}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-4">
                <dt className="flex items-center gap-2 font-semibold text-ink-700">
                  <CalendarDays className="size-4" aria-hidden />
                  Date
                </dt>
                <dd className="text-right text-ink-800">{date}</dd>
              </div>

              <div className="flex items-start justify-between gap-4">
                <dt className="flex items-center gap-2 font-semibold text-ink-700">
                  <Clock className="size-4" aria-hidden />
                  Time
                </dt>
                <dd className="text-right text-ink-800">{slot?.label}</dd>
              </div>

              <div className="flex items-start justify-between gap-4">
                <dt className="flex items-center gap-2 font-semibold text-ink-700">
                  <TicketCheck className="size-4" aria-hidden />
                  Credits
                </dt>
                <dd className="text-right">
                  <Badge variant="soft" size="md">
                    {creditsNeeded} credit{creditsNeeded === 1 ? '' : 's'}
                  </Badge>
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="outline" size="sm" onClick={() => setStep(3)}>
              Back
            </Button>
            <Button variant="action" loading={submitting} onClick={submit}>
              Request the viewing
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
