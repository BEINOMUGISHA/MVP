'use client';

import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  Loader2,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  TicketCheck,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { TextAreaField, TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { DirectionsPanel } from '@/components/viewings/directions-panel';
import type { MapLocation } from '@/lib/data/types';
import { cn } from '@/lib/utils';

/**
 * The viewing journey.
 *
 * This is the last minute of the customer's time on the platform, so it is
 * built as four short steps and no more:
 *
 *   1. **When** — pick a day and a time.
 *   2. **Who** — a name and a number, so the agent can reach them.
 *   3. **Pay** — mobile money, where the listing charges a fee.
 *   4. **Done** — the reference, the appointment and the directions.
 *
 * No step asks the customer to make an account. A customer who has never
 * signed in is given a reference code instead, and the code is what they show
 * at the gate and what unlocks the directions.
 *
 * The price is never shown from a request: it comes from the listing, and the
 * backend reads it from there. The customer cannot negotiate it in the client.
 */

/** How many days ahead a customer may book. */
const BOOKING_HORIZON_DAYS = 21;

/** A slot the customer may choose. */
interface Slot {
  id: string;
  start: number;
  end: number;
  label: string;
  period: 'morning' | 'afternoon' | 'evening';
  available: boolean;
}

/** What the backend says once the journey is done. */
interface Journey {
  bookingId: string;
  accessCode: string;
  confirmed: boolean;
  directionsUnlocked: boolean;
  fee: number;
  currency: string;
  isFree: boolean;
  slot: { scheduledFor: number; slotEnd: number; period: string; date: string };
  property: { id: string; title: string };
  agent: { id: string; name: string; phone: string | null };
  payment: {
    id: string;
    reference: string;
    providerLabel: string;
    status: string;
    amount: number;
    currency: string;
    instruction?: { kind: string; message?: string; dial?: string; url?: string } | null;
    failureReason?: string | null;
  } | null;
  receipt?: {
    receiptNumber: string;
    reference: string;
    providerLabel: string;
    amount: number;
    currency: string;
    paidAt: number;
  } | null;
}

export interface ViewingJourneyProps {
  /** The listing being viewed. */
  propertyId: string;
  propertyTitle: string;
  /** What the agency charges for one viewing, in shillings. Zero means free. */
  viewingFee: number;
  /** The currency the fee is quoted in. */
  currency: string;
  /** The agent who will host the viewing. */
  agentName?: string | null;
  agentPhone?: string | null;
  /** The customer, when they are signed in. */
  customer?: { name?: string | null; phone?: string | null; email?: string | null } | null;
}

/** The steps, in order. */
const STEPS = ['time', 'details', 'pay', 'done'] as const;

/** The date a slot falls on, written the way a person would write it. */
const LONG_DATE = new Intl.DateTimeFormat('en-UG', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

/**
 * The ways a customer can pay.
 *
 * Mobile money is the one that matters: it is how a customer in Uganda pays,
 * and it needs nothing but the phone they already gave their number on.
 *
 * Flutterwave reaches both mobile money and cards behind one checkout, and on
 * a deployment without an MTN or Airtel subscription of its own it is the only
 * one of these that takes real money.
 */
const PAYMENT_PROVIDERS = [
  { key: 'flutterwave' as const, label: 'Mobile money or card' },
  { key: 'mtn-momo' as const, label: 'MTN Mobile Money' },
  { key: 'airtel-money' as const, label: 'Airtel Money' },
];

type Step = (typeof STEPS)[number];

/** A key that makes a retry the same booking rather than a second one. */
function requestKey(): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 18);

  return `web-${random}`;
}

