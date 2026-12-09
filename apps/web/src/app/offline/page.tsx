import { CloudOff, Map, RefreshCw, Search } from 'lucide-react';
import Link from 'next/link';

import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { OfflineRetry } from '@/components/pwa/offline-retry';

/**
 * The offline page.
 *
 * This is what a customer sees when the network is gone. It is not an error
 * page: nothing has gone wrong, the connection simply is not there, and the
 * page says so in a way that does not make the platform look broken.
 *
 * It also says what still works, because the honest answer is that more works
 * than a browser's error page would suggest — the listings that have already
 * been seen are still on the device, and the app can be installed for next
 * time.
 */
export default function OfflinePage() {
  return (
    <div className="container-page flex flex-col items-center py-20 text-center lg:py-28">
      <Logo size="lg" showDescriptor />

      <span className="mt-10 flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-800">
        <CloudOff className="size-6" aria-hidden />
      </span>

      <h1 className="mt-6 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
        You are offline
      </h1>

      <p className="mt-3 max-w-lg text-body text-ink-500">
        There is no connection right now, so the listings and the map cannot be loaded. Nothing has
        gone wrong with your account, and nothing you have arranged has been lost.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <OfflineRetry>
          <Button variant="action" size="lg">
            <RefreshCw aria-hidden />
            Try again
          </Button>
        </OfflineRetry>

        <Button variant="outline" size="lg" asChild>
          <Link href="/listings">
            <Search aria-hidden />
            Browse all properties
          </Link>
        </Button>
      </div>

      <div className="mt-12 grid w-full max-w-2xl gap-4 sm:grid-cols-2">
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-ink-200/80 bg-white p-5 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
            <Map className="size-4.5" aria-hidden />
          </span>
          <span className="font-display text-[15px] font-bold text-ink-900">The map</span>
          <span className="text-[12px] leading-snug text-ink-500">
            Needs a connection. Open Google Maps instead — it works offline once you have the area.
          </span>
        </div>

        <div className="flex flex-col items-center gap-2 rounded-2xl border border-ink-200/80 bg-white p-5 text-center">
          <span className="flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
            <RefreshCw className="size-4.5" aria-hidden />
          </span>
          <span className="font-display text-[15px] font-bold text-ink-900">Your viewings</span>
          <span className="text-[12px] leading-snug text-ink-500">
            Your reference is all you need. Open it again when the signal comes back.
          </span>
        </div>
      </div>
    </div>
  );
}
