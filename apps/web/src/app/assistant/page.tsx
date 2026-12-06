import type { Metadata } from 'next';
import Link from 'next/link';

import { AssistantPanel } from '@/components/ai/assistant-panel';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { isConvexConfigured } from '@/lib/data/convex-client';

export const metadata: Metadata = {
  title: 'Find a property — WEB INFO-NET',
  description:
    'Describe what you are looking for in your own words and the assistant will find the listings that match — with the prices that are actually published.',
  alternates: { canonical: '/assistant' },
};

/**
 * The customer assistant.
 *
 * A visitor does not need an account to use it. The platform does not put a
 * login wall in front of a search, and the assistant answers from published
 * listings only.
 */
export default function AssistantPage() {
  const configured = isConvexConfigured();

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Property search
        </p>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-ink-900 sm:text-4xl">
          Say what you are looking for, in your own words
        </h1>
        <p className="mt-3 text-base leading-relaxed text-ink-600">
          The assistant reads your sentence for a place, a budget and what you need, then searches
          the listings that are published. Every price it shows is the price on the listing.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild variant="outline" size="sm">
            <Link href="/listings">Browse all listings</Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/support">Ask a question instead</Link>
          </Button>
        </div>
      </div>

      {configured ? (
        <AssistantPanel />
      ) : (
        <Card>
          <CardContent className="p-5">
            <p className="text-sm text-ink-700">
              The assistant reads the live listings, so it needs the platform database to be
              connected. Start the Convex development server and reload this page. You can browse
              every listing without it.
            </p>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
