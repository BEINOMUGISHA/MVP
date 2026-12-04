'use client';

import { Scale, X } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * The comparison tray.
 *
 * A visitor shortlists listings while they browse and compares them at the
 * end. The tray is the reminder that the shortlist exists, so it appears as
 * soon as there is something in it.
 *
 * The count is held in the browser rather than fetched on every render: the
 * comparison lives on the account, and the tray is told when it changes by
 * the buttons that change it.
 */
export interface CompareTrayProps {
  /** The listings currently in the comparison. */
  listings: Array<{ id: string; title: string; imageUrls: string[] }>;
  className?: string;
}

export function CompareTray({ listings, className }: CompareTrayProps) {
  const [items, setItems] = React.useState(listings);
  const [dismissed, setDismissed] = React.useState(false);

  // The server is the authority on what is in the comparison, so the tray
  // follows it. The adjustment happens during the render rather than in an
  // effect, so the tray never shows a list that is one render out of date.
  const [previousListings, setPreviousListings] = React.useState(listings);

  if (listings !== previousListings) {
    setPreviousListings(listings);
    setItems(listings);
  }

  // A change anywhere in the interface refreshes the tray.
  React.useEffect(() => {
    function refresh() {
      setDismissed(false);
      void fetch('/api/comparisons', { method: 'GET' })
        .then((response) => (response.ok ? response.json() : null))
        .then(
          (
            body: { properties?: Array<{ id: string; title: string; imageUrls: string[] }> } | null,
          ) => {
            if (body?.properties) setItems(body.properties);
          },
        )
        .catch(() => undefined);
    }

    window.addEventListener('win:comparison-changed', refresh);
    return () => window.removeEventListener('win:comparison-changed', refresh);
  }, []);

  if (items.length === 0 || dismissed) return null;

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white/95 backdrop-blur',
        className,
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <p className="hidden shrink-0 text-[13px] font-semibold text-ink-800 sm:block">
          Comparing {items.length} of 4
        </p>

        <ul className="flex flex-1 items-center gap-2 overflow-x-auto">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex shrink-0 items-center gap-2 rounded-lg border border-ink-200 bg-white py-1 pl-1 pr-2"
            >
              {item.imageUrls[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.imageUrls[0]} alt="" className="size-9 rounded object-cover" />
              ) : (
                <span className="size-9 rounded bg-ink-100" />
              )}
              <span className="max-w-[10rem] truncate text-[12px] font-medium text-ink-700">
                {item.title}
              </span>
            </li>
          ))}
        </ul>

        <Link
          href="/compare"
          className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-900 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-emerald-600/35"
        >
          <Scale className="size-4" aria-hidden />
          Compare
        </Link>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Hide the comparison tray"
          className="shrink-0 rounded-lg p-2 text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-800 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-emerald-600/30"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
