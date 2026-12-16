import { formatDate } from '@webinfo-net/shared';
import { Building2, Calendar, Mail, MapPin, Phone, ShieldCheck, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AgentCard } from '@/components/agency/agent-card';
import { SampleDataNotice } from '@/components/marketing/sample-data-notice';
import { SectionHeading } from '@/components/ui/section-heading';
import { ListingCard } from '@/components/property/listing-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { mayUseSampleData } from '@/lib/data/convex-client';
import { getAgency, getAgencyListings } from '@/lib/data/repository';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const agency = await getAgency(slug);

  if (!agency) {
    return { title: 'Agency not found' };
  }

  return {
    title: `${agency.name} — property agency in ${agency.district ?? 'Uganda'}`,
    description:
      agency.description?.slice(0, 160) ??
      `${agency.name} is a property agency on WEB INFO-NET with ${agency.listingCount} listings. Browse their properties and contact the team directly.`,
    alternates: { canonical: `/agencies/${agency.slug}` },
    openGraph: {
      type: 'website',
      title: agency.name,
      description: agency.description?.slice(0, 200),
      images: agency.coverUrl ? [{ url: agency.coverUrl }] : undefined,
    },
  };
}

/** The initials shown in the agency emblem. */
function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * An agency's public profile.
 *
 * A visitor arrives here to judge whether the agency is worth trusting
 * before they call. The profile answers that: who they are, where they are,
 * how long they have been trading, who works there and what they have
 * listed.
 */
