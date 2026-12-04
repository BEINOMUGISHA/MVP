'use client';

import { useEffect } from 'react';

/**
 * Records that the visitor opened a listing.
 *
 * The counter lives on the server, so it is written by a mutation rather than
 * by the page render. The request is fired once per listing and its result is
 * deliberately ignored: the visitor is not waiting for it, and a failure here
 * must never interrupt reading a listing.
 */
export function RecordVisit({ propertyId }: { propertyId: string }) {
  useEffect(() => {
    const controller = new AbortController();

    void fetch('/api/properties/' + propertyId + '/view', {
      method: 'POST',
      signal: controller.signal,
    }).catch(() => undefined);

    return () => controller.abort();
  }, [propertyId]);

  return null;
}
