import { CheckCircle2, Search, ShieldCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { dashboardDestinationForRole, landingPathFor } from '@webinfo-net/shared';

import { LoginForm } from '@/components/forms/login-form';
import { Logo } from '@/components/brand/logo';
import { getCurrentUser } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Sign in',
  description:
    'Sign in to your WEB INFO-NET account to save properties, get alerts on saved searches and manage your agency listings.',
  alternates: { canonical: '/login' },
};

/**
 * The sign-in page.
 *
 * A visitor who is already signed in has no business here, so they are sent
 * on to the listings.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const redirectTo =
    typeof params.next === 'string' && params.next.startsWith('/') ? params.next : undefined;

  const user = await getCurrentUser();
  if (user) {
    // Somebody who is already signed in has no business on this page: they
    // belong on the dashboard their account gives them.
    redirect(
      user.dashboard
        ? landingPathFor(user.dashboard, redirectTo)
        : dashboardDestinationForRole(user.role),
    );
  }

  return (
    <div className="container-page py-12 lg:py-20">
      <div className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
        {/* Form */}
        <div className="mx-auto w-full max-w-md">
          <Link
            href="/"
            aria-label="WEB INFO-NET home"
            className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30 lg:hidden"
          >
            <Logo size="md" />
          </Link>

          <h1 className="mt-6 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900 lg:mt-0">
            Sign in
          </h1>
          <p className="mt-2 text-body text-ink-500">
            Welcome back. Sign in to reach your saved properties and alerts.
          </p>

          <div className="mt-8">
            <LoginForm redirectTo={redirectTo} />
          </div>

          <p className="mt-6 text-center text-[13px] text-ink-500">
            Do not have an account?{' '}
            <Link
              href="/register"
              className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
            >
              Create one
            </Link>
          </p>

          <div className="mt-8 rounded-xl border border-ink-200 bg-white p-4">
            <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-ink-600">
              <Search className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden />
              <span>
                You do not need an account to look at properties. Every listing, photograph and
                agency profile is open to everyone.{' '}
                <Link
                  href="/listings"
                  className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
                >
                  Browse listings
                </Link>
              </span>
            </p>
          </div>
        </div>

        {/* Brand panel */}
        <aside className="relative hidden overflow-hidden rounded-3xl bg-emerald-950 lg:block">
          <Image
            src="/images/hero/hero-02.webp"
            alt=""
            fill
            sizes="50vw"
            className="object-cover opacity-35"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/80 to-emerald-950/40" />

          <div className="relative flex h-full flex-col justify-between p-10">
            <Logo size="lg" tone="inverse" showDescriptor />

            <div>
              <h2 className="font-display text-h2 font-extrabold tracking-[-0.02em] text-white">
                Everything you need to move.
              </h2>
              <ul className="mt-7 flex flex-col gap-4">
                {[
                  'Save properties and come back to them later',
                  'Get email alerts the moment a saved search finds something',
                  'Manage your agency listings, tenants and leases in one place',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-3 text-body text-emerald-50/85">
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-gold-400" aria-hidden />
                    {point}
                  </li>
                ))}
              </ul>

              <p className="mt-8 flex items-center gap-2 border-t border-white/10 pt-6 text-[13px] text-emerald-100/70">
                <ShieldCheck className="size-4 shrink-0" aria-hidden />
                Your details are never sold, and never shared beyond the agency you contact.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
