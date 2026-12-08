import { ArrowLeft, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ViewingJourney } from '@/components/viewings/viewing-journey';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getCurrentUser } from '@/lib/auth/session';
import { getListing } from '@/lib/data/repository';

interface PageProps {
  params: Promise<{ id: string }>;
}

/**
 * The viewing journey.
 *
 * One page, four short steps: choose a time, give a name and a number, pay
 * where the listing charges a fee, and walk out with a reference and the
 * directions.
 *
 * No account is required at any point. The customer who has never signed in
 * gets a reference code instead, and the code is what shows them the address.
 */
export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListing(id);

  if (!listing) {
    return { title: 'Listing not found' };
  }

  const fee = listing.viewingFee ?? 0;

  return {
    title: `Book a viewing — ${listing.title}`,
    description:
      fee > 0
        ? `Choose a time to view ${listing.title}. The viewing fee is ${fee.toLocaleString('en-UG')} ${listing.currency}, and no account is needed.`
        : `Choose a time to view ${listing.title}. It is free, and no account is needed.`,
    robots: { index: false, follow: false },
  };
}

export default async function BookViewingPage({ params }: PageProps) {
  const { id } = await params;
  const listing = await getListing(id);

  if (!listing) {
    notFound();
  }

  const user = await getCurrentUser();
  const fee = listing.viewingFee ?? 0;

  return (
    <div className="container-page py-8 lg:py-12">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Button variant="ghost" size="sm" asChild>
              <Link href={`/listings/${listing.slug}`}>
                <ArrowLeft aria-hidden />
                Back to the listing
              </Link>
            </Button>

            <h1 className="mt-3 font-display text-h3 font-extrabold tracking-[-0.02em] text-ink-900">
              Book a viewing
            </h1>

            <p className="mt-1.5 text-body-sm text-ink-600">
              {listing.title} · {listing.area ?? listing.district}
            </p>
          </div>

          <Badge variant={fee > 0 ? 'soft' : 'outline'} size="md">
            {fee > 0
              ? `${fee.toLocaleString('en-UG')} ${listing.currency} viewing fee`
              : 'Free viewing'}
          </Badge>
        </div>

        {fee > 0 ? (
          <p className="flex items-start gap-2 rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] leading-relaxed text-ink-700">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
            <span>
              The fee is the agency&rsquo;s own arrangement fee, shown here before you commit —
              never afterwards. You pay it by mobile money, and the address and directions open the
              moment it clears.
            </span>
          </p>
        ) : null}

        <ViewingJourney
          propertyId={listing.id}
          propertyTitle={listing.title}
          viewingFee={fee}
          currency={listing.currency}
          agentName={listing.agent?.name}
          agentPhone={listing.agent?.phone}
          customer={user ? { name: user.fullName, phone: user.phone, email: user.email } : null}
        />
      </div>
    </div>
  );
}
