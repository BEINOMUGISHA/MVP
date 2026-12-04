'use client';

import { CheckCircle2, Loader2, Send } from 'lucide-react';
import * as React from 'react';

import { SelectField, TextAreaField, TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';

/**
 * The enquiry form on a listing page.
 *
 * The most important rule on the public site lives here: this form works
 * without an account. A visitor who has just found a house they like can
 * ask about it in one step, and the agency gets a message with the visitor's
 * name and number attached.
 */
export interface EnquiryFormProps {
  propertyId: string;
  /** The agency's phone number, shown as the fallback. */
  agencyPhone?: string;
  agencyName?: string;
  className?: string;
}

const CONTACT_PREFERENCES = [
  { value: 'phone', label: 'Call me' },
  { value: 'whatsapp', label: 'WhatsApp me' },
  { value: 'email', label: 'Email me' },
];

export function EnquiryForm({ propertyId, agencyPhone, agencyName, className }: EnquiryFormProps) {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [contactPreference, setContactPreference] = React.useState('phone');

  const [status, setStatus] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError(null);

    try {
      const response = await fetch('/api/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyId,
          input: {
            name,
            email,
            phone: phone || undefined,
            message,
            contactPreference,
          },
        }),
      });

      const payload = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(payload.error ?? 'Your message could not be sent.');
      }

      setStatus('sent');
    } catch (caught) {
      setStatus('error');
      setError(caught instanceof Error ? caught.message : 'Your message could not be sent.');
    }
  }

  if (status === 'sent') {
    return (
      <div
        role="status"
        className="flex flex-col items-start gap-3 rounded-2xl border border-green-200 bg-green-50 p-6"
      >
        <span className="flex size-11 items-center justify-center rounded-xl bg-green-600 text-white">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>
        <div>
          <h3 className="font-display text-h5 font-bold text-ink-900">Enquiry sent</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
            The agency has your details and will reply within one working day. If it is urgent, call
            them directly.
          </p>
        </div>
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
        <TextField
          id="enquiry-name"
          label="Your name"
          required
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. Sarah Nakato"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="enquiry-phone"
            label="Phone number"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0772 123 456"
          />
          <TextField
            id="enquiry-email"
            label="Email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </div>

        <SelectField
          id="enquiry-preference"
          label="How should we contact you?"
          value={contactPreference}
          onChange={(event) => setContactPreference(event.target.value)}
          options={CONTACT_PREFERENCES}
        />

        <TextAreaField
          id="enquiry-message"
          label="Your message"
          required
          rows={4}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="I would like to know whether this property is still available and when I can view it."
        />

        {error ? (
          <div
            role="alert"
            className="flex flex-col gap-2 rounded-lg bg-danger/10 px-3 py-2.5 text-[13px] font-medium text-danger"
          >
            <p>{error}</p>
            {agencyPhone ? (
              <p className="font-normal text-ink-600">
                You can still reach {agencyName ?? 'the agency'} directly on{' '}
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
          loadingText="Sending"
        >
          <Send aria-hidden />
          Send enquiry
        </Button>

        <p className="flex items-start gap-2 text-[12px] leading-relaxed text-ink-500">
          <Loader2 className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          No account needed, and we never share your details with anyone else.
        </p>
      </div>
    </form>
  );
}
