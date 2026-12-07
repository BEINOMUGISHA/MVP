'use client';

import { AlertOctagon } from 'lucide-react';
import * as Sentry from '@sentry/nextjs';
import Link from 'next/link';
import * as React from 'react';

import { Button } from '@/components/ui/button';

/**
 * The route-level error boundary.
 *
 * Next.js 16 hands the boundary a `retry` callback rather than a `reset`
 * function, so the visitor can try the request again without a full reload.
 */
export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  React.useEffect(() => {
    // Keep the detail in the server log rather than in the page, so the
    // visitor sees something calm and the engineers keep the trace.
    console.error(error);

    // The same error also goes to the error monitoring, tagged with the
    // reference the visitor is shown, so a report from a customer can be
    // matched to a stack trace.
    Sentry.captureException(error, {
      tags: { digest: error.digest ?? 'none' },
    });
  }, [error]);

  return (
    <div className="container-page flex flex-col items-center py-20 text-center lg:py-28">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
        <AlertOctagon className="size-7" aria-hidden />
      </span>

      <h1 className="mt-6 font-display text-h1 font-extrabold tracking-[-0.024em] text-ink-900">
        Something went wrong
      </h1>

      <p className="mt-3 max-w-lg text-body text-ink-500">
        We could not load this page. It is usually temporary — try again, and if it keeps happening
        let us know.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button variant="action" size="lg" onClick={() => retry()}>
          Try again
        </Button>
        <Button variant="outline" size="lg" asChild>
          <Link href="/listings">Browse properties</Link>
        </Button>
        <Button variant="ghost" size="lg" asChild>
          <Link href="/support">Contact support</Link>
        </Button>
      </div>

      {error.digest ? (
        <p className="mt-8 text-[12px] text-ink-400">
          Reference: <span className="font-mono">{error.digest}</span>
        </p>
      ) : null}
    </div>
  );
}
