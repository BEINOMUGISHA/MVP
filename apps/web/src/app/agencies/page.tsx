import { Building2, Search } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { AgencyCard } from '@/components/agency/agency-card';
import { AgentCard } from '@/components/agency/agent-card';
import { SampleDataNotice } from '@/components/marketing/sample-data-notice';
import { SectionHeading } from '@/components/marketing/section-heading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isConvexConfigured } from '@/lib/data/convex-client';
import { getAgencies, getAgents } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Property agencies in Uganda',
  description:
    'Browse verified property agencies across Kampala, Wakiso and 30+ districts. Every agency is checked before it can publish on WEB INFO-NET.',
  alternates: { canonical: '/agencies' },
};

/**
 * The agency directory.
 *
 * Verified agencies sort to the top, but unverified ones stay visible rather
 * than being hidden — a visitor is better served by knowing which agencies
 * have not been checked yet than by a directory with a hole in it.
 */
export default async function AgenciesPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const search = typeof params.search === 'string' ? params.search : undefined;
  const verifiedOnly = params.verified === 'true';

  const [agencies, agents] = await Promise.all([
    getAgencies({ search, verifiedOnly, limit: 60 }),
    getAgents({ limit: 12 }),
  ]);

  const source = isConvexConfigured() ? 'live' : 'sample';
  const verifiedCount = agencies.filter((agency) => agency.isVerified).length;

  return (
    <div className="container-page py-10 lg:py-14">
      <header className="max-w-3xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">Directory</p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Property agencies in Uganda
        </h1>
        <p className="mt-3 text-body text-ink-500">
          {agencies.length} {agencies.length === 1 ? 'agency' : 'agencies'} listed, {verifiedCount}{' '}
          of them verified. Every agency names the people who work there, so you always know who you
          are dealing with before you pick up the phone.
        </p>
      </header>

      {source === 'sample' ? <SampleDataNotice source={source} className="mt-8" /> : null}

      {/* Search */}
      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form action="/agencies" className="relative flex-1" role="search">
          <label htmlFor="agency-search" className="sr-only">
            Search agencies
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-400"
            aria-hidden
          />
          <Input
            id="agency-search"
            name="search"
            type="search"
            defaultValue={search ?? ''}
            placeholder="Search by agency name, district or area"
            className="pl-10"
          />
          {verifiedOnly ? <input type="hidden" name="verified" value="true" /> : null}
        </form>

        <div className="flex gap-2">
          <Button variant={verifiedOnly ? 'primary' : 'outline'} asChild>
            <Link href={verifiedOnly ? '/agencies' : '/agencies?verified=true'}>
              {verifiedOnly ? 'Showing verified only' : 'Verified only'}
            </Link>
          </Button>
        </div>
      </div>

      {/* Agencies */}
      <section className="mt-10" aria-label="Agencies">
        {agencies.length > 0 ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {agencies.map((agency) => (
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
          <div className="rounded-2xl border border-ink-200 bg-white p-12 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700">
              <Building2 className="size-6" aria-hidden />
            </span>
            <h2 className="mt-4 font-display text-h4 font-bold text-ink-900">No agencies match</h2>
            <p className="mx-auto mt-2 max-w-md text-[13px] text-ink-500">
              Try a different search term, or browse the full list of agencies.
            </p>
            <Button variant="outline" className="mt-5" asChild>
              <Link href="/agencies">Show all agencies</Link>
            </Button>
          </div>
        )}
      </section>

      {/* Agents */}
      <section className="mt-16 border-t border-ink-200 pt-14" aria-label="Agents">
        <SectionHeading
          eyebrow="The people behind the listings"
          title="Find an agent"
          description="Every agent on the platform works for a named agency. Contact them directly, or see their agency's full portfolio."
          action={
            <Button variant="outline" asChild>
              <Link href="/agencies">All agencies</Link>
            </Button>
          }
        />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {agents.map((agent) => (
            <AgentCard
              key={agent.id}
              id={agent.id}
              name={agent.name}
              slug={agent.slug}
              title={agent.title}
              agencyName={agent.agencyName}
              agencySlug={agent.agencySlug}
              agencyVerified={agent.agencyVerified}
              isVerified={agent.isVerified}
              email={agent.email}
              phone={agent.phone}
              listingCount={agent.listingCount}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
