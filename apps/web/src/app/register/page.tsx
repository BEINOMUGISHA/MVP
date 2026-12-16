import { Building2, CheckCircle2, Eye, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Logo } from '@/components/brand/logo';
import { RegisterForm } from '@/components/forms/register-form';
import { getCurrentUser } from '@/lib/auth/session';
import { dashboardDestinationForRole } from '@webinfo-net/shared';

export const metadata: Metadata = {
  title: 'Create an account',
  description:
    'Create a free WEB INFO-NET account to save properties, get alerts on saved searches, or publish listings for your agency.',
  alternates: { canonical: '/register' },
};

/**
 * The registration page.
 *
 * `?intent=agency` opens the form on the agent option, which is where the
 * header's "List a property" button points.
 */
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const intent = typeof params.intent === 'string' ? params.intent : undefined;
  const defaultRole = intent === 'agency' ? 'agent' : 'customer';

  const user = await getCurrentUser();
  if (user) {
    // An account that already exists belongs on its own dashboard.
    redirect(user.dashboard?.web ?? dashboardDestinationForRole(user.role));
  }

  return (
    <div className="container-page py-12 lg:py-20">
      <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        {/* Form */}
        <div className="mx-auto w-full max-w-xl lg:mx-0">
          <Link
            href="/"
            aria-label="WEB INFO-NET home"
            className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30 lg:hidden"
          >
            <Logo size="md" />
          </Link>

          <h1 className="mt-6 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900 lg:mt-0">
            Create your account
          </h1>
          <p className="mt-2 text-body text-ink-500">
            It takes a minute. Browsing properties never required an account — this is for saving,
            alerts and agency work.
          </p>

          <div className="mt-8">
            <RegisterForm defaultRole={defaultRole} />
          </div>

          <p className="mt-6 text-center text-[13px] text-ink-500">
            Already have an account?{' '}
            <Link
              href="/login"
              className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>

        {/* Brand panel */}
        <aside className="relative hidden overflow-hidden rounded-3xl bg-emerald-950 lg:block">
          <Image
            src="/images/hero/hero-03.webp"
            alt=""
            fill
            sizes="45vw"
            className="object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/80 to-emerald-950/40" />

          <div className="relative flex h-full flex-col justify-between p-10">
            <Logo size="lg" tone="inverse" showDescriptor />

            <div>
              <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-white">
                {defaultRole === 'agent'
                  ? 'Put your agency in front of the right people.'
                  : 'Your next place is on this site.'}
              </h2>

              <ul className="mt-7 flex flex-col gap-4">
                {(defaultRole === 'agent'
                  ? [
                      'Publish listings with photographs and floor plans',
                      'Track enquiries, viewings and tenants in one place',
                      'Collect rent, chase arrears and manage maintenance',
                    ]
                  : [
                      'Save the properties you like and compare them later',
                      'Get an email when a saved search finds something new',
                      'Message agencies directly, with no middleman fee',
                    ]
                ).map((point) => (
                  <li key={point} className="flex items-start gap-3 text-body text-emerald-50/85">
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-gold-400" aria-hidden />
                    {point}
                  </li>
                ))}
              </ul>

              <div className="mt-8 space-y-3 border-t border-white/10 pt-6">
                <p className="flex items-center gap-2 text-[13px] text-emerald-100/70">
                  <ShieldCheck className="size-4 shrink-0" aria-hidden />
                  We never sell your details, and never share them beyond the agency you contact.
                </p>
                <p className="flex items-center gap-2 text-[13px] text-emerald-100/70">
                  <Building2 className="size-4 shrink-0" aria-hidden />
                  Agency accounts are reviewed before listings go live.
                </p>
                <p className="flex items-center gap-2 text-[13px] text-emerald-100/70">
                  <Eye className="size-4 shrink-0" aria-hidden />
                  Browsing stays free, whether or not you ever sign up.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
