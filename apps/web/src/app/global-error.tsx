'use client';

import * as Sentry from '@sentry/nextjs';
import * as React from 'react';

/**
 * The last-resort error boundary.
 *
 * When the root layout itself fails, Next.js renders this file instead of the
 * application. It has to render without the application's own components,
 * because the components are what failed.
 *
 * The page a visitor sees here is deliberately plain. It says what happened
 * and offers a way out. It does not show a stack trace, a reference that
 * belongs to nobody, or a way to send the error on — the person reading it
 * cannot act on any of that, and the error has already been reported.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    console.error(error);

    Sentry.captureException(error, {
      tags: { digest: error.digest ?? 'none', boundary: 'global' },
    });
  }, [error]);

  return (
    <html lang="en-UG">
      <body
        style={{
          display: 'flex',
          minHeight: '100vh',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F4F6F5',
          color: '#17231F',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <div style={{ maxWidth: '32rem', textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, margin: 0 }}>Something went wrong</h1>

          <p style={{ marginTop: '12px', lineHeight: 1.6, color: '#475569' }}>
            The site could not start. This is usually temporary — try again, and if it keeps
            happening let us know.
          </p>

          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: '24px',
              padding: '12px 20px',
              borderRadius: '12px',
              border: 'none',
              background: '#123B31',
              color: '#F4F6F5',
              fontSize: '0.95rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
