import { CheckCircle2, Clock, CreditCard, ShieldCheck, TicketCheck, X } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';

import { FaqList } from '@/components/marketing/faq-list';
import { SectionHeading } from '@/components/ui/section-heading';
import { ViewingPassSteps } from '@/components/marketing/viewing-pass-steps';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Viewing passes — pay once for physical viewing',
  description:
    'Browse unlimited property photos free. Book a physical viewing with a one-time fee or a multi-property pass, unlock exact Google Maps directions, and tour with verified agents.',
  alternates: { canonical: '/viewing-pass' },
};

const INCLUDED = [
  'Browse unlimited verified photos free before paying anything',
  'Choose a time for one listing; any viewing fee is shown before you book',
  'Get a reference code to check your booking later without signing in',
  'Open exact directions after the agency confirms and any fee is paid',
  'Contact the agent directly if you need help with your visit',
];

const NOT_INCLUDED = [
  'A commitment to rent or buy — a viewing pass is not a binding lease or sale',
  'Hidden surcharges after you arrive at the property',
  'Legal or financial advice about a transaction',
  'Permission to move in before executing an agreement and settling final payment',
];

const FAQS = [
  {
    question: 'Does a viewing pass cost anything?',
    answer:
      'Browsing property photos is always free. Some listings have a viewing fee and others are free; the listing shows the amount before you choose a time. Multi-property passes are optional.',
  },
  {
    question: 'Do I really not need an account?',
    answer:
      'No. Book with your name and phone number, then keep the reference code. Use it on the View your viewing pass page to check the booking and open directions when they are ready.',
  },
  {
    question: 'How long is a pass valid for?',
    answer:
      'Your reference code stays tied to the appointment you booked. If you need to change the time, contact the agent using the number shown with your booking.',
  },
  {
    question: 'What happens after I request a pass?',
    answer:
      'The agency that published the listing is notified and confirms your slot — usually the same working day. Your reference code becomes active, and you turn up at the time you chose.',
  },
  {
    question: 'Can I get a pass for a property I saw somewhere else?',
    answer:
      'A pass is issued against a listing on WEB INFO-NET, because the agency has to be able to confirm it. If you found a property elsewhere, ask the agency to publish it, or contact them directly.',
  },
  {
    question: 'Is the pass a reservation?',
    answer:
      'It confirms a viewing appointment, not a rental or sale. If you decide you want the property, arrange that with the agency; they may ask for a holding deposit to take it off the market.',
  },
  {
    question: 'What if the agency does not reply?',
    answer:
      'Give them a working day, then tell us through the support centre. Every pass request is logged against the listing, so we can see exactly when it arrived and chase the agency on your behalf.',
  },
];

/**
 * The viewing pass page.
 *
 * A viewing pass is the platform's most distinctive idea, so the page
 * explains it properly: what it is, what it costs, how to get one, how long
 * it lasts and what it does not do.
 */
