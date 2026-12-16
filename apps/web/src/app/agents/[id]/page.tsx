import { formatDate } from '@webinfo-net/shared';
import { BadgeCheck, Building2, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { SampleDataNotice } from '@/components/marketing/sample-data-notice';
import { SectionHeading } from '@/components/ui/section-heading';
import { ListingCard } from '@/components/property/listing-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { mayUseSampleData } from '@/lib/data/convex-client';
import { getAgent, getAgentListings } from '@/lib/data/repository';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const agent = await getAgent(id);

  if (!agent) {
    return { title: 'Agent not found' };
  }

  return {
    title: `${agent.name} — ${agent.title ?? 'Property agent'} at ${agent.agencyName}`,
    description:
      agent.bio?.slice(0, 160) ??
      `${agent.name} is a property agent at ${agent.agencyName} in Uganda, with ${agent.listingCount} listings on WEB INFO-NET.`,
    alternates: { canonical: `/agents/${agent.slug ?? agent.id}` },
  };
}

/** The initials shown in place of a photograph. */
function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * An agent's public profile.
 *
 * The purpose of this page is to let a visitor reach a specific person
 * directly, and to show the work behind the name. A visitor should be able
 * to judge the agent's track record from the listings below before picking
 * up the phone.
 */
export default async function AgentProfilePage({ params }: PageProps) {
  const { id } = await params;
  const agent = await getAgent(id);

  if (!agent) {
    notFound();
  }

  const listings = await getAgentListings(agent.id, 12);

  // The banner says where the listings below came from, so an invented agent
  // is never mistaken for a real one.
  const source = mayUseSampleData() ? 'sample' : 'live';

  const facts = [
    { label: 'Listings published', value: String(agent.listingCount) },
    { label: 'With the agency since', value: formatDate(agent.createdAt) },
  ];

  return (
    <div className="container-page py-10 lg:py-14">
      <nav aria-label="Breadcrumb" className="mb-6 text-[13px] text-ink-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="hover:text-emerald-700">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href="/agencies" className="hover:text-emerald-700">
              Agencies
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/agencies/${agent.agencySlug}`} className="hover:text-emerald-700">
              {agent.agencyName}
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="truncate text-ink-700" aria-current="page">
            {agent.name}
          </li>
        </ol>
      </nav>

      {source === 'sample' ? <SampleDataNotice source={source} className="mb-8" /> : null}

      <div className="grid gap-10 lg:grid-cols-[1.5fr_1fr] lg:gap-12">
        {/* Main column */}
        <div className="flex flex-col gap-10">
          <header className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-emerald-900 font-display text-h2 font-extrabold text-white shadow-sm">
              {initialsOf(agent.name)}
            </span>

            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
                  {agent.name}
                </h1>
                {agent.isVerified ? (
                  <ShieldCheck className="size-5 text-green-600" aria-label="Verified agent" />
                ) : null}
              </div>

              {agent.title ? <p className="text-body text-ink-600">{agent.title}</p> : null}

              {agent.isVerified ? (
                <p className="text-[12px] leading-relaxed text-ink-500">
                  Verified agent means the platform reviewed the agent&apos;s identity and agency
                  affiliation. It does not guarantee property ownership or legal title.
                </p>
              ) : null}

              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-ink-500">
                <Building2 className="size-3.5 shrink-0 text-ink-400" aria-hidden />
                <Link
                  href={`/agencies/${agent.agencySlug}`}
                  className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
                >
                  {agent.agencyName}
                </Link>
                {agent.agencyVerified ? (
                  <BadgeCheck className="size-3.5 text-green-600" aria-label="Verified agency" />
                ) : null}
              </p>

              {agent.specialisations && agent.specialisations.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5 pt-1">
                  {agent.specialisations.map((item) => (
                    <li key={item}>
                      <Badge variant="soft" size="sm">
                        {item}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </header>

          {agent.bio ? (
            <section aria-labelledby="bio-heading">
              <h2 id="bio-heading" className="font-display text-h3 font-bold text-ink-900">
                About {agent.name.split(' ')[0]}
              </h2>
              <p className="mt-3 whitespace-pre-line text-body leading-relaxed text-ink-600">
                {agent.bio}
              </p>
            </section>
          ) : null}

          <section aria-labelledby="agent-listings-heading">
            <SectionHeading
              eyebrow="Their portfolio"
              title="Listings by this agent"
              description={`${listings.length} ${listings.length === 1 ? 'property' : 'properties'} published by ${agent.name.split(' ')[0]}.`}
            />

            {listings.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {listings.map((listing) => (
                  <ListingCard key={listing.id} listing={listing} />
                ))}
              </div>
            ) : (
              <p className="rounded-2xl border border-ink-200 bg-white p-10 text-center text-body text-ink-500">
                {agent.name.split(' ')[0]} has no live listings at the moment.
              </p>
            )}
          </section>
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-6">
          <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
            <h2 className="font-display text-h5 font-bold text-ink-900">
              Contact {agent.name.split(' ')[0]}
            </h2>
            <div className="mt-4 flex flex-col gap-2.5 text-[13px] text-ink-600">
              <a
                href={`tel:${agent.phone}`}
                className="flex items-center gap-2.5 rounded transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              >
                <Phone className="size-4 shrink-0 text-ink-400" aria-hidden />
                {agent.phone}
              </a>
              <a
                href={`mailto:${agent.email}`}
                className="flex items-center gap-2.5 break-all rounded transition-colors hover:text-emerald-700 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
              >
                <Mail className="size-4 shrink-0 text-ink-400" aria-hidden />
                {agent.email}
              </a>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <Button variant="action" asChild>
                <a href={`tel:${agent.phone}`}>Call {agent.name.split(' ')[0]}</a>
              </Button>
              <Button variant="outline" asChild>
                <Link href={`/agencies/${agent.agencySlug}`}>See {agent.agencyName}</Link>
              </Button>
            </div>
          </section>

          <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
            <h2 className="font-display text-h5 font-bold text-ink-900">At a glance</h2>
            <ul className="mt-4 flex flex-col divide-y divide-ink-100">
              {facts.map((fact) => (
                <li
                  key={fact.label}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="text-[13px] text-ink-500">{fact.label}</span>
                  <span className="font-display text-[15px] font-bold tabular-nums text-ink-900">
                    {fact.value}
                  </span>
                </li>
              ))}
            </ul>
            {agent.district ? (
              <p className="mt-3 flex items-center gap-2 border-t border-ink-100 pt-3 text-[13px] text-ink-500">
                <MapPin className="size-3.5 text-ink-400" aria-hidden />
                Based in {agent.district}
              </p>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
