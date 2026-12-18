import { ArrowLeft, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ViewingJourney } from '@/components/viewings/viewing-journey';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getCurrentUser } from '@/lib/auth/session';
import { getListing } from '@/lib/data/repository';
import { VIEWING_FEE_UGX } from '@webinfo-net/shared';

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

  const fee = VIEWING_FEE_UGX;

  return {
    title: `Book a viewing — ${listing.title}`,
    description:
      `Choose a time to view ${listing.title}. Pay ${fee.toLocaleString('en-UG')} UGX by mobile money to receive your viewing pass.`,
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
  const fee = VIEWING_FEE_UGX;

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

          <Badge variant="soft" size="md">
            {`${fee.toLocaleString('en-UG')} UGX viewing pass`}
          </Badge>
        </div>

        <p className="flex items-start gap-2 rounded-xl border border-ink-200 bg-surface-canvas px-4 py-3 text-[13px] leading-relaxed text-ink-700">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
          <span>
            Pay UGX 5,000 by mobile money. We issue your viewing code and unlock directions after
            payment is confirmed. Your pass expires at the end of your booked slot.
          </span>
        </p>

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
