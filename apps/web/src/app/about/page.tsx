import { ArrowRight, Building2, Compass, Handshake, MapPin, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { SectionHeading } from '@/components/marketing/section-heading';
import { Testimonials } from '@/components/marketing/testimonials';
import { Button } from '@/components/ui/button';
import { COMPANY_FACTS, COMPANY_TIMELINE, TESTIMONIALS, VALUE_PROPOSITIONS } from '@/lib/content';

export const metadata: Metadata = {
  title: 'About WEB INFO-NET',
  description:
    'WEB INFO-NET is Uganda’s property marketplace: free to browse for buyers and tenants, with verified agencies and property management in one platform.',
  alternates: { canonical: '/about' },
};

const PRINCIPLES = [
  {
    icon: Compass,
    title: 'Start with the person looking',
    description:
      'Every design decision starts from the visitor who has a budget and a deadline. If a feature makes their search harder, it does not ship.',
  },
  {
    icon: Handshake,
    title: 'Trust, but show the working',
    description:
      'A badge is only worth something if you can see why it was issued. We publish who the agency is, who works there and when the listing was added.',
  },
  {
    icon: MapPin,
    title: 'Built for Uganda, not adapted to it',
    description:
      'Compounds with boreholes, servants quarters, monthly rent cycles, title searches at the Lands Commission. The details are the product.',
  },
];

/**
 * The about page.
 *
 * It answers the question a visitor actually has: is this a real company,
 * and can I trust it with my move?
 */
export default function AboutPage() {
  return (
    <div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-emerald-950">
        <div className="absolute inset-0 -z-10">
          <Image
            src="/images/hero/hero-02.jpg"
            alt=""
            fill
            preload
            sizes="100vw"
            className="object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/85 to-emerald-950/55" />
        </div>

        <div className="container-page py-16 lg:py-24">
          <div className="max-w-3xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-gold-400">
              About us
            </p>
            <h1 className="mt-4 font-display text-display font-extrabold tracking-[-0.032em] text-white">
              Property in Uganda, without the guesswork.
            </h1>
            <p className="mt-5 text-body-lg text-emerald-50/85">
              WEB INFO-NET is a marketplace and a management platform for the Ugandan property
              market. For people looking, that means a place to search that is free, honest and full
              of real photographs. For agencies, it means one workspace for listings, tenants,
              leases and rent.
            </p>
          </div>
        </div>
      </section>

      {/* Facts */}
      <section className="border-b border-ink-200 bg-white">
        <div className="container-page grid grid-cols-2 gap-8 py-12 lg:grid-cols-4">
          {COMPANY_FACTS.map((fact) => (
            <div key={fact.label} className="flex flex-col gap-1.5">
              <p className="font-display text-h2 font-extrabold tracking-[-0.02em] text-emerald-800">
                {fact.value}
              </p>
              <p className="text-[13px] text-ink-500">{fact.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* What we do */}
      <section className="container-page py-16 lg:py-20">
        <SectionHeading
          eyebrow="What we do"
          title="Two sides of one market"
          description="Most property platforms build for the seller and hope the buyer puts up with it. We built both sides at the same time."
        />

        <div className="grid gap-6 lg:grid-cols-2">
          <article className="flex flex-col gap-4 rounded-2xl border border-ink-200/80 bg-white p-7">
            <span className="flex size-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800">
              <Users className="size-5" aria-hidden />
            </span>
            <h3 className="font-display text-h4 font-bold text-ink-900">
              For buyers, tenants and landlords
            </h3>
            <p className="text-body leading-relaxed text-ink-600">
              Search every listing and photograph without an account. Filter by district, area,
              type, bedrooms and budget, all in shillings. Send an enquiry directly to the agency,
              or request a free viewing pass and turn up with a confirmed slot and a reference code.
            </p>
            <ul className="mt-1 flex flex-col gap-2.5 border-t border-ink-100 pt-5">
              {[
                'Free search, free photos, free enquiries',
                'Prices in shillings with the payment period stated',
                'Named agency and listing date on every property',
                'Verified agencies and named agents',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-[13px] text-ink-600">
                  <span
                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-emerald-600"
                    aria-hidden
                  />
                  {point}
                </li>
              ))}
            </ul>
            <Button variant="outline" className="mt-2 self-start" asChild>
              <Link href="/listings">
                Browse the listings
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </article>

          <article className="flex flex-col gap-4 rounded-2xl border border-ink-200/80 bg-white p-7">
            <span className="flex size-11 items-center justify-center rounded-xl bg-gold-500/15 text-gold-700">
              <Building2 className="size-5" aria-hidden />
            </span>
            <h3 className="font-display text-h4 font-bold text-ink-900">For agencies and agents</h3>
            <p className="text-body leading-relaxed text-ink-600">
              Publish your portfolio with photographs, floor plans and amenities. Manage tenants,
              leases, rent collection, arrears and maintenance from one workspace. Give each member
              of your team exactly the permissions they need, and keep a full audit trail.
            </p>
            <ul className="mt-1 flex flex-col gap-2.5 border-t border-ink-100 pt-5">
              {[
                'Listings, enquiries and viewing requests in one inbox',
                'Lease and payment records with arrears tracking',
                'Maintenance requests with a status workflow',
                'Roles for owners, administrators and agents',
              ].map((point) => (
                <li key={point} className="flex items-start gap-2.5 text-[13px] text-ink-600">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-gold-500" aria-hidden />
                  {point}
                </li>
              ))}
            </ul>
            <Button variant="outline" className="mt-2 self-start" asChild>
              <Link href="/register?intent=agency">
                Create an agency account
                <ArrowRight aria-hidden />
              </Link>
            </Button>
          </article>
        </div>
      </section>

      {/* Principles */}
      <section className="border-y border-ink-200 bg-emerald-950">
        <div className="container-page py-16 lg:py-20">
          <SectionHeading
            eyebrow="How we work"
            title="Three principles we hold to"
            tone="inverse"
          />

          <div className="grid gap-6 sm:grid-cols-3">
            {PRINCIPLES.map((principle) => (
              <div
                key={principle.title}
                className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-6"
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-white/10 text-gold-400">
                  <principle.icon className="size-5" aria-hidden />
                </span>
                <h3 className="font-display text-h5 font-bold text-white">{principle.title}</h3>
                <p className="text-[13px] leading-relaxed text-emerald-100/75">
                  {principle.description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {VALUE_PROPOSITIONS.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
              >
                <h3 className="font-display text-[15px] font-bold text-white">{item.title}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-emerald-100/70">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="container-page py-16 lg:py-20">
        <SectionHeading
          eyebrow="How we got here"
          title="From three agencies to thirty districts"
          description="The platform grew out of a problem agencies kept describing: too many wasted viewings, and no way to tell who was actually serious."
        />

        <ol className="relative flex flex-col gap-8 border-l border-ink-200 pl-8 sm:pl-10">
          {COMPANY_TIMELINE.map((entry) => (
            <li key={entry.year} className="relative">
              <span
                className="absolute -left-[2.4rem] top-1 flex size-4 items-center justify-center rounded-full bg-emerald-600 ring-4 ring-surface-canvas sm:-left-[2.9rem]"
                aria-hidden
              />
              <p className="font-display text-h5 font-extrabold text-emerald-800">{entry.year}</p>
              <h3 className="mt-1 font-display text-h5 font-bold text-ink-900">{entry.title}</h3>
              <p className="mt-2 max-w-2xl text-body leading-relaxed text-ink-600">
                {entry.description}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Testimonials */}
      <section className="border-y border-ink-200 bg-surface-canvas">
        <div className="container-page py-16 lg:py-20">
          <SectionHeading
            eyebrow="What people say"
            title="Testimonials"
            description="Tenants, buyers, landlords and the agents who work with them."
            align="center"
          />
          <Testimonials testimonials={TESTIMONIALS.slice(0, 3)} />
        </div>
      </section>

      {/* Contact */}
      <section className="container-page py-16 lg:py-20">
        <div className="flex flex-col items-start gap-6 rounded-3xl border border-ink-200/80 bg-white p-8 lg:flex-row lg:items-center lg:justify-between lg:p-12">
          <div className="max-w-xl">
            <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
              Come and see us
            </h2>
            <p className="mt-3 text-body text-ink-500">
              We are at Plot 14, Ntinda Shopping Complex, Kampala. The office is open Monday to
              Friday, 8:00am to 5:00pm, and Saturday morning. Calling ahead helps, but you are
              always welcome to walk in.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="action" size="lg" asChild>
              <Link href="/contact">Contact us</Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/support">Customer support</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
