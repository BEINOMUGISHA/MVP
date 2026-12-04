'use client';

import { CheckCircle2, TicketCheck } from 'lucide-react';
import * as React from 'react';

import { SelectField, TextAreaField, TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';

/**
 * The viewing pass request form.
 *
 * A pass is the free, no-signup permission to visit a property. The form
 * asks for a name, a number, a date and a time of day — enough for the
 * agency to confirm — and returns a reference code the visitor shows on
 * arrival.
 */
export interface ViewingPassFormProps {
  propertyId: string;
  propertyTitle: string;
  agencyPhone?: string;
  agencyName?: string;
  className?: string;
}

const SLOTS = [
  { value: 'morning', label: 'Morning (8am – 12pm)' },
  { value: 'afternoon', label: 'Afternoon (12pm – 4pm)' },
  { value: 'evening', label: 'Evening (4pm – 7pm)' },
];

/** Today, as `YYYY-MM-DD` in the browser's own time zone. */
function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function ViewingPassForm({
  propertyId,
  propertyTitle,
  agencyPhone,
  agencyName,
  className,
}: ViewingPassFormProps) {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [preferredDate, setPreferredDate] = React.useState('');
  const [preferredSlot, setPreferredSlot] = React.useState('morning');
  const [notes, setNotes] = React.useState('');

  const [status, setStatus] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [code, setCode] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError(null);

    try {
      const response = await fetch('/api/viewing-passes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: {
            propertyId,
            name,
            email,
            phone,
            preferredDate,
            preferredSlot,
            notes: notes || undefined,
          },
        }),
      });

      const payload = (await response.json()) as { error?: string; code?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? 'Your viewing pass could not be requested.');
      }

      setCode(payload.code ?? null);
      setStatus('sent');
    } catch (caught) {
      setStatus('error');
      setError(
        caught instanceof Error ? caught.message : 'Your viewing pass could not be requested.',
      );
    }
  }

  if (status === 'sent') {
    return (
      <div
        role="status"
        className="flex flex-col items-start gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-6"
      >
        <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-900 text-white">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>

        <div>
          <h3 className="font-display text-h5 font-bold text-ink-900">Viewing pass requested</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
            The agency will confirm your slot shortly. Your reference is below — keep it with you.
          </p>
        </div>

        {code ? (
          <p className="flex items-center gap-2.5 rounded-xl border border-dashed border-emerald-300 bg-white px-4 py-3">
            <TicketCheck className="size-5 shrink-0 text-emerald-800" aria-hidden />
            <span>
              <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                Your reference
              </span>
              <span className="block font-display text-h4 font-extrabold tabular-nums tracking-[0.04em] text-emerald-900">
                {code}
              </span>
            </span>
          </p>
        ) : null}

        <p className="text-[13px] text-ink-600">
          Viewing <span className="font-semibold">{propertyTitle}</span>. The pass stays valid for
          seven days once confirmed.
        </p>

        {agencyPhone ? (
          <a
            href={`tel:${agencyPhone}`}
            className="text-[13px] font-semibold text-emerald-700 underline-offset-2 hover:underline"
          >
            Call {agencyName ?? 'the agency'} on {agencyPhone}
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="pass-name"
            label="Your name"
            required
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Sarah Nakato"
          />
          <TextField
            id="pass-phone"
            label="Phone number"
            type="tel"
            required
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0772 123 456"
          />
        </div>

        <TextField
          id="pass-email"
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="pass-date"
            label="Preferred date"
            type="date"
            required
            min={todayIso()}
            value={preferredDate}
            onChange={(event) => setPreferredDate(event.target.value)}
          />
          <SelectField
            id="pass-slot"
            label="Preferred time"
            required
            value={preferredSlot}
            onChange={(event) => setPreferredSlot(event.target.value)}
            options={SLOTS}
          />
        </div>

        <TextAreaField
          id="pass-notes"
          label="Anything the agent should know?"
          rows={3}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder="Optional — e.g. I am relocating from Nairobi and would like to see the compound at the weekend."
        />

        {error ? (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-lg bg-danger/10 px-3 py-2.5 text-[13px] font-medium text-danger"
          >
            <p>{error}</p>
            {agencyPhone ? (
              <p className="font-normal text-ink-600">
                You can still arrange the visit by calling {agencyName ?? 'the agency'} on{' '}
                <a
                  href={`tel:${agencyPhone}`}
                  className="font-semibold text-emerald-700 underline underline-offset-2 hover:text-emerald-800"
                >
                  {agencyPhone}
                </a>
                .
              </p>
            ) : null}
          </div>
        ) : null}

        <Button
          type="submit"
          variant="action"
          size="lg"
          loading={status === 'sending'}
          loadingText="Requesting"
        >
          <TicketCheck aria-hidden />
          Request a viewing pass
        </Button>

        <p className="text-[12px] leading-relaxed text-ink-500">
          Free, and no account required. The agency confirms the slot and sends you a reference
          code.
        </p>
      </div>
    </form>
  );
}
