'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';

/**
 * The retry button on the offline page.
 *
 * `router.refresh()` asks the server for the page again. When the connection
 * is back it renders the page they wanted; when it is not, the service worker
 * answers with this page again — which is the honest answer, and better than
 * a button that does nothing.
 */
export function OfflineRetry({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  return (
    <button type="button" onClick={() => router.refresh()}>
      {children}
    </button>
  );
}
