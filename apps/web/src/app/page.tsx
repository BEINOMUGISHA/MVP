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
import { Counter, Reveal } from '@/components/motion';
import { SectionHeading } from '@/components/ui/section-heading';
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
import { mayUseSampleData } from '@/lib/data/convex-client';

/**
 * The WEB INFO-NET homepage.
 *
 * The order of the page is deliberate. A visitor arrives with a question —
 * "is there a place I can afford?" — so the hero gives them a search box
 * immediately, before any marketing. Everything after that exists to answer
 * the questions that follow: what is available, where, who is selling it,
 * how does it work, and why should they trust this place.
 *
 * The page is composed of bands, not of one repeated card grid. Each band
 * answers a different question, so each one is laid out differently: the
 * newest properties run as a rail, the categories carry photographs, the
 * locations are a picture of the map, and the questions are a two-column
 * reading.
 */
export default async function HomePage() {
  const source = mayUseSampleData() ? 'sample' : 'live';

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
            src="/images/hero/hero-01.webp"
            alt=""
            fill
            preload
            fetchPriority="high"
            sizes="100vw"
            className="hero-image object-cover"
          />
          {/* Two overlays: one to keep the text legible, one to carry the brand. */}
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/92 via-emerald-950/72 to-emerald-950/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/85 via-transparent to-emerald-950/40" />
        </div>

        <div className="container-page pb-10 pt-10 sm:pb-14 sm:pt-20 lg:pb-24 lg:pt-28">
          <div className="max-w-2xl">
            <Badge variant="gold" size="md" className="hero-eyebrow mb-4 sm:mb-6">
              <Sparkles aria-hidden />
              Uganda&rsquo;s property marketplace
            </Badge>

            <h1 className="hero-title font-display text-display font-extrabold tracking-[-0.032em] text-white">
              Find a place that feels like yours.
            </h1>

            <p className="hero-copy mt-3 max-w-xl text-body-lg text-emerald-50/85 sm:mt-5">
              Discover exceptional properties, explore every detail and book physical viewings
              effortlessly.
            </p>

            <ul className="hero-points mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 sm:mt-7 sm:gap-y-2.5">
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
          <div className="hero-search mt-6 sm:mt-10 lg:mt-14">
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
        <Reveal>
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
        </Reveal>

        {featured.length > 0 ? (
          <div className="grid min-w-0 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((listing, index) => (
              <Reveal key={listing.id} delay={index * 70} className="min-w-0">
                <ListingCard listing={listing} />
              </Reveal>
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
            { value: stats.districts, suffix: '+', label: 'Districts covered' },
            { value: stats.listings, label: 'Live listings' },
            { value: stats.agencies, label: 'Partner agencies' },
            { value: stats.agents, label: 'Agents on the platform' },
          ].map((stat, index) => (
            <Reveal key={stat.label} delay={index * 80}>
              <div className="flex flex-col gap-1.5">
                <p className="font-display text-h2 font-extrabold tracking-[-0.02em] text-emerald-800">
                  <Counter value={stat.value} suffix={stat.suffix} />
                </p>
                <p className="text-[13px] text-ink-500">{stat.label}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Recently added — a rail, so the page is not one grid repeated      */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-b border-ink-200 bg-surface-canvas">
        <div className="container-page py-16 lg:py-20">
          <Reveal>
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
          </Reveal>

          <div className="no-scrollbar -mx-5 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0">
            {recent.map((listing, index) => (
              <Reveal
                key={listing.id}
                delay={index * 80}
                className="w-[82vw] shrink-0 snap-start sm:w-[21rem]"
              >
                <ListingCard listing={listing} />
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Popular locations                                                  */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <Reveal>
          <SectionHeading
            eyebrow="Where people are looking"
            title="Popular locations"
            description="Start with a neighbourhood you know, then narrow it down by budget, type and size."
          />
        </Reveal>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {locations.map((location, index) => (
            <Reveal key={location.name} delay={index * 60}>
              <Link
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
            </Reveal>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Property categories                                                */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-ink-200 bg-white">
        <div className="container-page py-16 lg:py-20">
          <Reveal>
            <SectionHeading
              eyebrow="What are you after?"
              title="Property categories"
              description="Four doors into the marketplace, depending on what you are looking for."
            />
          </Reveal>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Homes for rent',
                description: 'Bedrooms, bungalows and townhouses with the rent stated per month.',
                imageUrl: '/images/categories/category-01.webp',
                href: '/listings?propertyType=house&transactionType=rent',
              },
              {
                title: 'Apartments & flats',
                description: 'Managed blocks with security, parking and water already sorted.',
                imageUrl: '/images/categories/category-02.webp',
                href: '/listings?propertyType=apartment',
              },
              {
                title: 'Commercial',
                description: 'Shops, offices, warehouses and industrial space.',
                imageUrl: '/images/categories/category-03.webp',
                href: '/listings?propertyType=commercial-shop',
              },
              {
                title: 'Land & plots',
                description: 'Acreage and building plots with the title search done.',
                imageUrl: '/images/categories/category-04.webp',
                href: '/listings?propertyType=land',
              },
            ].map((category, index) => (
              <Reveal key={category.title} delay={index * 70}>
                <Link
                  href={category.href}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-ink-200/80 bg-surface-canvas transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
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
                    <h3 className="font-display text-h5 font-bold text-ink-900">
                      {category.title}
                    </h3>
                    <p className="text-[13px] leading-relaxed text-ink-500">
                      {category.description}
                    </p>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-2 text-[13px] font-semibold text-emerald-700">
                      Browse
                      <ArrowRight
                        className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* How viewing passes work                                            */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <Reveal>
          <SectionHeading
            eyebrow="The viewing pass"
            title="How viewing passes work"
            description="Book a viewing for UGX 5,000 by mobile money. Your code and directions unlock after payment confirms. No account needed."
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
        </Reveal>

        <Reveal delay={120}>
          <ViewingPassSteps />
        </Reveal>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Why choose WEB INFO-NET                                            */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-y border-ink-200 bg-emerald-950">
        <div className="container-page py-16 lg:py-20">
          <Reveal>
            <SectionHeading
              eyebrow="Why WEB INFO-NET"
              title="Built around the person looking, not the person selling"
              description="Most property sites in Uganda are a list of photographs and a phone number. This one is a market with standards."
              tone="inverse"
            />
          </Reveal>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {VALUE_PROPOSITIONS.map((item, index) => (
              <Reveal key={item.title} delay={index * 70}>
                <div className="flex h-full flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-6 transition-colors hover:border-white/20 hover:bg-white/[0.07]">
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
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Verified agencies                                                  */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <Reveal>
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
        </Reveal>

        {verifiedAgencies.length > 0 ? (
          <div className="grid min-w-0 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {verifiedAgencies.map((agency, index) => (
              <Reveal key={agency.id} delay={index * 70} className="min-w-0">
                <AgencyCard
                  name={agency.name}
                  slug={agency.slug}
                  description={agency.description}
                  coverUrl={agency.coverUrl ?? agency.logoUrl}
                  district={agency.district}
                  address={agency.address}
                  isVerified={agency.isVerified}
                  listingCount={agency.listingCount}
                  agentCount={agency.agentCount}
                  className="min-w-0"
                />
              </Reveal>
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
          <Reveal>
            <SectionHeading
              eyebrow="From the people using it"
              title="Testimonials"
              description="Tenants, buyers, landlords and the agents who work with them every day."
              align="center"
            />
          </Reveal>

          <Reveal delay={100}>
            <Testimonials testimonials={TESTIMONIALS} />
          </Reveal>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Frequently asked questions                                         */}
      {/* ------------------------------------------------------------------ */}
      <section className="container-page py-16 lg:py-20">
        <Reveal>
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
        </Reveal>
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Closing call to action                                             */}
      {/* ------------------------------------------------------------------ */}
      <section className="border-t border-ink-200 bg-white">
        <Reveal>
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
        </Reveal>
      </section>
    </>
  );
}