export default async function AgencyProfilePage({ params }: PageProps) {
  const { slug } = await params;
  const agency = await getAgency(slug);

  if (!agency) {
    notFound();
  }

  const listings = await getAgencyListings(agency.id, 12);

  // The banner says where the listings below came from, so an invented
  // agency is never mistaken for a real one.
  const source = mayUseSampleData() ? 'sample' : 'live';

  const facts = [
    { icon: Building2, label: 'Active listings', value: String(agency.listingCount) },
    { icon: Users, label: 'Agents on the team', value: String(agency.agentCount) },
    { icon: Calendar, label: 'Trading since', value: formatDate(agency.createdAt) },
  ];

  return (
    <div className="pb-16">
      {/* Cover */}
      <div className="relative h-52 w-full overflow-hidden bg-emerald-950 sm:h-64 lg:h-72">
        {agency.coverUrl ? (
          <Image
            src={agency.coverUrl}
            alt={`${agency.name} office`}
            fill
            preload
            sizes="100vw"
            className="object-cover"
          />
        ) : null}
        <div
          className="absolute inset-0 bg-gradient-to-t from-emerald-950/92 via-emerald-950/55 to-emerald-950/25"
          aria-hidden
        />
      </div>

      <div className="container-page">
        {/*
          Identity.

          The block sits below the cover rather than being pulled up over it.
          A name that straddles the boundary ends up half white-on-photo and
          half white-on-paper, which is unreadable at one of the two. Only
          the emblem overlaps, and it is on a white ring so it reads against
          either side.
        */}
        <header className="relative -mt-11 flex flex-col gap-5 sm:-mt-12 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-3">
            <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-emerald-900 font-display text-h2 font-extrabold text-white shadow-sm">
              {initialsOf(agency.name)}
            </span>

            <div className="flex flex-wrap items-center gap-2">
              {agency.isVerified ? (
                <Badge variant="default" size="md">
                  <ShieldCheck aria-hidden />
                  Verified agency
                </Badge>
              ) : (
                <Badge variant="neutral" size="md">
                  Verification in progress
                </Badge>
              )}
              {agency.district ? (
                <Badge variant="outline" size="md">
                  {agency.district}
                </Badge>
              ) : null}
            </div>

            {agency.isVerified ? (
              <p className="text-[12px] leading-relaxed text-ink-500">
                Verified agency means the platform reviewed the agency&apos;s business evidence. It
                does not guarantee that every listing or transaction is legally safe.
              </p>
            ) : null}

            <h1 className="font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
              {agency.name}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2 lg:pb-1">
            <Button variant="action" asChild>
              <a href={`tel:${agency.contactPhone}`}>
                <Phone aria-hidden />
                {agency.contactPhone}
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`mailto:${agency.contactEmail}`}>
                <Mail aria-hidden />
                Email
              </a>
            </Button>
          </div>
        </header>

        {source === 'sample' ? <SampleDataNotice source={source} className="mt-8" /> : null}

        <div className="mt-10 grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:gap-12">
          {/* Main column */}
          <div className="flex flex-col gap-10">
            <section aria-labelledby="about-heading">
              <h2 id="about-heading" className="font-display text-h3 font-bold text-ink-900">
                About {agency.name}
              </h2>
              {agency.description ? (
                <p className="mt-3 whitespace-pre-line text-body leading-relaxed text-ink-600">
                  {agency.description}
                </p>
              ) : (
                <p className="mt-3 text-body text-ink-500">
                  This agency has not written a description yet. Contact them directly for details.
                </p>
              )}

              {agency.address ? (
                <p className="mt-4 flex items-start gap-2 text-[13px] text-ink-500">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                  {agency.address}
                </p>
              ) : null}
            </section>

            <section aria-labelledby="listings-heading">
              <SectionHeading
                eyebrow="Their portfolio"
                title="Listings from this agency"
                description={`${listings.length} ${listings.length === 1 ? 'property' : 'properties'} currently on the platform.`}
                action={
                  <Button variant="outline" asChild>
                    <Link href={`/listings?agency=${agency.id}`}>View all</Link>
                  </Button>
                }
              />

              {listings.length > 0 ? (
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {listings.map((listing) => (
                    <ListingCard key={listing.id} listing={listing} />
                  ))}
                </div>
              ) : (
                <p className="rounded-2xl border border-ink-200 bg-white p-10 text-center text-body text-ink-500">
                  This agency has no live listings right now.
                </p>
              )}
            </section>
          </div>

          {/* Sidebar */}
          <aside className="flex flex-col gap-6">
            <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
              <h2 className="font-display text-h5 font-bold text-ink-900">At a glance</h2>
              <ul className="mt-4 flex flex-col divide-y divide-ink-100">
                {facts.map((fact) => (
                  <li
                    key={fact.label}
                    className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                      <fact.icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] text-ink-500">{fact.label}</span>
                      <span className="block font-display text-[15px] font-bold text-ink-900">
                        {fact.value}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
              <h2 className="font-display text-h5 font-bold text-ink-900">Contact {agency.name}</h2>
              <div className="mt-4 flex flex-col gap-2.5 text-[13px] text-ink-600">
                <a
                  href={`tel:${agency.contactPhone}`}
                  className="flex items-center gap-2.5 rounded transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                >
                  <Phone className="size-4 shrink-0 text-ink-400" aria-hidden />
                  {agency.contactPhone}
                </a>
                <a
                  href={`mailto:${agency.contactEmail}`}
                  className="flex items-center gap-2.5 break-all rounded transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                >
                  <Mail className="size-4 shrink-0 text-ink-400" aria-hidden />
                  {agency.contactEmail}
                </a>
              </div>
            </section>
          </aside>
        </div>

        {/* Team */}
        {agency.agents.length > 0 ? (
          <section className="mt-16 border-t border-ink-200 pt-14" aria-labelledby="team-heading">
            <SectionHeading
              eyebrow="The team"
              title={`People at ${agency.name}`}
              description="Contact them directly, or browse the listings they have published."
            />

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {agency.agents.map((agent) => (
                <AgentCard
                  key={agent.id}
                  id={agent.id}
                  name={agent.name}
                  slug={agent.slug}
                  title={agent.title}
                  agencyName={agency.name}
                  agencySlug={agency.slug}
                  agencyVerified={agency.isVerified}
                  isVerified={agent.isVerified}
                  email={agent.email}
                  phone={agent.phone}
                  district={agency.district}
                  listingCount={agent.listingCount}
                />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
