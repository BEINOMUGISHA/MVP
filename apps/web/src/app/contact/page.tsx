import { Building2, Clock, Mail, MapPin, Phone, TicketCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { ContactForm } from '@/components/forms/contact-form';

export const metadata: Metadata = {
  title: 'Contact us',
  description:
    'Talk to the WEB INFO-NET team about a listing, an agency account or anything else. Kampala office, phone, email and a form that reaches a person.',
  alternates: { canonical: '/contact' },
};

const CHANNELS = [
  {
    icon: Phone,
    title: 'Call the office',
    detail: '+256 772 184 500',
    href: 'tel:+256772184500',
    note: 'Monday to Friday, 8:00am – 5:00pm',
  },
  {
    icon: Mail,
    title: 'Send an email',
    detail: 'hello@webinfo-net.ug',
    href: 'mailto:hello@webinfo-net.ug',
    note: 'We reply within one working day',
  },
  {
    icon: MapPin,
    title: 'Visit the office',
    detail: 'Plot 14, Ntinda Shopping Complex, Kampala',
    href: 'https://www.google.com/maps/search/?api=1&query=Ntinda+Shopping+Complex+Kampala',
    note: 'Saturday 9:00am – 1:00pm',
  },
];

/**
 * The contact page.
 *
 * Three ways to reach us and a form that goes to a person. The form reads
 * the `subject` from the query string, so the "forgotten your password" link
 * on the sign-in page lands here with the right subject already filled in.
 */
export default async function ContactPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const subject = typeof params.subject === 'string' ? params.subject : '';
  const context = typeof params.context === 'string' ? params.context : undefined;

  return (
    <div className="container-page py-10 lg:py-16">
      <header className="max-w-3xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Get in touch
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Contact us
        </h1>
        <p className="mt-3 text-body text-ink-500">
          A question about a listing, an agency account, or a problem with something you saw on the
          site? Tell us and a person will answer. We are a small team in Kampala, so you will hear
          back from someone who can actually do something about it.
        </p>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-14">
        {/* Channels */}
        <div className="flex flex-col gap-6">
          <ul className="flex flex-col gap-3">
            {CHANNELS.map((channel) => (
              <li key={channel.title}>
                <a
                  href={channel.href}
                  target={channel.href.startsWith('http') ? '_blank' : undefined}
                  rel={channel.href.startsWith('http') ? 'noreferrer' : undefined}
                  className="group flex items-start gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 transition-colors group-hover:bg-emerald-900 group-hover:text-white">
                    <channel.icon className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
                      {channel.title}
                    </span>
                    <span className="mt-1 block font-display text-h5 font-bold text-ink-900">
                      {channel.detail}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ink-500">{channel.note}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>

          {/* Office hours */}
          <section className="rounded-2xl border border-ink-200/80 bg-white p-5">
            <h2 className="flex items-center gap-2 font-display text-h5 font-bold text-ink-900">
              <Clock className="size-4.5 text-emerald-700" aria-hidden />
              Office hours
            </h2>
            <dl className="mt-4 flex flex-col divide-y divide-ink-100 text-[13px]">
              {[
                { day: 'Monday – Friday', hours: '8:00am – 5:00pm' },
                { day: 'Saturday', hours: '9:00am – 1:00pm' },
                { day: 'Sunday', hours: 'Closed' },
              ].map((row) => (
                <div key={row.day} className="flex items-center justify-between gap-4 py-2.5">
                  <dt className="text-ink-600">{row.day}</dt>
                  <dd className="font-semibold text-ink-900">{row.hours}</dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Quick links */}
          <section className="rounded-2xl border border-ink-200/80 bg-surface-canvas p-5">
            <h2 className="font-display text-h5 font-bold text-ink-900">
              Looking for something else?
            </h2>
            <ul className="mt-4 flex flex-col gap-3">
              {[
                {
                  icon: TicketCheck,
                  label: 'How viewing passes work',
                  href: '/viewing-pass',
                  detail: 'Free, no-signup permission to view a property',
                },
                {
                  icon: Building2,
                  label: 'List a property with your agency',
                  href: '/register?intent=agency',
                  detail: 'Create an agency account and start publishing',
                },
              ].map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="flex items-start gap-3 rounded-lg p-2 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-800">
                      <item.icon className="size-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-[13px] font-semibold text-ink-900">
                        {item.label}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-ink-500">{item.detail}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Form */}
        <section aria-labelledby="form-heading" className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-ink-200/80 bg-white p-6 lg:p-8">
            <h2
              id="form-heading"
              className="font-display text-h3 font-bold tracking-[-0.014em] text-ink-900"
            >
              Send us a message
            </h2>
            <p className="mt-2 text-[13px] text-ink-500">
              Fields marked with an asterisk are required. We never share your details.
            </p>

            <div className="mt-6">
              <ContactForm
                kind="contact"
                subject={subject}
                context={context}
                note="We reply within one working day. If your question is about a specific listing, please include the listing address or link."
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
