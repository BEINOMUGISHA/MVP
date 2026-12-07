'use client';

import { AlertOctagon } from 'lucide-react';
import * as Sentry from '@sentry/nextjs';
import Link from 'next/link';
import * as React from 'react';

import { Button } from '@/components/ui/button';

/**
 * The platform administration error boundary.
 *
 * It sits inside the administration area so that one administrator's screen
 * failing does not take the platform's other screens down with it.
 */
export default function AdminError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  React.useEffect(() => {
    console.error(error);

    Sentry.captureException(error, {
      tags: { digest: error.digest ?? 'none' },
    });
  }, [error]);

  return (
    <div className="container-page flex flex-col items-center py-20 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-danger/10 text-danger">
        <AlertOctagon className="size-7" aria-hidden />
      </span>

      <h1 className="mt-6 font-display text-h2 font-extrabold tracking-[-0.02em] text-ink-900">
        This screen did not load
      </h1>

      <p className="mt-3 max-w-lg text-body text-ink-500">
        The platform is still running. Try this screen again, and if it keeps failing, check the
        server log.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Button variant="action" size="lg" onClick={() => retry()}>
          Try again
        </Button>
        <Button variant="outline" size="lg" asChild>
          <Link href="/admin">Back to administration</Link>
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
