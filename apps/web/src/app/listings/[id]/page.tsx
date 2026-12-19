import {
  AMENITY_LABELS,
  FURNISHING_LABELS,
  formatRelativeTime,
  VIEWING_FEE_UGX,
} from '@webinfo-net/shared';
import {
  Bath,
  BedDouble,
  Calendar,
  CalendarDays,
  Car,
  Eye,
  MapPin,
  Maximize2,
  Ruler,
  Share2,
  ShieldCheck,
  Sofa,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AgentCard } from '@/components/agency/agent-card';
import { EnquiryForm } from '@/components/forms/enquiry-form';
import { SampleDataNotice } from '@/components/marketing/sample-data-notice';
import { SectionHeading } from '@/components/ui/section-heading';
import { ListingCard } from '@/components/property/listing-card';
import { ListingActions } from '@/components/property/listing-actions';
import { PropertyGallery } from '@/components/property/property-gallery';
import { RecordVisit } from '@/components/property/record-visit';
import { VideoTour } from '@/components/property/video-tour';
import { ListingTrustActions } from '@/components/property/listing-trust-actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { mayUseSampleData } from '@/lib/data/convex-client';
import {
  getListing,
  getListingFreshness,
  getListingHistory,
  getSimilarListings,
} from '@/lib/data/repository';
import { listingPrice, locationLabel } from '@/lib/format';

/**
 * A single listing.
 *
 * The page is addressed by the listing's slug, so a link can be pasted into
 * a message and still work. The document id is accepted too, for anything
 * that was linked before slugs existed.
 */
interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const listing = await getListing(id);

  if (!listing) {
    return { title: 'Listing not found' };
  }

  const price = listingPrice(listing);

  return {
    title: listing.title,
    description: `${listing.title} in ${locationLabel(listing)}. ${price.amount}${
      price.suffix ? ` ${price.suffix}` : ''
    }. Browse the photos, send an enquiry or book a viewing — no account needed.`,
    alternates: { canonical: `/listings/${listing.slug}` },
    openGraph: {
      type: 'website',
      title: listing.title,
      description: `${price.amount} · ${locationLabel(listing)}`,
      images: listing.imageUrls[0] ? [{ url: listing.imageUrls[0] }] : undefined,
    },
  };
}

