'use client';

import { FileCheck2, Send } from 'lucide-react';
import * as React from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { submitVerificationRequest } from '@/lib/data/agency-client';
import type { AgencyProfile } from '@/lib/data/types';

/**
 * The verification request.
 *
 * Verifying an agency means showing the platform that the business is real,
 * so the form asks for three documents and a registration number. Every
 * document is a URL that has already been uploaded through the media library.
 *
 * A request that is missing a document is refused by the backend, so the form
 * checks for them here too — the reader should not have to submit a form
 * only to be told it is incomplete.
 */
export interface VerificationFormProps {
  /** The agency as it stands. */
  profile: AgencyProfile;
}

export function VerificationForm({ profile }: VerificationFormProps) {
  const [registrationNumber, setRegistrationNumber] = React.useState(
    profile.registrationNumber ?? '',
  );
  const [registrationDocumentUrl, setRegistrationDocumentUrl] = React.useState('');
  const [taxDocumentUrl, setTaxDocumentUrl] = React.useState('');
  const [idDocumentUrl, setIdDocumentUrl] = React.useState('');
  const [notes, setNotes] = React.useState('');

  const [state, setState] = React.useState<'idle' | 'saving' | 'sent' | 'error'>('idle');
  const [message, setMessage] = React.useState('');

  const complete =
    registrationNumber.trim().length >= 2 &&
    registrationDocumentUrl.length > 0 &&
    taxDocumentUrl.length > 0 &&
    idDocumentUrl.length > 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!complete) return;

    setState('saving');
    setMessage('');

    try {
      const result = await submitVerificationRequest(profile.id, {
        registrationNumber: registrationNumber.trim(),
        registrationDocumentUrl,
        taxDocumentUrl,
        idDocumentUrl,
        notes: notes || undefined,
      });

      if (!result.ok) {
        setState('error');
        setMessage(result.error ?? 'We could not send your request. Please try again.');

        return;
      }

      setState('sent');
      setMessage('Your request has been sent. We will review it and be in touch.');
    } catch {
      setState('error');
      setMessage('We could not send your request. Please try again.');
    }
  }

  return (
    <Card>
      <CardContent className="p-6">
        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <label
              htmlFor="verification-registration"
              className="text-[13px] font-semibold text-ink-900"
            >
              Registration number
            </label>
            <Input
              id="verification-registration"
              value={registrationNumber}
              onChange={(event) => setRegistrationNumber(event.target.value)}
              placeholder="As given by the registrar"
            />
          </div>

          {[
            {
              id: 'verification-registration-document',
              label: 'Registration certificate',
              hint: 'The certificate the registrar gave you.',
              value: registrationDocumentUrl,
              set: setRegistrationDocumentUrl,
            },
            {
              id: 'verification-tax-document',
              label: 'Tax certificate',
              hint: 'Your current tax clearance certificate.',
              value: taxDocumentUrl,
              set: setTaxDocumentUrl,
            },
            {
              id: 'verification-id-document',
              label: 'Director’s identity document',
              hint: 'The national identity document of the person who signs for the agency.',
              value: idDocumentUrl,
              set: setIdDocumentUrl,
            },
          ].map((field) => (
            <div key={field.id} className="flex flex-col gap-2">
              <label htmlFor={field.id} className="text-[13px] font-semibold text-ink-900">
                {field.label}
              </label>
              <Input
                id={field.id}
                type="url"
                value={field.value}
                onChange={(event) => field.set(event.target.value)}
                placeholder="https://"
              />
              <p className="text-[12px] text-ink-500">{field.hint}</p>
            </div>
          ))}

          <div className="flex flex-col gap-2">
            <label htmlFor="verification-notes" className="text-[13px] font-semibold text-ink-900">
              Anything we should know
            </label>
            <textarea
              id="verification-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Optional."
              className="w-full rounded-lg border border-ink-200 bg-white px-3.5 py-3 text-sm text-ink-900 placeholder:text-ink-400 focus:outline-none focus:ring-[3px] focus:border-emerald-600 focus:ring-emerald-600/25"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              loading={state === 'saving'}
              disabled={!complete || state === 'sent'}
            >
              <Send aria-hidden />
              Submit for verification
            </Button>

            {message ? (
              <p
                className={
                  state === 'error'
                    ? 'text-[13px] font-medium text-danger'
                    : 'text-[13px] font-medium text-emerald-700'
                }
                role="status"
              >
                {message}
              </p>
            ) : null}
          </div>

          {!complete ? (
            <p className="flex items-center gap-2 border-t border-ink-100 pt-4 text-[12px] text-ink-500">
              <FileCheck2 className="size-3.5 shrink-0" aria-hidden />
              All three documents and a registration number are needed before a request can be sent.
            </p>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
