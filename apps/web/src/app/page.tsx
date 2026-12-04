import {
  ArrowRight,
  Building2,
  CheckCircle2,
  MapPin,
  Search,
  Sparkles,
  TicketCheck,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { AgencyCard } from '@/components/agency/agency-card';
import { FaqList } from '@/components/marketing/faq-list';
import { SampleDataNotice } from '@/components/marketing/sample-data-notice';
import { SectionHeading } from '@/components/marketing/section-heading';
import { Testimonials } from '@/components/marketing/testimonials';
import { ViewingPassSteps } from '@/components/marketing/viewing-pass-steps';
import { ListingCard } from '@/components/property/listing-card';
import { PropertySearchForm } from '@/components/property/property-search-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { HOME_FAQS, TESTIMONIALS, VALUE_PROPOSITIONS } from '@/lib/content';
import {
  getAgencies,
  getFeaturedListings,
  getPopularLocations,
  getPublicStats,
  getRecentListings,
} from '@/lib/data/repository';
import { isConvexConfigured } from '@/lib/data/convex-client';

/**
 * The WEB INFO-NET homepage.
 *
 * The order of the page is deliberate. A visitor arrives with a question —
 * "is there a place I can afford?" — so the hero gives them a search box
 * immediately, before any marketing. Everything after that exists to answer
 * the questions that follow: what is available, where, who is selling it,
 * how does it work, and why should they trust this place.
 */
export default async function HomePage() {
  const source = isConvexConfigured() ? 'live' : 'sample';

  const [featured, recent, locations, agencies, stats] = await Promise.all([
    getFeaturedListings(6),
    getRecentListings(3),
    getPopularLocations(6),
    getAgencies({ verifiedOnly: true, limit: 3 }),
    getPublicStats(),
  ]);

  const verifiedAgencies = agencies.filter((agency) => agency.isVerified);

  return (
    <>
      {/* ------------------------------------------------------------------ */}
      {/* Hero                                                               */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative isolate overflow-hidden bg-emerald-950">
        {/* Photograph */}
        <div className="absolute inset-0 -z-10">
          <Image
            src="/images/hero/hero-01.jpg"
            alt=""
            fill
            preload
            fetchPriority="high"
            sizes="100vw"
            className="object-cover"
          />
          {/* Two overlays: one to keep the text legible, one to carry the brand. */}
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/92 via-emerald-950/72 to-emerald-950/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/85 via-transparent to-emerald-950/40" />
        </div>

        <div className="container-page pb-14 pt-16 sm:pt-20 lg:pb-24 lg:pt-28">
          <div className="max-w-2xl">
            <Badge variant="gold" size="md" className="mb-6">
              <Sparkles aria-hidden />
              Uganda&rsquo;s property marketplace
            </Badge>

            <h1 className="font-display text-display font-extrabold tracking-[-0.032em] text-white">
              Find a place you&rsquo;ll love.
            </h1>

            <p className="mt-5 max-w-xl text-body-lg text-emerald-50/85">
              Browse every property and every photograph on WEB INFO-NET for free. No account, no
              subscription, no sign-in wall — search first and only register if you decide you want
              to keep something.
            </p>

            <ul className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2.5">
              {[
                'Free to browse',
                'Real photographs',
                'Verified agencies',
                'Shillings, not dollars',
              ].map((point) => (
                <li
                  key={point}
                  className="flex items-center gap-2 text-[13px] font-medium text-emerald-50/80"
                >
                  <CheckCircle2 className="size-4 shrink-0 text-gold-400" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          {/* The search panel straddles the bottom of the hero. */}
          <div className="mt-10 lg:mt-14">
            <PropertySearchForm variant="hero" />
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Sample data notice                                                 */}
      {/* ------------------------------------------------------------------ */}
      {source === 'sample' ? (
        <div className="container-page pt-8">
          <SampleDataNotice source={source} />
        </div>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {/* Featured properties                                                */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <SectionHeading
          eyebrow="Hand-picked by our team"
          title="Featured properties"
          description="Listings our team has checked and chosen — good homes, good locations and agencies who answer their phone."
          action={
            <Button variant="outline" asChild>
              <Link href="/listings?sort=featured">
                See all featured
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          }
        />

        {featured.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-ink-200 bg-white p-10 text-center text-body text-ink-500">
            Featured listings are being prepared. Browse the full list in the meantime.
          </p>
        )}
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Statistics                                                         */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-ink-200 bg-white">
        <div className="container-page grid grid-cols-2 gap-8 py-12 lg:grid-cols-4">
          {[
            { value: `${stats.districts}+`, label: 'Districts covered' },
            { value: stats.listings.toLocaleString('en-UG'), label: 'Live listings' },
            { value: stats.agencies.toLocaleString('en-UG'), label: 'Partner agencies' },
            { value: stats.agents.toLocaleString('en-UG'), label: 'Agents on the platform' },
          ].map((stat) => (
            <div key={stat.label} className="flex flex-col gap-1.5">
              <p className="font-display text-h2 font-extrabold tracking-[-0.02em] text-emerald-800">
                {stat.value}
              </p>
              <p className="text-[13px] text-ink-500">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Recently added                                                     */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-b border-ink-200 bg-surface-canvas">
        <div className="container-page py-16 lg:py-20">
          <SectionHeading
            eyebrow="Added in the last few days"
            title="Recently added properties"
            description="The newest listings to reach the platform — new here usually means still moving."
            action={
              <Button variant="outline" asChild>
                <Link href="/listings">
                  View all listings
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            }
          />

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Popular locations                                                  */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <SectionHeading
          eyebrow="Where people are looking"
          title="Popular locations"
          description="Start with a neighbourhood you know, then narrow it down by budget, type and size."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {locations.map((location) => (
            <Link
              key={location.name}
              href={`/listings?district=${encodeURIComponent(location.district)}&area=${encodeURIComponent(location.name)}`}
              className="group relative flex aspect-[3/2] items-end overflow-hidden rounded-2xl border border-ink-200/80 bg-ink-100 shadow-sm transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
            >
              {location.imageUrl ? (
                <Image
                  src={location.imageUrl}
                  alt=""
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  className="object-cover transition-transform duration-700 ease-standard group-hover:scale-[1.05]"
                />
              ) : null}
              <div
                className="absolute inset-0 bg-gradient-to-t from-emerald-950/85 via-emerald-950/25 to-transparent"
                aria-hidden
              />
              <div className="relative flex w-full items-end justify-between gap-3 p-5">
                <div className="min-w-0">
                  <p className="font-display text-h4 font-bold text-white">{location.name}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-emerald-100/85">
                    <MapPin className="size-3.5" aria-hidden />
                    {location.district}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] text-white backdrop-blur">
                  {location.listingCount}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Property categories                                                */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-ink-200 bg-white">
        <div className="container-page py-16 lg:py-20">
          <SectionHeading
            eyebrow="What are you after?"
            title="Property categories"
            description="Four doors into the marketplace, depending on what you are looking for."
          />

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Homes for rent',
                description: 'Bedrooms, bungalows and townhouses with the rent stated per month.',
                imageUrl: '/images/categories/category-01.jpg',
                href: '/listings?propertyType=house&transactionType=rent',
              },
              {
                title: 'Apartments & flats',
                description: 'Managed blocks with security, parking and water already sorted.',
                imageUrl: '/images/categories/category-02.jpg',
                href: '/listings?propertyType=apartment',
              },
              {
                title: 'Commercial',
                description: 'Shops, offices, warehouses and industrial space.',
                imageUrl: '/images/categories/category-03.jpg',
                href: '/listings?propertyType=commercial-shop',
              },
              {
                title: 'Land & plots',
                description: 'Acreage and building plots with the title search done.',
                imageUrl: '/images/categories/category-04.jpg',
                href: '/listings?propertyType=land',
              },
            ].map((category) => (
              <Link
                key={category.title}
                href={category.href}
                className="group flex flex-col overflow-hidden rounded-2xl border border-ink-200/80 bg-surface-canvas transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-ink-100">
                  <Image
                    src={category.imageUrl}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className="object-cover transition-transform duration-700 ease-standard group-hover:scale-[1.05]"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <h3 className="font-display text-h5 font-bold text-ink-900">{category.title}</h3>
                  <p className="text-[13px] leading-relaxed text-ink-500">{category.description}</p>
                  <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-[13px] font-semibold text-emerald-700">
                    Browse
                    <ArrowRight
                      className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* How viewing passes work                                            */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <SectionHeading
          eyebrow="The viewing pass"
          title="How viewing passes work"
          description="A free, no-signup permit to see a property. Four steps, and none of them ask you to create an account."
          align="center"
          action={
            <Button variant="action" asChild>
              <Link href="/viewing-pass">
                How viewing passes work
                <TicketCheck aria-hidden />
              </Link>
            </Button>
          }
        />

        <ViewingPassSteps />
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Why choose WEB INFO-NET                                            */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-ink-200 bg-emerald-950">
        <div className="container-page py-16 lg:py-20">
          <SectionHeading
            eyebrow="Why WEB INFO-NET"
            title="Built around the person looking, not the person selling"
            description="Most property sites in Uganda are a list of photographs and a phone number. This one is a market with standards."
            tone="inverse"
          />

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {VALUE_PROPOSITIONS.map((item) => (
              <div
                key={item.title}
                className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition-colors hover:border-white/20 hover:bg-white/[0.07]"
              >
                <h3 className="font-display text-h5 font-bold text-white">{item.title}</h3>
                <p className="text-[13px] leading-relaxed text-emerald-100/75">
                  {item.description}
                </p>
                <ul className="mt-1 flex flex-col gap-2 border-t border-white/10 pt-4">
                  {item.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-[13px] text-emerald-50/85"
                    >
                      <CheckCircle2
                        className="mt-0.5 size-3.5 shrink-0 text-gold-400"
                        aria-hidden
                      />
                      {point}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Verified agencies                                                  */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <SectionHeading
          eyebrow="Checked by our team"
          title="Verified agencies"
          description="We check the registration, the address and the people behind every agency badge. These are some of them."
          action={
            <Button variant="outline" asChild>
              <Link href="/agencies">
                Browse all agencies
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          }
        />

        {verifiedAgencies.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {verifiedAgencies.map((agency) => (
              <AgencyCard
                key={agency.id}
                name={agency.name}
                slug={agency.slug}
                description={agency.description}
                coverUrl={agency.coverUrl ?? agency.logoUrl}
                district={agency.district}
                address={agency.address}
                isVerified={agency.isVerified}
                listingCount={agency.listingCount}
                agentCount={agency.agentCount}
              />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border border-ink-200 bg-white p-10 text-center text-body text-ink-500">
            No agencies have been verified yet. Once they are, they will appear here.
          </p>
        )}
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Testimonials                                                       */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-ink-200 bg-surface-canvas">
        <div className="container-page py-16 lg:py-20">
          <SectionHeading
            eyebrow="From the people using it"
            title="Testimonials"
            description="Tenants, buyers, landlords and the agents who work with them every day."
            align="center"
          />

          <Testimonials testimonials={TESTIMONIALS} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Frequently asked questions                                         */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <div className="grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              Good to know
            </p>
            <h2 className="mt-2 font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
              Frequently asked questions
            </h2>
            <p className="mt-3 text-body text-ink-500">
              The things people ask before they start looking. If your question is not here, the
              support centre can help.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button variant="outline" asChild>
                <Link href="/support">Customer support</Link>
              </Button>
              <Button variant="ghost" asChild>
                <Link href="/contact">Contact us</Link>
              </Button>
            </div>
          </div>

          <FaqList items={HOME_FAQS} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Closing call to action                                             */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-t border-ink-200 bg-white">
        <div className="container-page flex flex-col items-start gap-7 py-16 lg:flex-row lg:items-center lg:justify-between lg:py-20">
          <div className="max-w-xl">
            <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
              Start searching. It costs nothing.
            </h2>
            <p className="mt-3 text-body text-ink-500">
              Look through every listing and photograph without an account. Create one only if you
              want to save properties, get alerts, or run an agency.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="action" size="lg" asChild>
              <Link href="/listings">
                <Search aria-hidden />
                Browse all properties
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/register?intent=agency">
                <Building2 aria-hidden />
                List a property
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}