export default async function PropertyDetailsPage({ params }: PageProps) {
  const { id } = await params;
  const listing = await getListing(id);

  if (!listing) {
    notFound();
  }

  const price = listingPrice(listing);
  const source = mayUseSampleData() ? 'sample' : 'live';
  const viewingFee = VIEWING_FEE_UGX;

  const [similar, history, freshness] = await Promise.all([
    getSimilarListings(listing.slug, 3),
    getListingHistory(listing.id),
    getListingFreshness(listing.id),
  ]);

  const specs = [
    { icon: BedDouble, label: 'Bedrooms', value: listing.bedrooms },
    { icon: Bath, label: 'Bathrooms', value: listing.bathrooms },
    { icon: Ruler, label: 'Size', value: listing.sizeSqm ? `${listing.sizeSqm} m²` : null },
    {
      icon: Maximize2,
      label: 'Plot',
      value: listing.plotSizeSqm ? `${listing.plotSizeSqm} m²` : null,
    },
    {
      icon: Car,
      label: 'Parking',
      value: listing.parkingSpaces > 0 ? `${listing.parkingSpaces} spaces` : null,
    },
    {
      icon: Sofa,
      label: 'Furnishing',
      value: FURNISHING_LABELS[listing.furnishing],
    },
    {
      icon: Eye,
      label: 'Views',
      value: listing.viewCount > 0 ? listing.viewCount.toLocaleString('en-UG') : null,
    },
    {
      icon: Calendar,
      label: 'Listed',
      value: formatRelativeTime(listing.publishedAt ?? listing.createdAt),
    },
  ].filter((spec) => spec.value !== null && spec.value !== undefined);

  // A structured-data block so a listing can appear correctly in search
  // results and when shared into a messaging app.
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: listing.title,
    description: listing.description,
    url: `/listings/${listing.slug}`,
    image: listing.imageUrls,
    datePosted: new Date(listing.publishedAt ?? listing.createdAt).toISOString(),
    offers: {
      '@type': 'Offer',
      price: listing.transactionType === 'rent' ? listing.rentAmount : listing.price,
      priceCurrency: 'UGX',
      availability:
        listing.transactionType === 'rent'
          ? 'https://schema.org/InStock'
          : 'https://schema.org/InStock',
    },
    address: {
      '@type': 'PostalAddress',
      addressLocality: listing.area ?? listing.district,
      addressRegion: listing.district,
      addressCountry: 'UG',
    },
  };

  return (
    <div className="pb-28 lg:pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <div className="container-page pt-6">
        {/* The view counter and the visitor's history are written by a
            mutation, not by the render. */}
        <RecordVisit propertyId={listing.id} />

        <nav aria-label="Breadcrumb" className="mb-5 text-[13px] text-ink-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="hover:text-emerald-700">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/listings" className="hover:text-emerald-700">
                Listings
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link
                href={`/listings?district=${encodeURIComponent(listing.district)}`}
                className="hover:text-emerald-700"
              >
                {listing.district}
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="truncate text-ink-700" aria-current="page">
              {listing.title}
            </li>
          </ol>
        </nav>

        {source === 'sample' ? <SampleDataNotice source={source} className="mb-6" /> : null}

        <div className="grid gap-8 lg:grid-cols-[1.55fr_1fr] lg:gap-10">
          {/* ------------------------------------------------------------ */}
          {/* Main column                                                    */}
          {/* ------------------------------------------------------------ */}
          <div className="flex flex-col gap-8">
            <PropertyGallery images={listing.imageUrls} title={listing.title} />

            {/* The video tour is a file behind it, so it only loads when the
                visitor chooses to watch it. */}
            {listing.videoUrls[0] ? (
              <VideoTour
                src={listing.videoUrls[0]}
                poster={listing.imageUrls[0]}
                title={`Video tour of ${listing.title}`}
              />
            ) : null}

            <header>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="soft" size="md">
                  {listing.propertyType.replace(/-/g, ' ')}
                </Badge>
                <Badge
                  variant={listing.transactionType === 'rent' ? 'action' : 'default'}
                  size="md"
                >
                  {listing.transactionType === 'rent'
                    ? 'For rent'
                    : listing.transactionType === 'lease'
                      ? 'For lease'
                      : 'For sale'}
                </Badge>
                {listing.isVerified ? (
                  <Badge variant="gold" size="md">
                    <ShieldCheck aria-hidden />
                    Verified listing
                  </Badge>
                ) : null}
              </div>

              <h1 className="mt-4 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
                {listing.title}
              </h1>

              <p className="mt-2.5 flex items-center gap-1.5 text-body text-ink-600">
                <MapPin className="size-4 shrink-0 text-ink-400" aria-hidden />
                {listing.address ?? locationLabel(listing)}
              </p>

              <p className="mt-5 font-display text-h1 font-extrabold tabular-nums leading-none text-emerald-900">
                {price.amount}
                {price.suffix ? (
                  <span className="ml-2 text-[15px] font-semibold text-ink-500">
                    {price.suffix}
                  </span>
                ) : null}
              </p>

              {/* Saving and comparing act on the visitor's account. */}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <ListingActions
                  propertyId={listing.id}
                  shareTitle={listing.title}
                  shareUrl={`/listings/${listing.slug ?? listing.id}`}
                />
                {listing.reference ? (
                  <span className="text-[12px] text-ink-400">Reference {listing.reference}</span>
                ) : null}
              </div>
            </header>

            <section
              aria-label="Listing trust and availability"
              className="rounded-2xl border border-ink-200/80 bg-white p-4 sm:p-5"
            >
              <h2 className="font-display text-h5 font-bold text-ink-900">
                Trust and availability
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <TrustCheck
                  label="Property evidence"
                  status={listing.isVerified ? 'Evidence reviewed' : 'Checks not complete'}
                  detail={
                    listing.isVerified ? 'Reviewed by the platform' : 'Ask for supporting documents'
                  }
                  positive={listing.isVerified}
                />
                <TrustCheck
                  label="Agency identity"
                  status={listing.agency?.isVerified ? 'Agency verified' : 'Not verified'}
                  detail={
                    listing.agency?.isVerified
                      ? 'Business checked by the platform'
                      : 'Use care and verify details'
                  }
                  positive={Boolean(listing.agency?.isVerified)}
                />
                <TrustCheck
                  label="Availability"
                  status={freshness?.fresh ? 'Recently confirmed' : 'Confirmation due'}
                  detail={
                    freshness?.fresh && freshness.confirmedAt
                      ? `Confirmed ${formatRelativeTime(freshness.confirmedAt)}`
                      : freshness?.fresh
                        ? 'Confirmed by the agency'
                        : 'Check with the agency before visiting'
                  }
                  positive={Boolean(freshness?.fresh)}
                />
              </div>
            </section>

            {/* Key facts */}
            <ul className="grid grid-cols-2 gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-6">
              {specs.map((spec) => (
                <li key={spec.label} className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-400">
                    <spec.icon className="size-3.5" aria-hidden />
                    {spec.label}
                  </span>
                  <span className="font-display text-h5 font-bold tabular-nums text-ink-900">
                    {spec.value}
                  </span>
                </li>
              ))}
            </ul>

            {/* Description */}
            <section aria-labelledby="description-heading">
              <h2
                id="description-heading"
                className="font-display text-h3 font-bold tracking-[-0.014em] text-ink-900"
              >
                About this property
              </h2>
              <p className="mt-3 whitespace-pre-line text-body leading-relaxed text-ink-600">
                {listing.description}
              </p>
              <p className="mt-4 flex items-center gap-2 text-[13px] text-ink-400">
                <Calendar className="size-3.5" aria-hidden />
                Listed {formatRelativeTime(listing.publishedAt ?? listing.createdAt)}
                {listing.agency ? ` by ${listing.agency.name}` : ''}
              </p>
            </section>

            {/* Amenities */}
            {listing.amenities.length > 0 ? (
              <section aria-labelledby="amenities-heading">
                <h2
                  id="amenities-heading"
                  className="font-display text-h3 font-bold tracking-[-0.014em] text-ink-900"
                >
                  Amenities and features
                </h2>
                <ul className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {listing.amenities.map((amenity) => (
                    <li
                      key={amenity}
                      className="flex items-center gap-2.5 rounded-lg border border-ink-200/80 bg-white px-3.5 py-2.5 text-[13px] font-medium text-ink-700"
                    >
                      <span className="size-1.5 shrink-0 rounded-full bg-emerald-600" aria-hidden />
                      {AMENITY_LABELS[amenity]}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {/* Location */}
            <section aria-labelledby="location-heading">
              <h2
                id="location-heading"
                className="font-display text-h3 font-bold tracking-[-0.014em] text-ink-900"
              >
                Location
              </h2>
              <div className="mt-4 overflow-hidden rounded-2xl border border-ink-200/80 bg-white">
                {/* A static map preview — no third-party tile server is loaded,
                    so the page stays fast and works without a network. */}
                <div className="relative aspect-[16/9] w-full bg-gradient-to-br from-emerald-50 via-ink-50 to-ink-100">
                  <div
                    className="absolute inset-0 opacity-40"
                    style={{
                      backgroundImage:
                        'linear-gradient(rgb(18 59 49 / 0.12) 1px, transparent 1px), linear-gradient(90deg, rgb(18 59 49 / 0.12) 1px, transparent 1px)',
                      backgroundSize: '38px 38px',
                    }}
                    aria-hidden
                  />
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
                    <span className="flex size-12 items-center justify-center rounded-full bg-emerald-900 text-white shadow-lg">
                      <MapPin className="size-6" aria-hidden />
                    </span>
                    <p className="font-display text-h5 font-bold text-ink-900">
                      {listing.area ?? listing.district}
                    </p>
                    <p className="text-[13px] text-ink-600">{listing.district} District, Uganda</p>
                    {listing.address && listing.latitude && listing.longitude ? (
                      <p className="text-[12px] tabular-nums text-ink-400">
                        {listing.latitude.toFixed(4)}, {listing.longitude.toFixed(4)}
                      </p>
                    ) : (
                      <p className="text-[12px] font-medium text-emerald-800">
                        Exact address unlocks after paying the viewing fee
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4 border-t border-ink-100 p-4 text-[13px] text-ink-600">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="size-3.5 text-ink-400" aria-hidden />
                    {listing.address ?? `${locationLabel(listing)} (approximate area)`}
                  </span>
                  {listing.address && listing.latitude && listing.longitude ? (
                    <Button variant="ghost" size="sm" className="ml-auto" asChild>
                      <Link
                        href={`https://www.google.com/maps/search/?api=1&query=${listing.latitude},${listing.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Share2 aria-hidden />
                        Open in maps
                      </Link>
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" className="ml-auto" asChild>
                      <Link href={`/listings/${listing.slug ?? listing.id}/book`}>
                        Unlock directions
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* ------------------------------------------------------------ */}
          {/* Sidebar                                                        */}
          {/* ------------------------------------------------------------ */}
          <aside className="flex flex-col gap-6 lg:sticky lg:top-24 lg:self-start">
            {/* Agency */}
            {listing.agency ? (
              <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                  Published by
                </p>
                <h2 className="mt-2 font-display text-h5 font-bold text-ink-900">
                  <Link
                    href={`/agencies/${listing.agency.slug}`}
                    className="rounded transition-colors hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                  >
                    {listing.agency.name}
                  </Link>
                </h2>

                {listing.agency.isVerified ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-emerald-800">
                    <ShieldCheck className="size-3" aria-hidden />
                    Verified agency
                  </p>
                ) : null}

                {listing.agency.address ? (
                  <p className="mt-3 flex items-start gap-1.5 text-[13px] text-ink-500">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-ink-400" aria-hidden />
                    {listing.agency.address}
                  </p>
                ) : null}

                <div className="mt-4 flex flex-col gap-2">
                  <Button variant="action" size="lg" asChild>
                    <a href={`tel:${listing.agency.contactPhone}`}>
                      Call {listing.agency.contactPhone}
                    </a>
                  </Button>
                  <Button variant="outline" size="md" asChild>
                    <a href={`mailto:${listing.agency.contactEmail}`}>Email the agency</a>
                  </Button>
                </div>

                {listing.agency.listingCount > 0 ? (
                  <p className="mt-4 border-t border-ink-100 pt-3.5 text-[13px] text-ink-500">
                    {listing.agency.listingCount}{' '}
                    {listing.agency.listingCount === 1 ? 'other listing' : 'other listings'} from
                    this agency
                  </p>
                ) : null}
              </section>
            ) : null}

            {/* Enquiry */}
            <ListingTrustActions propertyId={listing.id} />

            <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
              <h2 className="font-display text-h5 font-bold text-ink-900">
                Enquire about this property
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
                No account needed. Your details go straight to the agency.
              </p>
              <EnquiryForm
                propertyId={listing.id}
                agencyPhone={listing.agency?.contactPhone}
                agencyName={listing.agency?.name}
                className="mt-4"
              />
            </section>

            {/* Viewing */}
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
              <h2 className="font-display text-h5 font-bold text-ink-900">
                Want to see it in person?
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-ink-600">
                Pick a time that suits you. Pay UGX {viewingFee.toLocaleString('en-UG')} by mobile
                money to receive your pass and directions. You do not need to register.
              </p>

              <Button variant="action" size="lg" asChild className="mt-4">
                <Link href={`/listings/${listing.slug}/book`}>
                  <CalendarDays aria-hidden />
                  Book a viewing
                </Link>
              </Button>

              <p className="mt-3 text-[12px] text-ink-500">
                Not ready to fix a time?{' '}
                <span className="font-semibold text-ink-700">Send an enquiry instead</span> — the
                agent will call you.
              </p>
            </section>

            {/* Agent */}
            {listing.agent ? (
              <section aria-labelledby="agent-heading">
                <h2 id="agent-heading" className="mb-3 font-display text-h5 font-bold text-ink-900">
                  Your contact
                </h2>
                <AgentCard
                  id={listing.agent.id}
                  name={listing.agent.name}
                  slug={listing.agent.slug}
                  title={listing.agent.title}
                  agencyName={listing.agent.agencyName}
                  agencySlug={listing.agent.agencySlug}
                  agencyVerified={listing.agent.agencyVerified}
                  isVerified={listing.agent.isVerified}
                  email={listing.agent.email}
                  phone={listing.agent.phone}
                  district={listing.district}
                  listingCount={listing.agent.listingCount}
                />
              </section>
            ) : null}
          </aside>
        </div>

        {history.length > 0 ? (
          <section className="mt-12 rounded-2xl border border-ink-200/80 bg-white p-5">
            <h2 className="font-display text-h5 font-bold text-ink-900">Listing history</h2>
            <details className="mt-3">
              <summary className="cursor-pointer text-[13px] font-semibold text-emerald-800">
                View public listing history
              </summary>
              <ul className="mt-3 flex flex-col gap-2">
                {history.slice(0, 8).map((entry) => (
                  <li
                    key={`${entry.eventType}-${entry.createdAt}`}
                    className="text-[12px] text-ink-600"
                  >
                    {entry.eventType.replaceAll('-', ' ')} · {formatRelativeTime(entry.createdAt)}
                    {entry.note ? ` — ${entry.note}` : ''}
                  </li>
                ))}
              </ul>
            </details>
          </section>
        ) : null}

        {/* ---------------------------------------------------------------- */}
        {/* Similar listings                                                 */}
        {/* ---------------------------------------------------------------- */}
        {similar.length > 0 ? (
          <section className="mt-16 border-t border-ink-200 pt-14">
            <SectionHeading
              eyebrow="You might also like"
              title="Similar properties"
              description="More listings of the same kind in the same market."
              action={
                <Button variant="outline" asChild>
                  <Link href={`/listings?propertyType=${listing.propertyType}`}>See more</Link>
                </Button>
              }
            />
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((item) => (
                <ListingCard key={item.id} listing={item} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-ink-200 bg-white/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(16,24,40,0.08)] backdrop-blur lg:hidden">
        <div className="container-page flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-[15px] font-bold leading-tight text-ink-900">
              {price.amount}
            </p>
            <p className="mt-1 text-[11px] text-ink-500">
              Viewing pass UGX {viewingFee.toLocaleString('en-UG')}
            </p>
          </div>
          <Button variant="action" size="lg" asChild className="shrink-0">
            <Link href={`/listings/${listing.slug}/book`} aria-label="Book a property viewing">
              <CalendarDays aria-hidden />
              Book viewing
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

function TrustCheck({
  label,
  status,
  detail,
  positive,
}: {
  label: string;
  status: string;
  detail: string;
  positive: boolean;
}) {
  return (
    <div className="rounded-xl border border-ink-100 bg-surface-canvas p-3.5">
      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-400">{label}</p>
      <p
        className={
          positive
            ? 'mt-1 text-[13px] font-bold text-emerald-800'
            : 'mt-1 text-[13px] font-bold text-amber-800'
        }
      >
        {status}
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-ink-500">{detail}</p>
    </div>
  );
}
