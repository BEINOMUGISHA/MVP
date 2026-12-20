'use client';

import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MapPin,
  TicketCheck,
} from 'lucide-react';
import * as React from 'react';

import { TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { SystemReceipt } from '@/components/payments/system-receipt';

interface ViewingJourney {
  bookingId: string;
  accessCode: string;
  confirmed: boolean;
  directionsUnlocked: boolean;
  fee: number;
  currency: string;
  isFree: boolean;
  paymentState: 'free' | 'paid' | 'unpaid';
  slot: { scheduledFor: number; period: string };
  property: { id: string; title: string };
  agent: { name: string; phone: string | null };
  receipt?: {
    receiptNumber: string;
    reference: string;
    providerLabel: string;
    amount: number;
    currency: string;
    paidAt: number;
  } | null;
}

/** Let a guest recover their booking with the reference code they received. */
export function ViewingAccessLookup({ initialCode = '' }: { initialCode?: string }) {
  const [code, setCode] = React.useState(initialCode);
  const [journey, setJourney] = React.useState<ViewingJourney | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [directionsBusy, setDirectionsBusy] = React.useState(false);

  const lookup = React.useCallback(async (value: string) => {
    const normalized = value.trim().toUpperCase();
    if (!normalized) {
      setError('Enter the VW booking code from your confirmation.');
      return;
    }

    setBusy(true);
    setError(null);
    setJourney(null);
    try {
      const response = await fetch(`/api/viewings/access?code=${encodeURIComponent(normalized)}`);
      const body = (await response.json()) as { journey?: ViewingJourney; error?: string };
      if (!response.ok || !body.journey) {
        setError(
          body.error ?? 'We could not find a viewing with that code. Check it and try again.',
        );
        return;
      }
      setJourney(body.journey);
      setCode(body.journey.accessCode);
    } catch {
      setError('We could not load your viewing. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  React.useEffect(() => {
    if (!initialCode) return;
    const frame = window.requestAnimationFrame(() => void lookup(initialCode));
    return () => window.cancelAnimationFrame(frame);
  }, [initialCode, lookup]);

  async function openDirections() {
    if (!journey?.directionsUnlocked) return;
    setDirectionsBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/viewings/navigation?propertyId=${encodeURIComponent(journey.property.id)}&accessCode=${encodeURIComponent(journey.accessCode)}`,
      );
      const body = (await response.json()) as {
        navigation?: { webUrl?: string; deepLink?: string };
        error?: string;
      };
      const url = body.navigation?.webUrl ?? body.navigation?.deepLink;
      if (!response.ok || !url) {
        setError(body.error ?? 'Directions are not available right now. Please try again.');
        return;
      }
      window.location.assign(url);
    } catch {
      setError('Directions are not available right now. Please try again.');
    } finally {
      setDirectionsBusy(false);
    }
  }

  const status = journey?.confirmed
    ? 'Confirmed'
    : journey?.isFree
      ? 'Waiting for agency confirmation'
      : journey?.paymentState === 'paid'
        ? 'Paid · waiting for agency confirmation'
        : 'Waiting for payment';

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardContent className="flex flex-col gap-4 py-5">
          <TextField
            id="viewing-reference"
            label="Booking reference"
            hint="Your code starts with VW. Example: VW-ABCD-2345."
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            placeholder="VW-ABCD-2345"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void lookup(code);
              }
            }}
          />
          <Button
            variant="action"
            disabled={busy || !code.trim()}
            onClick={() => void lookup(code)}
          >
            {busy ? (
              <LoaderCircle className="animate-spin" aria-hidden />
            ) : (
              <TicketCheck aria-hidden />
            )}
            {busy ? 'Finding your viewing…' : 'Find my viewing'}
          </Button>
          {error ? (
            <p role="alert" className="rounded-lg bg-danger/5 px-3 py-2 text-[13px] text-danger">
              {error}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {journey ? (
        <Card>
          <CardContent className="flex flex-col gap-4 py-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  Your viewing pass
                </p>
                <h2 className="mt-1 font-display text-h4 font-bold text-ink-900">
                  {journey.property.title}
                </h2>
              </div>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-center text-[11px] font-bold text-emerald-800">
                {journey.confirmed ? (
                  <CheckCircle2 className="mr-1 inline size-3.5" aria-hidden />
                ) : (
                  <Clock3 className="mr-1 inline size-3.5" aria-hidden />
                )}
                {journey.confirmed ? 'Confirmed' : 'In progress'}
              </span>
            </div>

            <p className="text-[13px] text-ink-600">{status}</p>

            <dl className="grid gap-3 rounded-xl bg-ink-50 p-4 text-[13px] sm:grid-cols-2">
              <div className="flex items-start gap-2">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                <div>
                  <dt className="text-[11px] text-ink-500">Viewing time</dt>
                  <dd className="font-semibold text-ink-900">
                    {new Intl.DateTimeFormat('en-UG', {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                      hour: 'numeric',
                      minute: '2-digit',
                    }).format(new Date(journey.slot.scheduledFor))}
                  </dd>
                </div>
              </div>
              {journey.agent.name ? (
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                  <div>
                    <dt className="text-[11px] text-ink-500">Your agent</dt>
                    <dd className="font-semibold text-ink-900">
                      {journey.agent.phone ? (
                        <a href={`tel:${journey.agent.phone}`} className="hover:underline">
                          {journey.agent.name} · {journey.agent.phone}
                        </a>
                      ) : (
                        journey.agent.name
                      )}
                    </dd>
                  </div>
                </div>
              ) : null}
              {!journey.isFree ? (
                <div>
                  <dt className="text-[11px] text-ink-500">Viewing fee</dt>
                  <dd className="font-semibold text-ink-900">
                    {journey.paymentState === 'paid' ? 'Paid' : 'Payment pending'}
                    {journey.receipt ? ` · Receipt ${journey.receipt.receiptNumber}` : ''}
                  </dd>
                </div>
              ) : null}
            </dl>

            {journey.receipt ? (
              <SystemReceipt
                itemLabel={journey.property.title}
                receipt={{
                  receiptNumber: journey.receipt.receiptNumber,
                  reference: journey.receipt.reference,
                  purpose: 'viewing-fee',
                  provider: journey.receipt.providerLabel,
                  amount: journey.receipt.amount,
                  currency: journey.receipt.currency,
                  paidAt: journey.receipt.paidAt,
                }}
              />
            ) : null}

            {journey.directionsUnlocked ? (
              <Button
                variant="action"
                onClick={() => void openDirections()}
                disabled={directionsBusy}
              >
                {directionsBusy ? (
                  <LoaderCircle className="animate-spin" aria-hidden />
                ) : (
                  <MapPin aria-hidden />
                )}
                {directionsBusy ? 'Opening directions…' : 'Open directions'}
              </Button>
            ) : (
              <p className="text-[12px] text-ink-500">
                Directions appear here after the agency confirms your booking
                {!journey.isFree ? ' and your payment clears' : ''}.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
