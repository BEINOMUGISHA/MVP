'use client';

import { CheckCircle2, Send } from 'lucide-react';
import * as React from 'react';

import { TextAreaField, TextField } from '@/components/forms/form-field';
import { Button } from '@/components/ui/button';

/**
 * The contact and support message form.
 *
 * One component serves the contact page, the support centre and the agency
 * application, because all three ask the same four things. The `kind` decides
 * which queue the message is filed in.
 */
export interface ContactFormProps {
  kind?: 'contact' | 'support' | 'agency-application' | 'general';
  /** Shown above the form, e.g. "We reply within one working day." */
  note?: string;
  /** Hidden context recorded with the message, e.g. the listing URL. */
  context?: string;
  /** Pre-fills the subject field. */
  subject?: string;
  showSubject?: boolean;
  className?: string;
}

export function ContactForm({
  kind = 'contact',
  note,
  context,
  subject: subjectValue,
  showSubject = true,
  className,
}: ContactFormProps) {
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [subject, setSubject] = React.useState(subjectValue ?? '');
  const [message, setMessage] = React.useState('');

  const [status, setStatus] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = React.useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('sending');
    setError(null);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: {
            kind,
            name,
            email,
            phone: phone || undefined,
            subject: subject || undefined,
            message,
            context,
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
          <h3 className="font-display text-h5 font-bold text-ink-900">Message sent</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-600">
            Thank you — we have your message and will reply within one working day. If it is urgent,
            call us on +256 772 184 500.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id={`${kind}-name`}
            label="Your name"
            required
            autoComplete="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Sarah Nakato"
          />
          <TextField
            id={`${kind}-phone`}
            label="Phone number"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="0772 123 456"
          />
        </div>

        <TextField
          id={`${kind}-email`}
          label="Email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />

        {showSubject ? (
          <TextField
            id={`${kind}-subject`}
            label="Subject"
            value={subject}
            onChange={(event) => setSubject(event.target.value)}
            placeholder="What is this about?"
          />
        ) : null}

        <TextAreaField
          id={`${kind}-message`}
          label="Message"
          required
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="Tell us what you need, and include a listing address or link if it helps."
        />

        {error ? (
          <p
            role="alert"
            className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] font-medium text-danger"
          >
            {error}
          </p>
        ) : null}

        <Button
          type="submit"
          variant="action"
          size="lg"
          loading={status === 'sending'}
          loadingText="Sending"
        >
          <Send aria-hidden />
          Send message
        </Button>

        {note ? <p className="text-[12px] leading-relaxed text-ink-500">{note}</p> : null}
      </div>
    </form>
  );
}
