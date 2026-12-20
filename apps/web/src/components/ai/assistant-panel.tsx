'use client';

import { CalendarCheck, Loader2, Search, Sparkles } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import { formatCurrency } from '@webinfo-net/shared';

import { PropertyCard } from '@/components/property/property-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { Textarea } from '@/components/ui/input';

/**
 * The customer assistant.
 *
 * A visitor types what they want in their own words — "a two-bedroom
 * apartment in Ntinda below 800,000" — and the assistant reads it against the
 * listings that are actually published and shows what matched.
 *
 * Two things are shown on purpose. The first is how the question was
 * understood, so that a visitor can see the assistant read it correctly and
 * correct it if it did not. The second is that the figures come from the
 * listings, so a visitor can open one and check.
 */

/** A listing the assistant found. */
interface AssistantListing {
  _id: string;
  slug?: string;
  title: string;
  district: string;
  area?: string;
  propertyType: string;
  price?: number;
  rentAmount?: number;
  currency: string;
  paymentPeriod?: string;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  amenities?: string[];
  imageUrls?: string[];
  imageThumbnailUrls?: string[];
  verificationStatus?: string;
  isVerified?: boolean;
}

/** What the assistant understood. */
interface AssistantInterpretation {
  location?: string;
  budget?: { amount: number; currency: string; period?: string; bound: string };
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  transactionType?: string;
  amenities?: string[];
  furnishing?: string;
  /** Words that were read but not used to narrow the search. */
  unusedWords?: string[];
}

/** One turn of the conversation. */
interface Turn {
  question: string;
  answer: string;
  interpretation?: AssistantInterpretation;
  clarifications?: string[];
  results: AssistantListing[];
  total?: number;
  modelBlockedReason?: string;
}

/** The questions offered before the visitor has written anything. */
const EXAMPLES = [
  'I need a two-bedroom apartment in Ntinda below UGX 800,000',
  '3 bedroom house for rent in Kampala under 2 million per month',
  'land for sale in Mbarara between 100 million and 200 million',
  'shop to rent in Kampala with parking',
];

