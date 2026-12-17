import { TicketCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/states';
import { CreditExplainer, PassCatalogue } from '@/components/viewing-passes/pass-catalogue';
import { getPassCatalogue } from '@/lib/data/repository';

export const metadata: Metadata = {
  title: 'Viewing passes — WEB INFO-NET',
  description:
    'Buy a bundle of viewing credits and see as many eligible properties as your pass allows.',
  alternates: { canonical: '/passes' },
};

/**
 * The multi-property viewing pass catalogue.
 *
 * A customer pays once and receives *credits*. One credit authorises one
 * viewing of an eligible property, so the size of the pass is the size of the
 * shop — three properties, five, ten, or whatever the agency has configured.
 *
 * The prices, the credit counts, the validity and the policies all come from
 * the packages the agencies have set up, so nothing on this page is a default
 * the platform invented.
 */
export default async function PassesPage() {
  const packages = await getPassCatalogue();

  return (
    <div className="container-page py-12 lg:py-16">
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-4">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-800">
            <TicketCheck className="size-3.5" aria-hidden />
            Multi-property passes
          </span>

          <h1 className="max-w-3xl font-display text-display font-extrabold tracking-[-0.03em] text-ink-900">
            Buy a bundle of viewings, and see them one credit at a time.
          </h1>

          <p className="max-w-2xl text-body-lg text-ink-600">
            One payment buys a set of viewing credits. Each credit covers one property you are
            eligible to view, and cancelling a booking returns it to your wallet.
          </p>

          <div className="flex flex-wrap gap-3">
            <Button variant="primary" asChild>
              <Link href="/wallet">Open my wallet</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/listings">Browse properties</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/viewings/access">Already booked? View your pass</Link>
            </Button>
          </div>
        </header>

        <CreditExplainer />

        <section aria-labelledby="catalogue" className="flex flex-col gap-5">
          <div>
            <h2
              id="catalogue"
              className="font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900"
            >
              Passes on sale
            </h2>
            <p className="mt-2 text-body text-ink-500">
              Every pass below was configured by the agency that sells it.
            </p>
          </div>

          {packages.length > 0 ? (
            <PassCatalogue packages={packages} />
          ) : (
            <Card>
              <CardContent className="py-4">
                <EmptyState
                  layout="page"
                  icon={TicketCheck}
                  title="No passes are on sale yet"
                  description="Agencies publish their viewing passes here, with the price, the number of credits and the terms that go with them."
                  action={{ label: 'Browse properties', href: '/listings' }}
                />
              </CardContent>
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}
