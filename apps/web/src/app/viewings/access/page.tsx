import type { Metadata } from 'next';

import { ViewingAccessLookup } from '@/components/viewings/viewing-access-lookup';

export const metadata: Metadata = {
  title: 'View your viewing pass — WEB INFO-NET',
  description: 'Look up your viewing booking with its reference code. No account needed.',
  robots: { index: false, follow: false },
};

export default async function ViewingAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string | string[] }>;
}) {
  const params = await searchParams;
  const initialCode = typeof params.code === 'string' ? params.code : '';

  return (
    <main className="container-page py-10 lg:py-14">
      <div className="mx-auto flex max-w-2xl flex-col gap-5">
        <header>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-700">
            No account needed
          </p>
          <h1 className="mt-2 font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
            Find your viewing
          </h1>
          <p className="mt-2 text-body text-ink-600">
            Enter the VW code from your booking confirmation to check your viewing time, payment
            status and directions.
          </p>
        </header>
        <ViewingAccessLookup initialCode={initialCode} />
      </div>
    </main>
  );
}
