'use client';

import { AlertOctagon } from 'lucide-react';
import * as Sentry from '@sentry/nextjs';
import Link from 'next/link';
import * as React from 'react';

import { Button } from '@/components/ui/button';

/**
 * The dashboard's error boundary.
 *
 * It sits inside the dashboard rather than at the root of the app, so a
 * screen that fails to load does not take the whole site down with it: the
 * visitor is offered the way back into their own workspace, and the rest of
 * the platform stays reachable.
 */
export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  React.useEffect(() => {
    // The detail stays in the server log; the visitor is shown something calm
    // and the engineers keep the trace.
    console.error(error);

    Sentry.captureException(error, {
      tags: { digest: error.digest ?? 'none' },
    });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-canvas px-6 py-16">
      <div className="flex max-w-lg flex-col items-center text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
          <AlertOctagon className="size-7" aria-hidden />
        </span>

        <h1 className="mt-6 font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
          This screen did not load
        </h1>

        <p className="mt-3 text-body text-ink-500">
          The rest of your workspace is fine. Try this screen again, and if it keeps failing, let us
          know.
        </p>

        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button variant="action" size="lg" onClick={() => retry()}>
            Try again
          </Button>
          <Button variant="outline" size="lg" asChild>
            <Link href="/dashboard">Back to the dashboard</Link>
          </Button>
        </div>

        {error.digest ? (
          <p className="mt-8 text-[12px] text-ink-400">
            Reference: <span className="font-mono">{error.digest}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
