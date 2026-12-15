'use client';

import Link from 'next/link';
import * as React from 'react';
import type { SavedSearchRecord } from '@webinfo-net/shared/catalogue';

import { Button } from '@/components/ui/button';

export function SavedSearchesManager({ searches }: { searches: SavedSearchRecord[] }) {
  const [items, setItems] = React.useState(searches);
  const [busy, setBusy] = React.useState<string | null>(null);

  async function removeSearch(id: string) {
    setBusy(id);
    try {
      const response = await fetch(`/api/saved-searches/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!response.ok) return;
      setItems((current) => current.filter((item) => item._id !== id));
    } finally {
      setBusy(null);
    }
  }

  if (items.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="font-display text-h4 font-bold text-ink-900">Saved searches</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => {
          const params = new URLSearchParams();
          for (const [key, value] of Object.entries(item.filters)) {
            if (typeof value === 'string') params.set(key, value);
            if (typeof value === 'number') params.set(key, String(value));
            if (typeof value === 'boolean') params.set(key, String(value));
          }

          return (
            <article key={item._id} className="rounded-xl border border-ink-200 bg-white p-4">
              <p className="font-semibold text-ink-900">{item.name}</p>
              <p className="mt-1 text-[12px] text-ink-500">
                {item.resultCount ?? 0} matching properties
              </p>
              <div className="mt-3 flex gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/listings${params.size ? `?${params.toString()}` : ''}`}>
                    Run search
                  </Link>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  loading={busy === item._id}
                  onClick={() => void removeSearch(item._id)}
                >
                  Remove
                </Button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
