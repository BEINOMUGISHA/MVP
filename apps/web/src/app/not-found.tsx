import { Building2, Compass, Home, LifeBuoy, Search } from 'lucide-react';
import Link from 'next/link';

import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';

/**
 * The 404 page.
 *
 * A visitor who lands here has followed a link that has gone stale, or
 * searched for a listing that has been taken down. The page offers the three
 * things they might actually want next.
 */
export default function NotFound() {
  return (
    <div className="container-page flex flex-col items-center py-20 text-center lg:py-28">
      <Logo size="lg" showDescriptor />

      <p className="mt-10 font-display text-display font-extrabold tracking-[-0.032em] text-emerald-800">
        404
      </p>

      <h1 className="mt-3 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
        We could not find that page
      </h1>

      <p className="mt-3 max-w-lg text-body text-ink-500">
        The link may be old, or the property may have been rented or sold and taken down. Nothing
        has gone wrong with your account.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button variant="action" size="lg" asChild>
          <Link href="/listings">
            <Search aria-hidden />
            Browse all properties
          </Link>
        </Button>
        <Button variant="outline" size="lg" asChild>
          <Link href="/">
            <Home aria-hidden />
            Back to the homepage
          </Link>
        </Button>
      </div>

      <div className="mt-12 grid w-full max-w-2xl gap-4 sm:grid-cols-3">
        {[
          {
            icon: Compass,
            title: 'Popular areas',
            detail: 'Ntinda, Kololo, Kisementi and more',
            href: '/listings?district=Kampala',
          },
          {
            icon: Building2,
            title: 'Agencies',
            detail: 'Browse verified agencies',
            href: '/agencies',
          },
          {
            icon: LifeBuoy,
            title: 'Need help?',
            detail: 'Our support team is in Kampala',
            href: '/support',
          },
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex flex-col items-center gap-2 rounded-2xl border border-ink-200/80 bg-white p-5 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-green-600/30"
          >
            <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800 transition-colors group-hover:bg-emerald-900 group-hover:text-white">
              <item.icon className="size-4.5" aria-hidden />
            </span>
            <span className="font-display text-[15px] font-bold text-ink-900">{item.title}</span>
            <span className="text-[12px] leading-snug text-ink-500">{item.detail}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