export function ViewingJourney({
  propertyId,
  propertyTitle,
  viewingFee,
  currency,
  agentName,
  agentPhone,
  customer,
}: ViewingJourneyProps) {
  const [step, setStep] = React.useState<Step>('time');
  const [date, setDate] = React.useState<string | null>(null);
  const [slots, setSlots] = React.useState<Slot[]>([]);
  /** The day the slots on hand belong to. */
  const [slotsFor, setSlotsFor] = React.useState<string | null>(null);
  const [slot, setSlot] = React.useState<Slot | null>(null);

  /** Whether the times are still on their way. */
  const loadingSlots = date !== null && date !== slotsFor;

  const [name, setName] = React.useState(customer?.name ?? '');
  const [phone, setPhone] = React.useState(customer?.phone ?? '');
  const [email, setEmail] = React.useState(customer?.email ?? '');
  const [notes, setNotes] = React.useState('');
  const [provider, setProvider] = React.useState<'flutterwave' | 'mtn-momo' | 'airtel-money'>(
    'flutterwave',
  );

  const router = useRouter();
  const [journey, setJourney] = React.useState<Journey | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [checking, setChecking] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);

  /**
   * The map of the viewing.
   *
   * It is asked for with the customer's reference, so the server decides whether
   * the address they see is the real one. Before the agent has confirmed, that
   * answer is an approximate point with a circle around it.
   */
  const [map, setMap] = React.useState<MapLocation | null>(null);

  /** The key that makes a retry the same booking. */
  const keyRef = React.useRef<string>(requestKey());

  const isFree = viewingFee <= 0;

  /**
   * The checkout to send the customer to, when the provider hosts one.
   *
   * It is read once here rather than inside the button's handler, because a
   * handler cannot rely on the narrowing the step's guard gives it.
   */
  const checkoutUrl =
    journey?.payment?.instruction?.kind === 'redirect' ? journey.payment.instruction.url : null;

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

  /** Load the slots for the chosen date. */
  React.useEffect(() => {
    if (!date) return;

    let cancelled = false;

    fetch(
      `/api/viewings/slots?propertyId=${encodeURIComponent(propertyId)}&date=${encodeURIComponent(date)}`,
    )
      .then(async (response) => {
        const body = (await response.json()) as { slots?: Slot[]; error?: string };
        if (cancelled) return;

        if (!response.ok) {
          setError(body.error ?? 'The times could not be loaded.');
          setSlots([]);
          setSlotsFor(date);
          return;
        }

        setSlots(body.slots ?? []);
        setSlotsFor(date);
      })
      .catch(() => {
        if (cancelled) return;
        setError('The times could not be loaded. Check your connection.');
        setSlots([]);
        setSlotsFor(date);
      });

    return () => {
      cancelled = true;
    };
  }, [date, propertyId]);

  /**
   * Load the map of the viewing.
   *
   * The gate on the address lives on the server, and only on the server: this
   * asks for the map view with the customer's reference, and the server decides
   * whether that reference entitles them to the true address or only to an
   * approximate point. Asking for it before the agent has confirmed is
   * therefore safe — an unconfirmed customer gets the approximate point with
   * the circle that shows how far it might be, which is exactly what the
   * backend is built to give.
   */
  React.useEffect(() => {
    if (!journey?.accessCode) return;

    let cancelled = false;

    fetch(
      `/api/viewings/map?propertyId=${encodeURIComponent(propertyId)}&accessCode=${encodeURIComponent(
        journey.accessCode,
      )}`,
    )
      .then(async (response) => {
        const body = (await response.json()) as { location?: MapLocation };
        if (cancelled) return;

        if (response.ok && body.location) {
          setMap(body.location);
        }
      })
      .catch(() => {
        // The map is a convenience. The address and the link to Google Maps
        // are below either way.
      });

    return () => {
      cancelled = true;
    };
  }, [journey?.accessCode, propertyId]);

  /** Arrange the viewing, and start the payment where there is one. */
  async function arrange() {
    if (!slot) return;

    setBusy(true);
    setError(null);

    try {
      const response = await fetch('/api/viewings/journey', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          propertyId,
          scheduledFor: slot.start,
          slotEnd: slot.end,
          slot: slot.period,
          name,
          phone,
          email: email || undefined,
          notes: notes || undefined,
          provider,
          requestId: keyRef.current,
        }),
      });

      const body = (await response.json()) as { journey?: Journey; error?: string };

      if (!response.ok || !body.journey) {
        setError(body.error ?? 'The viewing could not be arranged. Please try again.');
        return;
      }

      setJourney(body.journey);
      setStep(body.journey.payment ? 'pay' : 'done');
    } catch {
      setError('The viewing could not be arranged. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  /** Ask whether the money has arrived. */
  async function checkPayment() {
    if (!journey?.accessCode) return;

    setChecking(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/viewings/access?code=${encodeURIComponent(journey.accessCode)}&propertyId=${encodeURIComponent(
          propertyId,
        )}`,
      );

      const body = (await response.json()) as { journey?: Journey; error?: string };

      if (!response.ok || !body.journey) {
        setError(body.error ?? 'We could not check the payment yet.');
        return;
      }

      setJourney(body.journey);

      if (body.journey.confirmed) {
        setStep('done');
      }
    } catch {
      setError('We could not check the payment. Check your connection and try again.');
    } finally {
      setChecking(false);
    }
  }

  /** Copy the reference code, so it can be read over the phone. */
  async function copyCode() {
    if (!journey?.accessCode) return;

    try {
      await navigator.clipboard.writeText(journey.accessCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('The reference could not be copied. Write it down instead.');
    }
  }

  /** Open the route in Google Maps. */
  async function openDirections() {
    if (!journey) return;

    try {
      const response = await fetch(
        `/api/viewings/navigation?propertyId=${encodeURIComponent(propertyId)}&accessCode=${encodeURIComponent(
          journey.accessCode,
        )}`,
      );

      const body = (await response.json()) as {
        navigation?: { deepLink: string; webUrl: string };
        error?: string;
      };

      if (!response.ok || !body.navigation) {
        setError(body.error ?? 'The directions could not be worked out.');
        return;
      }

      const targetUrl = body.navigation.webUrl || body.navigation.deepLink;
      if (targetUrl) {
        window.open(targetUrl, '_blank', 'noopener');
      }
    } catch {
      setError('The directions could not be worked out. Check your connection and try again.');
    }
  }

  const stepIndex = STEPS.indexOf(step);

  return (
    <div className="flex flex-col gap-6">
      {/* The progress rail. */}
      <ol className="flex items-center gap-2" aria-label="Progress">
        {STEPS.map((name, index) => {
          const done = index < stepIndex;
          const current = index === stepIndex;

          return (
            <li key={name} className="flex flex-1 items-center gap-2">
              <span
                aria-current={current ? 'step' : undefined}
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                  done && 'bg-emerald-900 text-white',
                  current && 'bg-green-600 text-white',
                  !done && !current && 'bg-ink-100 text-ink-500',
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden /> : index + 1}
              </span>
              <span
                className={cn(
                  'hidden text-[12px] font-semibold sm:block',
                  current ? 'text-ink-900' : 'text-ink-500',
                )}
              >
                {name === 'time'
                  ? 'When'
                  : name === 'details'
                    ? 'Your details'
                    : name === 'pay'
                      ? 'Pay'
                      : 'Done'}
              </span>
              {index < STEPS.length - 1 ? (
                <span
                  aria-hidden
                  className={cn('h-px flex-1', done ? 'bg-emerald-900' : 'bg-ink-200')}
                />
              ) : null}
            </li>
          );
        })}
      </ol>

      {error ? (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-[13px] font-medium text-danger"
        >
          {error}
        </p>
      ) : null}

      {/* 1 — When. */}
      {step === 'time' ? (
        <section className="flex flex-col gap-5">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">
              When would you like to visit?
            </h2>
            <p className="mt-1 text-[13px] text-ink-600">
              These are the times {agentName ?? 'the agent'} has open for this property.
            </p>
          </div>

          <div className="-mx-1 overflow-x-auto px-1 pb-1">
            <div className="flex gap-2">
              {dates.map((day) => {
                const active = day.key === date;

                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => {
                      setDate(day.key);
                      setSlot(null);
                    }}
                    aria-pressed={active}
                    className={cn(
                      'flex w-16 shrink-0 flex-col items-center rounded-xl border px-2 py-2.5 transition-colors',
                      active
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-300',
                    )}
                  >
                    <span className="text-[11px] font-semibold uppercase">{day.weekday}</span>
                    <span className="font-display text-lg font-bold leading-tight">{day.day}</span>
                    <span className="text-[11px] opacity-80">{day.month}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {date ? (
            <div>
              <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-ink-800">
                <Clock className="size-4 text-ink-400" aria-hidden />
                Available times
              </h3>

              {loadingSlots ? (
                <p className="flex items-center gap-2 text-[13px] text-ink-500">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Loading the times…
                </p>
              ) : slots.filter((option) => option.available).length === 0 ? (
                <p className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-600">
                  No times are free on this day. Try another date.
                </p>
              ) : (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {slots
                    .filter((option) => option.available)
                    .map((option) => {
                      const active = slot?.id === option.id;

                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => setSlot(option)}
                          aria-pressed={active}
                          className={cn(
                            'rounded-lg border px-3 py-2.5 text-[13px] font-semibold transition-colors',
                            active
                              ? 'border-green-600 bg-green-600 text-white'
                              : 'border-ink-200 bg-white text-ink-800 hover:border-emerald-300',
                          )}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[13px] text-ink-500">Choose a day to see the times.</p>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-ink-200 pt-5">
            <p className="text-[13px] text-ink-600">
              {isFree ? (
                <span className="flex items-center gap-1.5">
                  <TicketCheck className="size-4 text-emerald-700" aria-hidden />
                  This viewing is free
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <Wallet className="size-4 text-emerald-700" aria-hidden />
                  Viewing fee:{' '}
                  <strong className="text-ink-900">
                    {viewingFee.toLocaleString('en-UG')} {currency}
                  </strong>
                </span>
              )}
            </p>

            <Button variant="action" size="lg" disabled={!slot} onClick={() => setStep('details')}>
              Continue
            </Button>
          </div>
        </section>
      ) : null}

      {/* 2 — Who. */}
      {step === 'details' ? (
        <section className="flex flex-col gap-5">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">How can we reach you?</h2>
            <p className="mt-1 text-[13px] text-ink-600">
              No account needed. We only use this to confirm the viewing and to send you the
              directions.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              id="journey-name"
              label="Your name"
              required
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Beino Mugisha"
            />
            <TextField
              id="journey-phone"
              label="Phone number"
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              hint="Used for the confirmation and the payment."
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="0772 123 456"
            />
            <TextField
              id="journey-email"
              label="Email"
              type="email"
              autoComplete="email"
              required={provider === 'flutterwave'}
              hint={
                provider === 'flutterwave'
                  ? 'Flutterwave sends your receipt to this address.'
                  : 'Optional — for the receipt.'
              }
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
            <TextAreaField
              id="journey-notes"
              label="Anything the agent should know?"
              rows={2}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Optional"
            />
          </div>

          {slot ? (
            <div className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3">
              <p className="flex items-start gap-2 text-[13px] text-ink-700">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <span>
                  <span className="font-semibold text-ink-900">{slot.label}</span> ·{' '}
                  {LONG_DATE.format(new Date(slot.start))}
                  <span className="mt-0.5 block text-[12px] text-ink-500">{propertyTitle}</span>
                </span>
              </p>
            </div>
          ) : null}

          {!isFree ? (
            <fieldset className="rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3">
              <legend className="text-[13px] font-semibold text-ink-800">
                How would you like to pay?
              </legend>

              <div className="mt-2 grid grid-cols-2 gap-2">
                {PAYMENT_PROVIDERS.map((option) => {
                  const active = provider === option.key;

                  return (
                    <button
                      key={option.key}
                      type="button"
                      onClick={() => setProvider(option.key)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-lg border px-3 py-2.5 text-[13px] font-semibold transition-colors',
                        active
                          ? 'border-emerald-900 bg-emerald-900 text-white'
                          : 'border-ink-200 bg-white text-ink-800 hover:border-emerald-300',
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              <p className="mt-2 text-[12px] text-ink-500">
                The money comes from {phone}. You will approve it on your phone.
              </p>
            </fieldset>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-ink-200 pt-5">
            <Button variant="ghost" onClick={() => setStep('time')}>
              Back
            </Button>

            <Button
              variant="action"
              size="lg"
              loading={busy}
              loadingText="Arranging…"
              disabled={name.trim().length < 2 || phone.trim().length === 0}
              onClick={arrange}
            >
              {isFree
                ? 'Request this viewing'
                : `Pay ${viewingFee.toLocaleString('en-UG')} ${currency}`}
            </Button>
          </div>
        </section>
      ) : null}

      {/* 3 — Pay. */}
      {step === 'pay' && journey?.payment ? (
        <section className="flex flex-col gap-5">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">Almost there</h2>
            <p className="mt-1 text-[13px] text-ink-600">
              {journey.payment.instruction?.kind === 'redirect'
                ? 'Pay on the secure checkout. The booking is held for you while you do it.'
                : 'Approve the payment on your phone. The booking is held for you while you do it.'}
            </p>
          </div>

          {journey.receipt ? (
            <div className="rounded-xl border border-emerald-300 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-900">
                  <Check className="size-3.5" aria-hidden />
                  Receipt confirmed
                </span>
                <span className="text-[12px] font-semibold tabular-nums text-ink-600">
                  {journey.receipt.receiptNumber}
                </span>
              </div>
              <dl className="mt-3 grid gap-2 text-[13px] sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] text-ink-500">Amount paid</dt>
                  <dd className="font-bold text-ink-900">
                    {journey.receipt.amount.toLocaleString('en-UG')} {journey.receipt.currency}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-500">Method</dt>
                  <dd className="font-semibold text-ink-800">{journey.receipt.providerLabel}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-500">Payment reference</dt>
                  <dd className="font-mono text-[12px] text-ink-700">
                    {journey.receipt.reference}
                  </dd>
                </div>
              </dl>
            </div>
          ) : null}

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[13px] font-semibold text-ink-800">Viewing fee</span>
              <span className="font-display text-xl font-bold text-ink-900">
                {journey.payment.amount.toLocaleString('en-UG')} {journey.payment.currency}
              </span>
            </div>

            {journey.payment.instruction ? (
              <p className="mt-3 flex items-start gap-2 text-[13px] leading-relaxed text-ink-700">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
                <span>
                  {journey.payment.instruction.message}
                  {journey.payment.instruction.dial ? (
                    <span className="mt-1 block font-semibold text-ink-900">
                      Dial {journey.payment.instruction.dial} on your{' '}
                      {journey.payment.providerLabel} phone.
                    </span>
                  ) : null}
                </span>
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-3">
            {checkoutUrl ? (
              <Button
                variant="action"
                size="lg"
                onClick={() => window.open(checkoutUrl, '_blank', 'noopener,noreferrer')}
              >
                <ShieldCheck aria-hidden />
                Pay securely with {journey.payment.providerLabel}
              </Button>
            ) : null}

            <Button variant="action" size="lg" loading={checking} onClick={checkPayment}>
              {checking ? 'Checking…' : 'I have paid'}
            </Button>

            <p className="text-center text-[12px] text-ink-500">
              Your reference is{' '}
              <span className="font-semibold text-ink-800">{journey.accessCode}</span>. Keep it —
              you show it when you arrive.
            </p>
          </div>
        </section>
      ) : null}

      {/* 4 — Done. */}
      {step === 'done' && journey ? (
        <section className="flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-900 text-white">
              <Check className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-h5 font-bold text-ink-900">
                {journey.confirmed
                  ? 'Your viewing is confirmed'
                  : isFree
                    ? 'Your viewing is requested'
                    : 'Your viewing is booked'}
              </h2>
              <p className="mt-1 text-[13px] text-ink-600">
                {journey.confirmed
                  ? 'The address and the directions are yours. Open them below when you set off.'
                  : isFree
                    ? 'The agent will confirm the slot shortly. Your reference is below.'
                    : 'We are waiting for the payment to clear. Your reference is below.'}
              </p>
            </div>
          </div>

          {journey.receipt ? (
            <div className="rounded-xl border border-emerald-300 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-900">
                  <Check className="size-3.5" aria-hidden />
                  Receipt confirmed
                </span>
                <span className="text-[12px] font-semibold tabular-nums text-ink-600">
                  {journey.receipt.receiptNumber}
                </span>
              </div>
              <dl className="mt-3 grid gap-2 text-[13px] sm:grid-cols-3">
                <div>
                  <dt className="text-[11px] text-ink-500">Amount paid</dt>
                  <dd className="font-bold text-ink-900">
                    {journey.receipt.amount.toLocaleString('en-UG')} {journey.receipt.currency}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-500">Method</dt>
                  <dd className="font-semibold text-ink-800">{journey.receipt.providerLabel}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-ink-500">Payment reference</dt>
                  <dd className="font-mono text-[12px] text-ink-700">
                    {journey.receipt.reference}
                  </dd>
                </div>
              </dl>
            </div>
          ) : null}

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-emerald-800">
              Your reference
            </p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <span className="font-display text-2xl font-bold tracking-[0.08em] text-ink-900">
                {journey.accessCode}
              </span>
              <Button variant="outline" size="sm" onClick={copyCode}>
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                {copied ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <p className="mt-2 text-[12px] text-ink-600">
              Show this at the gate. It is also how you find this viewing again.
            </p>
          </div>

          <dl className="flex flex-col gap-3 rounded-xl border border-ink-200 bg-white p-4 text-[13px]">
            <div className="flex items-start gap-2">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
              <div>
                <dt className="sr-only">When</dt>
                <dd className="font-semibold text-ink-900">
                  {LONG_DATE.format(new Date(journey.slot.scheduledFor))} at {journey.slot.period}
                </dd>
              </div>
            </div>

            {journey.agent.name ? (
              <div className="flex items-start gap-2">
                <Phone className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="sr-only">Agent</dt>
                  <dd className="text-ink-800">
                    {journey.agent.name}
                    {(journey.agent.phone ?? agentPhone) ? (
                      <a
                        href={`tel:${journey.agent.phone ?? agentPhone}`}
                        className="ml-2 font-semibold text-emerald-700 hover:text-emerald-900"
                      >
                        {journey.agent.phone ?? agentPhone}
                      </a>
                    ) : null}
                  </dd>
                </div>
              </div>
            ) : null}
          </dl>

          {map?.location ? (
            <div className="flex flex-col gap-3">
              <div>
                <h2 className="font-display text-h5 font-bold text-ink-900">Your directions</h2>
                <p className="mt-1 text-[13px] text-ink-600">
                  Pick how you are getting there. The route is drawn from where you are, and one tap
                  opens turn-by-turn navigation in Google Maps.
                </p>

                {map.precision === 'approximate' ? (
                  <p className="mt-2 flex items-start gap-2 rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-600">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                    <span>
                      The pin on the map is an approximate position — the circle around it shows the
                      area the property may really be in. The exact address opens once{' '}
                      {journey.isFree ? 'the agent confirms your slot' : 'your payment clears'}, and
                      the route below leads to the same place either way.
                    </span>
                  </p>
                ) : null}
              </div>

              <DirectionsPanel
                location={map.location}
                meetingPoint={
                  map.meetingPoint
                    ? {
                        latitude: map.meetingPoint.latitude,
                        longitude: map.meetingPoint.longitude,
                        precision: map.meetingPoint.precision,
                        radiusMeters: map.meetingPoint.radiusMeters,
                        label: map.meetingPoint.label,
                      }
                    : undefined
                }
                propertyId={propertyId}
                bookingId={journey.bookingId}
                accessCode={journey.accessCode}
                navigationUrl={map.navigation?.webUrl ?? map.directionsUrl ?? undefined}
              />

              <Button variant="action" size="lg" onClick={openDirections}>
                <Navigation aria-hidden />
                Open directions in Google Maps
              </Button>
            </div>
          ) : (
            <p className="flex items-start gap-2 rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] text-ink-600">
              <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
              <span>
                The exact address opens once{' '}
                {journey.isFree ? 'the agent confirms your slot' : 'your payment clears'}. You will
                get a message, and the reference above brings the booking back at any time.
              </span>
            </p>
          )}

          {journey.confirmed ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="text-[12px] font-bold uppercase tracking-wide text-emerald-900">
                After your visit
              </p>
              <p className="mt-1 text-[13px] text-ink-600">
                Ready to rent or buy {journey.property.title}, or want to inspect another home?
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="action"
                  size="sm"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError(null);
                    try {
                      const response = await fetch(
                        `/api/viewings/${encodeURIComponent(journey.bookingId)}/decision`,
                        {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            decision: 'ready-to-pay',
                            accessCode: journey.accessCode,
                          }),
                        },
                      );
                      const body = (await response.json()) as {
                        result?: { transactionId: string | null; landlordNotified: boolean };
                        error?: string;
                      };
                      if (!response.ok || !body.result) {
                        setError(body.error ?? 'Could not notify the agent right now.');
                        return;
                      }
                      if (body.result.transactionId) {
                        router.push(`/deals/${body.result.transactionId}`);
                      } else {
                        setError(
                          'Agent and landlord notified! Sign in anytime to complete final payment.',
                        );
                      }
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Ready to Pay
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/listings">View Another Property — No extra fee with pass</Link>
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
