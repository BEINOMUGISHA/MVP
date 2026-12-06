'use client';

import { Loader2, Sparkles } from 'lucide-react';
import * as React from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

/**
 * The agency assistant.
 *
 * Six jobs, one screen. Each one reads the agency's own records and answers
 * from them: write a description for a listing, say how good a lead is,
 * say what needs following up, summarise the period, answer a question about
 * the numbers, or answer a support question.
 *
 * Nothing here writes to a customer or moves money. The jobs that would do
 * either of those raise an approval instead, and the approval queue is a
 * screen of its own.
 */

/** The jobs the console offers. */
const TASKS = [
  {
    id: 'property-description',
    label: 'Describe a listing',
    hint: 'Writes the description from what the listing record says.',
    needs: 'property' as const,
  },
  {
    id: 'lead-qualification',
    label: 'Qualify a lead',
    hint: 'Scores a customer against what is on file about them.',
    needs: 'customer' as const,
  },
  {
    id: 'follow-up-suggestions',
    label: 'What needs following up',
    hint: 'Lists the viewings, enquiries, leases and payments waiting.',
    needs: 'none' as const,
  },
  {
    id: 'report-summary',
    label: 'Summarise the period',
    hint: 'Reads the last thirty days of the agency’s records.',
    needs: 'none' as const,
  },
  {
    id: 'analytics-query',
    label: 'Ask about the numbers',
    hint: 'Answers a question about enquiries, listings, rent or arrears.',
    needs: 'question' as const,
  },
  {
    id: 'support-assistance',
    label: 'Answer a support question',
    hint: 'Answers from the platform’s own written policies.',
    needs: 'question' as const,
  },
] as const;

/** A listing the agency can describe. */
export interface ConsoleListing {
  id: string;
  title: string;
}

/** A customer the agency can qualify. */
export interface ConsoleCustomer {
  id: string;
  fullName: string;
}

export function AgencyConsole({
  agencyId,
  listings,
  customers,
}: {
  agencyId: string;
  listings: ConsoleListing[];
  customers: ConsoleCustomer[];
}) {
  const [task, setTask] = React.useState<string>(TASKS[0].id);
  const [listingId, setListingId] = React.useState(listings[0]?.id ?? '');
  const [customerId, setCustomerId] = React.useState(customers[0]?.id ?? '');
  const [question, setQuestion] = React.useState('');
  const [answer, setAnswer] = React.useState<string | null>(null);
  const [issues, setIssues] = React.useState<string[]>([]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const selected = TASKS.find((entry) => entry.id === task) ?? TASKS[0];

  const run = React.useCallback(async () => {
    setError(null);
    setAnswer(null);
    setIssues([]);
    setPending(true);

    const payload: Record<string, unknown> = {};

    if (selected.needs === 'property') {
      if (!listingId) {
        setError('Choose a listing first.');
        setPending(false);
        return;
      }
      payload['propertyId'] = listingId;
    }

    if (selected.needs === 'customer') {
      if (!customerId) {
        setError('Choose a customer first.');
        setPending(false);
        return;
      }
      payload['customerId'] = customerId;
    }

    if (selected.needs === 'question') {
      if (!question.trim()) {
        setError('Ask a question first.');
        setPending(false);
        return;
      }
      payload['question'] = question.trim();
    }

    try {
      const response = await fetch('/api/ai/agency', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ agencyId, task: selected.id, payload }),
      });

      const body = (await response.json()) as {
        answer?: string;
        issues?: string[];
        error?: string;
      };

      if (!response.ok || !body.answer) {
        setError(body.error ?? 'The assistant could not do that just now.');
        return;
      }

      setAnswer(body.answer);
      setIssues(body.issues ?? []);
    } catch {
      setError('The assistant could not be reached. Please try again in a moment.');
    } finally {
      setPending(false);
    }
  }, [agencyId, customerId, listingId, question, selected]);

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <Card>
        <CardContent className="space-y-4 p-5">
          <div>
            <h2 className="font-display text-base font-semibold text-ink-900">
              What should it do?
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              Every answer comes from your agency’s records.
            </p>
          </div>

          <div className="space-y-2" role="radiogroup" aria-label="Choose a task">
            {TASKS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                role="radio"
                aria-checked={task === entry.id}
                onClick={() => setTask(entry.id)}
                className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  task === entry.id
                    ? 'border-emerald-300 bg-emerald-50'
                    : 'border-ink-200 bg-white hover:border-ink-300'
                }`}
              >
                <span className="block text-sm font-semibold text-ink-900">{entry.label}</span>
                <span className="mt-0.5 block text-xs text-ink-500">{entry.hint}</span>
              </button>
            ))}
          </div>

          {selected.needs === 'property' ? (
            <div className="space-y-1.5">
              <label htmlFor="console-listing" className="text-sm font-medium text-ink-700">
                Listing
              </label>
              <Select
                id="console-listing"
                value={listingId}
                onChange={(event) => setListingId(event.target.value)}
              >
                {listings.map((listing) => (
                  <option key={listing.id} value={listing.id}>
                    {listing.title}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          {selected.needs === 'customer' ? (
            <div className="space-y-1.5">
              <label htmlFor="console-customer" className="text-sm font-medium text-ink-700">
                Customer
              </label>
              <Select
                id="console-customer"
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
              >
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.fullName}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          {selected.needs === 'question' ? (
            <div className="space-y-1.5">
              <label htmlFor="console-question" className="text-sm font-medium text-ink-700">
                Your question
              </label>
              <Textarea
                id="console-question"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="How many enquiries did we get last month?"
                rows={3}
              />
            </div>
          ) : null}

          <Button
            variant="action"
            className="w-full"
            onClick={() => void run()}
            loading={pending}
            loadingText="Reading the records…"
          >
            {!pending ? <Sparkles className="size-4" aria-hidden /> : null}
            Run it
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-semibold text-ink-900">The answer</h2>
            {pending ? (
              <span className="flex items-center gap-2 text-sm text-ink-500">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Working…
              </span>
            ) : null}
          </div>

          {error ? (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}

          {answer ? (
            <>
              <div className="whitespace-pre-line text-sm leading-relaxed text-ink-800">
                {answer}
              </div>

              {issues.length > 0 ? (
                <div className="rounded-lg bg-amber-50 px-3 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Checked against the records
                  </p>
                  <p className="mt-1 text-sm text-amber-900">
                    The written version mentioned something the records do not support, so the
                    answer above is the one composed from the records instead:
                  </p>
                  <ul className="mt-1 list-inside list-disc text-sm text-amber-900">
                    {issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <Badge variant="default" size="sm">
                  Checked against the records
                </Badge>
              )}
            </>
          ) : !pending && !error ? (
            <p className="text-sm text-ink-500">
              Choose what you want it to do and press <span className="font-medium">Run it</span>.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
