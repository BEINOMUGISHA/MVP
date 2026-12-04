import {
  BadgeAlert,
  Building2,
  CalendarClock,
  Mail,
  MessageCircleQuestion,
  Phone,
  ShieldCheck,
  TicketCheck,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { ContactForm } from '@/components/forms/contact-form';
import { FaqList } from '@/components/marketing/faq-list';
import { SectionHeading } from '@/components/marketing/section-heading';

export const metadata: Metadata = {
  title: 'Customer support',
  description:
    'Get help with a listing, a viewing pass, an agency account or a report about something on WEB INFO-NET. Answers to common questions, plus a support team in Kampala.',
  alternates: { canonical: '/support' },
};

/** The categories a visitor most often needs help with. */
const TOPICS: { icon: LucideIcon; title: string; description: string; href: string }[] = [
  {
    icon: TicketCheck,
    title: 'Viewing passes',
    description:
      'Requesting a pass, confirming a slot, what to do when you turn up, and what happens if the agency does not reply.',
    href: '/viewing-pass',
  },
  {
    icon: CalendarClock,
    title: 'A listing that is wrong',
    description:
      'A property that has been taken, rented or sold but is still showing — or a price that does not match what you were told.',
    href: '/contact?subject=A%20listing%20that%20needs%20updating',
  },
  {
    icon: ShieldCheck,
    title: 'Reporting a problem',
    description:
      'Fraudulent listings, agents asking for money before a viewing, or anything that does not look right. We remove suspicious listings first and investigate after.',
    href: '/contact?subject=Reporting%20a%20problem',
  },
  {
    icon: Building2,
    title: 'Agency accounts',
    description:
      'Getting your agency verified, adding members to your team, publishing your first listing, and what happens during the review.',
    href: '/register?intent=agency',
  },
  {
    icon: Wrench,
    title: 'Rent and leases',
    description:
      'Security deposits, payment records, arrears, maintenance requests and the paperwork that goes with a tenancy.',
    href: '/contact?subject=Rent%20and%20leases',
  },
  {
    icon: MessageCircleQuestion,
    title: 'Your account',
    description:
      'Changing your details, resetting a password, deleting an account, or what happens to the properties you saved.',
    href: '/contact?subject=My%20account',
  },
];

/**
 * The customer support centre.
 *
 * Most visitors arrive here with a question rather than a problem, so the
 * page leads with the questions we are asked most and keeps the form below
 * them for everything else.
 */
export default function SupportPage() {
  return (
    <div className="container-page py-10 lg:py-16">
      <header className="max-w-3xl">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
          Help centre
        </p>
        <h1 className="mt-2 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
          Customer support
        </h1>
        <p className="mt-3 text-body text-ink-500">
          Answers to the questions we are asked most, and a way to reach a person when the answer is
          not here. We are based in Kampala and we answer every message within one working day.
        </p>
      </header>

      {/* Quick channels */}
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <a
          href="tel:+256772184500"
          className="group flex items-start gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 transition-colors group-hover:bg-emerald-900 group-hover:text-white">
            <Phone className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              Call us
            </span>
            <span className="mt-1 block font-display text-h5 font-bold text-ink-900">
              +256 772 184 500
            </span>
            <span className="mt-0.5 block text-[13px] text-ink-500">
              Monday to Friday, 8:00am – 5:00pm
            </span>
          </span>
        </a>

        <a
          href="mailto:support@webinfo-net.ug"
          className="group flex items-start gap-4 rounded-2xl border border-ink-200/80 bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 transition-colors group-hover:bg-emerald-900 group-hover:text-white">
            <Mail className="size-5" aria-hidden />
          </span>
          <span>
            <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              Email us
            </span>
            <span className="mt-1 block font-display text-h5 font-bold text-ink-900">
              support@webinfo-net.ug
            </span>
            <span className="mt-0.5 block text-[13px] text-ink-500">
              Replies within one working day
            </span>
          </span>
        </a>
      </div>

      {/* Topics */}
      <section className="mt-14" aria-labelledby="topics-heading">
        <SectionHeading
          eyebrow="What is it about?"
          title="Help topics"
          description="Jump to the area that matches your question."
        />

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TOPICS.map((topic) => (
            <Link
              key={topic.title}
              href={topic.href}
              className="group flex flex-col gap-3 rounded-2xl border border-ink-200/80 bg-white p-5 transition-all duration-200 ease-standard hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800 transition-colors group-hover:bg-emerald-900 group-hover:text-white">
                <topic.icon className="size-4.5" aria-hidden />
              </span>
              <h3 className="font-display text-h5 font-bold text-ink-900">{topic.title}</h3>
              <p className="text-[13px] leading-relaxed text-ink-500">{topic.description}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="mt-16 grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
            Asked most often
          </p>
          <h2 className="mt-2 font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
            Common questions
          </h2>
          <p className="mt-3 text-body text-ink-500">
            If your question is not answered here, send us a message and we will deal with it.
          </p>

          <div className="mt-6 rounded-xl border border-gold-500/30 bg-gold-500/10 p-4">
            <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-ink-700">
              <BadgeAlert className="mt-0.5 size-4 shrink-0 text-gold-700" aria-hidden />
              <span>
                <span className="font-semibold">Think something is a scam?</span> Report it straight
                away with the listing address. We take suspicious listings down first and
                investigate afterwards.
              </span>
            </p>
          </div>
        </div>

        <FaqList
          items={[
            {
              question: 'A listing says a property is available, but the agent says it is gone.',
              answer:
                'Listings are removed as soon as an agency marks one as rented, sold or expired, but there can be a short delay. Ask the agency to confirm, and report the listing through the form on this page so we can update it.',
            },
            {
              question: 'I sent an enquiry and nobody replied.',
              answer:
                'Give the agency a working day to reply. If you have not heard anything by then, report it here and we will contact the agency on your behalf. Every enquiry sent through the site is logged against the listing.',
            },
            {
              question: 'Can I book a viewing without an account?',
              answer:
                'Yes. Use the viewing pass form on any listing. You give a name, a phone number and the date that suits you, and the agency confirms with a reference code. No registration, no deposit.',
            },
            {
              question: 'The price on a listing does not match what the agent told me.',
              answer:
                'Tell us. The price shown on the listing is the one the agency published, and it should be the price they quote. If an agency is changing the price after publication, that is a problem we want to know about.',
            },
            {
              question: 'I found a scam or fraudulent listing.',
              answer:
                'Report it immediately with the listing URL and any messages you were sent. We remove suspicious listings first and investigate afterwards, and we will tell you what we found.',
            },
            {
              question: 'How do I correct my own contact details?',
              answer:
                'Sign in and open your profile from the account menu. If you cannot sign in — for example because you have lost your password — use the password reset link on the sign-in page, or contact us and we will help you back in.',
            },
            {
              question: 'Do you have an office I can visit?',
              answer:
                'Yes. We are at Plot 14, Ntinda Shopping Complex, Kampala. The office is open Monday to Friday, 8:00am to 5:00pm, and Saturday 9:00am to 1:00pm. Calling ahead is helpful, but not required.',
            },
          ]}
        />
      </section>

      {/* Form */}
      <section className="mt-16" aria-labelledby="support-form-heading">
        <div className="grid gap-10 rounded-3xl border border-ink-200/80 bg-white p-6 lg:grid-cols-[1fr_1.1fr] lg:gap-14 lg:p-10">
          <div>
            <h2
              id="support-form-heading"
              className="font-display text-h3 font-bold tracking-[-0.014em] text-ink-900"
            >
              Still need help?
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-500">
              Send us the details and we will get back to you. If it is about a specific property,
              include the listing address or paste the link — it saves a round of questions.
            </p>

            <ul className="mt-6 flex flex-col gap-3">
              {[
                'Include a phone number if it is quicker to call',
                'Tell us which listing it is about, if you can',
                'For a report, say what you saw and when',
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
          </div>

          <ContactForm
            kind="support"
            subject="Support request"
            note="We reply within one working day, Monday to Friday."
          />
        </div>
      </section>
    </div>
  );
}