export default function ViewingPassPage() {
  return (
    <div>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-emerald-950">
        <div className="absolute inset-0 -z-10">
          <Image
            src="/images/hero/hero-01.webp"
            alt=""
            fill
            preload
            sizes="100vw"
            className="object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/85 to-emerald-950/60" />
        </div>

        <div className="container-page py-16 lg:py-24">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-gold-500/15 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-gold-300">
              <TicketCheck className="size-3.5" aria-hidden />
              Viewing passes
            </span>

            <h1 className="mt-5 font-display text-display font-extrabold tracking-[-0.032em] text-white">
              Browse photos free. Pay once for physical viewing.
            </h1>

            <p className="mt-5 text-body-lg text-emerald-50/85">
              Compare listings online for free, pay the one-time viewing fee by MTN MoMo, Airtel
              Money, or Visa/Card, unlock exact Google Maps directions, and tour with verified
              agents.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button variant="gold" size="lg" asChild>
                <Link href="/listings">
                  Find a property to view
                  <TicketCheck aria-hidden />
                </Link>
              </Button>
              <Button
                variant="outline"
                size="lg"
                className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
                asChild
              >
                <Link href="/contact">Ask a question</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-ink-200 bg-white">
        <div className="container-page flex flex-col items-start gap-3 py-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-h5 font-bold text-ink-900">
              Already booked a viewing?
            </h2>
            <p className="mt-1 text-[13px] text-ink-500">
              Use your reference code to check the booking and open directions when they are ready.
            </p>
          </div>
          <Button variant="primary" size="sm" asChild>
            <Link href="/viewings/access">View your pass</Link>
          </Button>
        </div>
      </section>

      {/* Multi-property passes */}
      <section className="border-b border-ink-200 bg-emerald-50/50">
        <div className="container-page flex flex-col items-start gap-4 py-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-body-sm text-ink-700">
            <span className="font-semibold text-ink-900">Looking at more than one property?</span>{' '}
            Some agencies also sell multi-property passes: one payment buys a bundle of viewing
            credits, and each credit covers one property you are eligible to see.
          </p>
          <Button variant="primary" size="sm" asChild>
            <Link href="/passes">
              <TicketCheck aria-hidden />
              Browse multi-property passes
            </Link>
          </Button>
        </div>
      </section>

      {/* How it works */}
      <section className="container-page py-16 lg:py-20">
        <SectionHeading
          eyebrow="Four steps"
          title="How a viewing pass works"
          description="From finding a listing to walking through the door, without registering anything."
        />

        <ViewingPassSteps />

        <div className="mt-10 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6">
          <p className="flex items-start gap-3 text-body text-ink-700">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-800" aria-hidden />
            <span>
              <span className="font-semibold">Transparent fees shown upfront.</span> Browsing
              listings and photos is free. Any one-time viewing fee or multi-property pass price is
              shown clearly before payment — never hidden afterwards.
            </span>
          </p>
        </div>
      </section>

      {/* What it includes */}
      <section className="border-y border-ink-200 bg-white">
        <div className="container-page grid gap-10 py-16 lg:grid-cols-2 lg:gap-16 lg:py-20">
          <div>
            <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
              What a pass includes
            </h2>
            <p className="mt-3 text-body text-ink-500">
              Everything you need to look properly, and nothing you have to pay for.
            </p>

            <ul className="mt-7 flex flex-col gap-4">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-3 text-body text-ink-700">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-green-600" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
              What a pass is not
            </h2>
            <p className="mt-3 text-body text-ink-500">
              We would rather be clear about the limits than have anybody disappointed at the gate.
            </p>

            <ul className="mt-7 flex flex-col gap-4">
              {NOT_INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-3 text-body text-ink-600">
                  <X className="mt-0.5 size-5 shrink-0 text-ink-300" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>

            <div className="mt-8 rounded-xl border border-ink-200 bg-surface-canvas p-5">
              <p className="flex items-start gap-3 text-[13px] leading-relaxed text-ink-600">
                <CreditCard className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                If anyone asks you for money to issue a viewing pass, it is not us. Report it
                through the{' '}
                <Link
                  href="/support"
                  className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
                >
                  customer support
                </Link>{' '}
                page.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Validity */}
      <section className="container-page py-16 lg:py-20">
        <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              The small print, plainly
            </p>
            <h2 className="mt-2 font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
              How long a pass lasts
            </h2>
            <p className="mt-3 text-body text-ink-500">
              Your reference code is tied to one property and one appointment. Keep it so you can
              check whether the agency confirmed and open directions when they are ready.
            </p>

            <div className="mt-7 flex flex-col gap-3">
              {[
                {
                  icon: Clock,
                  label: 'Your appointment',
                  detail: 'The code is tied to the time you selected.',
                },
                {
                  icon: TicketCheck,
                  label: 'One listing',
                  detail: 'One booking code for one property.',
                },
                {
                  icon: ShieldCheck,
                  label: 'No sign-in',
                  detail: 'Use your reference code to return to the booking.',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-start gap-3.5 rounded-xl border border-ink-200/80 bg-white p-4"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                    <item.icon className="size-4.5" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-display text-[15px] font-bold text-ink-900">
                      {item.label}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ink-500">{item.detail}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="font-display text-h3 font-bold tracking-[-0.014em] text-ink-900">
              Questions about viewing passes
            </h2>
            <div className="mt-5">
              <FaqList items={FAQS} defaultOpen={0} />
            </div>
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section className="border-t border-ink-200 bg-emerald-950">
        <div className="container-page flex flex-col items-start gap-6 py-16 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-white">
              Ready to look?
            </h2>
            <p className="mt-3 text-body text-emerald-100/80">
              Find a property you like and choose a viewing time. Any fee is shown before you
              confirm the booking.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button variant="gold" size="lg" asChild>
              <Link href="/listings">
                <TicketCheck aria-hidden />
                Browse properties
              </Link>
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white"
              asChild
            >
              <Link href="/support">Ask the support centre</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