export function AssistantPanel() {
  const [question, setQuestion] = React.useState('');
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [conversationId, setConversationId] = React.useState<string | undefined>();
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  /** The listings the customer has picked to compare. */
  const [compareIds, setCompareIds] = React.useState<string[]>([]);
  const [comparison, setComparison] = React.useState<string | null>(null);
  const [comparing, setComparing] = React.useState(false);

  /** The listing a viewing has been asked for. */
  const [viewingFor, setViewingFor] = React.useState<AssistantListing | null>(null);
  const [viewingState, setViewingState] = React.useState<'idle' | 'sending' | 'sent' | 'failed'>(
    'idle',
  );
  const [viewingError, setViewingError] = React.useState<string | null>(null);
  const [visitor, setVisitor] = React.useState({ name: '', email: '', phone: '' });

  const ask = React.useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || pending) return;

      setQuestion('');
      setError(null);
      setPending(true);

      try {
        const response = await fetch('/api/ai/search', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query: trimmed, conversationId }),
        });

        const body = (await response.json()) as {
          answer?: string;
          interpretation?: AssistantInterpretation;
          clarifications?: string[];
          results?: AssistantListing[];
          total?: number;
          conversationId?: string;
          modelBlockedReason?: string;
          error?: string;
        };

        if (!response.ok || !body.answer) {
          setError(body.error ?? 'The assistant could not answer that just now.');
          return;
        }

        if (body.conversationId) setConversationId(body.conversationId);

        setTurns((current) => [
          ...current,
          {
            question: trimmed,
            answer: body.answer ?? '',
            interpretation: body.interpretation,
            clarifications: body.clarifications,
            results: body.results ?? [],
            total: body.total,
            modelBlockedReason: body.modelBlockedReason,
          },
        ]);

        // A new question starts a new comparison.
        setCompareIds([]);
        setComparison(null);
      } catch {
        setError('The assistant could not be reached. Please try again in a moment.');
      } finally {
        setPending(false);
      }
    },
    [conversationId, pending],
  );

  const toggleCompare = React.useCallback((listingId: string) => {
    setCompareIds((current) => {
      if (current.includes(listingId)) {
        return current.filter((id) => id !== listingId);
      }
      // Three listings is as many as a comparison can hold.
      return current.length >= 3 ? current : [...current, listingId];
    });
    setComparison(null);
  }, []);

  const runComparison = React.useCallback(async () => {
    if (compareIds.length < 2) return;

    setComparing(true);
    setError(null);

    try {
      const response = await fetch('/api/ai/compare', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ propertyIds: compareIds }),
      });

      const body = (await response.json()) as { answer?: string; error?: string };

      if (!response.ok || !body.answer) {
        setError(body.error ?? 'The listings could not be compared.');
        return;
      }

      setComparison(body.answer);
    } catch {
      setError('The listings could not be compared. Please try again.');
    } finally {
      setComparing(false);
    }
  }, [compareIds]);

  const requestViewing = React.useCallback(async () => {
    if (!viewingFor) return;

    setViewingState('sending');
    setViewingError(null);

    try {
      const response = await fetch('/api/ai/viewing', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          propertyId: viewingFor._id,
          name: visitor.name,
          email: visitor.email,
          phone: visitor.phone,
          context: 'the property you were looking for',
        }),
      });

      const body = (await response.json()) as { error?: string };

      if (!response.ok) {
        setViewingError(body.error ?? 'The request could not be sent.');
        setViewingState('failed');
        return;
      }

      setViewingState('sent');
    } catch {
      setViewingError('The request could not be sent. Please try again.');
      setViewingState('failed');
    }
  }, [viewingFor, visitor]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <Card>
          <CardContent className="space-y-4 p-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink-900">
                What are you looking for?
              </h2>
              <p className="mt-1 text-sm text-ink-600">
                Say it however you would say it to an agent. The assistant reads it against the
                listings that are actually published.
              </p>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void ask(question);
              }}
              className="space-y-3"
            >
              <Textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="I need a two-bedroom apartment in Ntinda below UGX 800,000"
                rows={3}
                aria-label="Describe what you are looking for"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" variant="action" loading={pending} loadingText="Searching…">
                  {!pending ? <Search className="size-4" aria-hidden /> : null}
                  Find properties
                </Button>
                {pending ? (
                  <span className="flex items-center gap-2 text-sm text-ink-500">
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Reading the listings…
                  </span>
                ) : null}
              </div>
            </form>

            {error ? (
              <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger" role="alert">
                {error}
              </p>
            ) : null}
          </CardContent>
        </Card>

        {turns.length === 0 ? (
          <Card>
            <CardContent className="p-5">
              <EmptyState
                layout="page"
                icon={Sparkles}
                title="Try one of these"
                description="Each one is read against the live listings, so the prices you see are the prices that are published."
              />
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => void ask(example)}
                    className="rounded-lg border border-ink-200 bg-white px-3 py-2.5 text-left text-sm text-ink-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        ) : null}

        {turns.map((turn, index) => (
          <Card key={`${turn.question}-${index}`}>
            <CardContent className="space-y-4 p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-400">
                  You asked
                </p>
                <p className="mt-1 text-sm font-medium text-ink-900">{turn.question}</p>
              </div>

              <Interpretation interpretation={turn.interpretation} />

              <div className="whitespace-pre-line text-sm leading-relaxed text-ink-800">
                {turn.answer}
              </div>

              {turn.clarifications && turn.clarifications.length > 0 ? (
                <div className="rounded-lg bg-amber-50 px-3 py-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Worth answering
                  </p>
                  <ul className="mt-1 space-y-1 text-sm text-amber-900">
                    {turn.clarifications.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {turn.results.length > 0 ? (
                <div className="space-y-3">
                  {turn.total !== undefined && turn.total > turn.results.length ? (
                    <p className="text-xs text-ink-500">
                      Showing {turn.results.length} of {turn.total} matches.
                    </p>
                  ) : null}
                  <div className="grid gap-4 sm:grid-cols-2">
                    {turn.results.map((listing) => (
                      <ListingCard
                        key={listing._id}
                        listing={listing}
                        comparing={compareIds.includes(listing._id)}
                        onCompare={() => toggleCompare(listing._id)}
                        onViewing={() => {
                          setViewingFor(listing);
                          setViewingState('idle');
                          setViewingError(null);
                        }}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {turn.modelBlockedReason ? (
                <p className="text-xs text-ink-400">{turn.modelBlockedReason}</p>
              ) : null}
            </CardContent>
          </Card>
        ))}
      </div>

      <aside className="space-y-4">
        {compareIds.length > 0 ? (
          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-display text-base font-semibold text-ink-900">Compare</h2>
              <p className="text-sm text-ink-600">
                {compareIds.length < 2
                  ? 'Pick one more listing to compare.'
                  : `You have picked ${compareIds.length} listings.`}
              </p>

              {comparison ? (
                <div className="whitespace-pre-line rounded-lg bg-ink-50 px-3 py-2.5 text-sm leading-relaxed text-ink-800">
                  {comparison}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void runComparison()}
                  disabled={compareIds.length < 2}
                  loading={comparing}
                  loadingText="Comparing…"
                >
                  Compare them
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setCompareIds([])}>
                  Clear
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        {viewingFor ? (
          <Card>
            <CardContent className="space-y-3 p-5">
              <h2 className="font-display text-base font-semibold text-ink-900">
                Arrange a viewing
              </h2>

              {viewingState === 'sent' ? (
                <div className="rounded-lg bg-emerald-50 px-3 py-2.5">
                  <p className="text-sm text-emerald-900">
                    The agent for &ldquo;{viewingFor.title}&rdquo; has been told you would like to
                    view it. They will call you to agree a time.
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-ink-600">
                    The agent will call you to agree a time. Leave your name and a way to reach you.
                  </p>

                  <div className="space-y-2">
                    <input
                      value={visitor.name}
                      onChange={(event) =>
                        setVisitor((current) => ({ ...current, name: event.target.value }))
                      }
                      placeholder="Your name"
                      aria-label="Your name"
                      className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={visitor.email}
                      onChange={(event) =>
                        setVisitor((current) => ({ ...current, email: event.target.value }))
                      }
                      placeholder="Email address"
                      aria-label="Email address"
                      className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
                    />
                    <input
                      value={visitor.phone}
                      onChange={(event) =>
                        setVisitor((current) => ({ ...current, phone: event.target.value }))
                      }
                      placeholder="Phone number"
                      aria-label="Phone number"
                      className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
                    />
                  </div>

                  {viewingError ? (
                    <p
                      className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger"
                      role="alert"
                    >
                      {viewingError}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => void requestViewing()}
                      loading={viewingState === 'sending'}
                      loadingText="Sending…"
                    >
                      Send the request
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setViewingFor(null)}>
                      Cancel
                    </Button>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="font-display text-base font-semibold text-ink-900">How this works</h2>
            <ol className="space-y-2 text-sm text-ink-600">
              <li className="flex gap-2">
                <span className="font-semibold text-emerald-700">1.</span>
                Your question is read for a place, a budget and what you need.
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-emerald-700">2.</span>
                The published listings are searched. The figures shown are the figures on the
                listing.
              </li>
              <li className="flex gap-2">
                <span className="font-semibold text-emerald-700">3.</span>
                Open a listing to see the photographs and book a viewing.
              </li>
            </ol>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-5">
            <h2 className="font-display text-base font-semibold text-ink-900">Viewings</h2>
            <p className="text-sm text-ink-600">
              A viewing pass gives you the credits for the visit. Choose a time from the agent’s
              availability and pay for the pass on the listing page.
            </p>
            <Button asChild variant="outline" size="sm" className="w-full">
              <Link href="/viewing-pass">
                <CalendarCheck className="size-4" aria-hidden />
                See viewing passes
              </Link>
            </Button>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}

/**
 * Show how the question was understood.
 *
 * The visitor can see the assistant's reading of their own sentence and check
 * it. An assistant that cannot be corrected is an assistant that cannot be
 * trusted.
 */
function Interpretation({ interpretation }: { interpretation?: AssistantInterpretation }) {
  if (!interpretation) return null;

  const chips: string[] = [];

  if (interpretation.location) chips.push(interpretation.location);
  if (interpretation.budget) {
    const bound =
      interpretation.budget.bound === 'min'
        ? 'From'
        : interpretation.budget.bound === 'exact'
          ? 'Exactly'
          : 'Up to';
    const period = interpretation.budget.period ? ` per ${interpretation.budget.period}` : '';
    chips.push(`${bound} ${formatCurrency(interpretation.budget.amount)}${period}`);
  }
  if (interpretation.propertyType) {
    chips.push(interpretation.propertyType.replace(/-/g, ' '));
  }
  if (interpretation.bedrooms !== undefined) {
    chips.push(`${interpretation.bedrooms}+ bedroom${interpretation.bedrooms === 1 ? '' : 's'}`);
  }
  if (interpretation.transactionType) {
    chips.push(interpretation.transactionType.replace(/-/g, ' '));
  }
  if (interpretation.amenities && interpretation.amenities.length > 0) {
    chips.push(...interpretation.amenities.map((amenity) => amenity.replace(/-/g, ' ')));
  }
  if (interpretation.furnishing) {
    chips.push(interpretation.furnishing.replace(/-/g, ' '));
  }

  const unusedWords = interpretation.unusedWords ?? [];

  if (chips.length === 0 && unusedWords.length === 0) return null;

  return (
    <div className="space-y-1.5">
      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-400">
            I understood
          </span>
          {chips.map((chip) => (
            <Badge key={chip} variant="default" size="sm">
              {chip}
            </Badge>
          ))}
        </div>
      ) : null}
      {unusedWords.length > 0 ? (
        <p className="text-xs text-ink-500">
          Read but not used to narrow the search:{' '}
          {unusedWords.map((word) => `"${word}"`).join(', ')}
        </p>
      ) : null}
    </div>
  );
}

/**
 * One listing, as a card that links to it.
 *
 * Two actions sit under the card: put it in the comparison, or ask the agent
 * to arrange a viewing.
 */
function ListingCard({
  listing,
  comparing,
  onCompare,
  onViewing,
}: {
  listing: AssistantListing;
  comparing: boolean;
  onCompare: () => void;
  onViewing: () => void;
}) {
  const href = listing.slug ? `/listings/${listing.slug}` : `/listings/${listing._id}`;

  const isRental = listing.rentAmount !== undefined;
  const amount = isRental ? listing.rentAmount : listing.price;
  const period = isRental ? listing.paymentPeriod?.replace('-', ' ') : undefined;

  return (
    <div className="space-y-2">
      <PropertyCard
        href={href}
        title={listing.title}
        location={[listing.area, listing.district].filter(Boolean).join(', ')}
        price={amount !== undefined ? formatCurrency(amount) : 'Price on request'}
        priceSuffix={period ? `per ${period}` : undefined}
        propertyType={listing.propertyType.replace(/-/g, ' ')}
        bedrooms={listing.bedrooms}
        bathrooms={listing.bathrooms}
        area={listing.sizeSqm}
        amenities={listing.amenities}
        imageUrl={listing.imageUrls?.[0]}
        imagePlaceholderUrl={listing.imageThumbnailUrls?.[0]}
        imageAlt={listing.title}
        isVerified={listing.isVerified}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="ghost" onClick={onCompare}>
          {comparing ? 'Remove from comparison' : 'Compare'}
        </Button>
        <Button size="sm" variant="outline" onClick={onViewing}>
          Arrange a viewing
        </Button>
      </div>
    </div>
  );
}
