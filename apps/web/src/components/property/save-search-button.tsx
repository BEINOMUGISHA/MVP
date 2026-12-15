'use client';

import { Bookmark } from 'lucide-react';
import * as React from 'react';
import { useSearchParams } from 'next/navigation';

import { Button } from '@/components/ui/button';

export function SaveSearchButton({ resultCount }: { resultCount: number }) {
  const searchParams = useSearchParams();
  const [message, setMessage] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  async function saveSearch() {
    setBusy(true);
    setMessage(null);
    const filters: Record<string, unknown> = {};
    searchParams.forEach((value, key) => {
      filters[key] = value;
    });

    try {
      const response = await fetch('/api/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Saved property search',
          filters,
          resultCount,
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? 'The search could not be saved.');
      setMessage('Search saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The search could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void saveSearch()}
        loading={busy}
      >
        <Bookmark className="size-4" aria-hidden />
        Save search
      </Button>
      {message ? <span className="text-[12px] text-ink-500">{message}</span> : null}
    </div>
  );
}
