'use client';

import * as React from 'react';
import { Flag, Star } from 'lucide-react';

import { Button } from '@/components/ui/button';

export function ListingTrustActions({ propertyId }: { propertyId: string }) {
  const [open, setOpen] = React.useState<'report' | 'review' | null>(null);
  const [category, setCategory] = React.useState('fraud');
  const [description, setDescription] = React.useState('');
  const [rating, setRating] = React.useState(5);
  const [message, setMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function submit(kind: 'report' | 'review') {
    setBusy(true);
    setMessage(null);

    try {
      const response = await fetch(kind === 'report' ? '/api/trust/report' : '/api/trust/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          kind === 'report'
            ? { propertyId, category, description }
            : { propertyId, rating, comment: description },
        ),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? 'The request could not be submitted.');

      setMessage(
        kind === 'report'
          ? 'Thank you. The report has been sent for moderation.'
          : 'Thank you. Your review is waiting for moderation.',
      );
      setOpen(null);
      setDescription('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The request could not be submitted.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
      <h2 className="font-display text-h5 font-bold text-ink-900">Trust this listing</h2>
      <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
        Report a concern or leave a review after a completed viewing. Reviews are moderated and do
        not appear automatically.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen('report')}>
          <Flag className="size-4" aria-hidden />
          Report listing
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen('review')}>
          <Star className="size-4" aria-hidden />
          Review after viewing
        </Button>
      </div>

      {open ? (
        <div className="mt-4 rounded-xl border border-ink-100 bg-ink-50/40 p-4">
          {open === 'report' ? (
            <label className="block text-[13px] font-semibold text-ink-800">
              Concern
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-ink-200 bg-white px-3"
              >
                <option value="fraud">Possible fraud</option>
                <option value="duplicate">Duplicate listing</option>
                <option value="wrong-location">Wrong location</option>
                <option value="wrong-price">Wrong price</option>
                <option value="sold-or-rented">Already sold or rented</option>
                <option value="offensive">Offensive content</option>
                <option value="other">Other concern</option>
              </select>
            </label>
          ) : (
            <label className="block text-[13px] font-semibold text-ink-800">
              Rating
              <select
                value={rating}
                onChange={(event) => setRating(Number(event.target.value))}
                className="mt-1.5 h-10 w-full rounded-lg border border-ink-200 bg-white px-3"
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <option key={value} value={value}>
                    {value} star{value === 1 ? '' : 's'}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="mt-3 block text-[13px] font-semibold text-ink-800">
            {open === 'report' ? 'What happened?' : 'Comment'}
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              rows={4}
              minLength={open === 'report' ? 10 : undefined}
              maxLength={2000}
              className="mt-1.5 w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-[13px]"
            />
          </label>

          <div className="mt-3 flex gap-2">
            <Button
              type="button"
              size="sm"
              loading={busy}
              loadingText="Submitting"
              onClick={() => void submit(open)}
            >
              Submit
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {message ? <p className="mt-3 text-[13px] font-medium text-ink-600">{message}</p> : null}
    </section>
  );
}
