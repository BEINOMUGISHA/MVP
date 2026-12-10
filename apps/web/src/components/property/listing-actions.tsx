'use client';

import { Heart, Scale, Check } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * The save and compare buttons on a listing.
 *
 * Both act on the signed-in account rather than on local state, so a visitor
 * who saves a listing on their phone finds it on their laptop.
 *
 * The buttons are optimistic: the heart fills the moment it is pressed, and
 * the request settles behind it. If the request fails the button returns to
 * where it was, because a heart that says "saved" when it is not is worse
 * than one that is briefly late.
 */
export interface ListingActionsProps {
  propertyId: string;
  /** Whether the visitor has already saved this listing. */
  isSaved?: boolean;
  /** Whether the listing is in the comparison. */
  isComparing?: boolean;
  /** Hides the labels, leaving the icons alone. */
  compact?: boolean;
  className?: string;
}

export function ListingActions({
  propertyId,
  isSaved = false,
  isComparing = false,
  compact = false,
  className,
}: ListingActionsProps) {
  const [saved, setSaved] = React.useState(isSaved);
  const [comparing, setComparing] = React.useState(isComparing);
  const [busy, setBusy] = React.useState(false);

  /*
   * The heart acknowledges the press.
   *
   * The counter is bumped only when the visitor saves something, never
   * when the page opens on an already-saved listing — a heart that jumps
   * about before anyone has touched it is noise. Remounting the icon on
   * the counter is what restarts the animation.
   */
  const [popCount, setPopCount] = React.useState(0);
  const [previousSaved, setPreviousSaved] = React.useState(isSaved);

  // When the server sends a different answer than the one on screen — the
  // listing was saved in another tab, say — the button follows it. The
  // adjustment happens during the render rather than in an effect, so the
  // button never shows a state that is one render out of date.
  const [previousIsSaved, setPreviousIsSaved] = React.useState(isSaved);
  const [previousIsComparing, setPreviousIsComparing] = React.useState(isComparing);

  if (isSaved !== previousIsSaved) {
    setPreviousIsSaved(isSaved);
    setSaved(isSaved);
  }

  if (saved !== previousSaved) {
    setPreviousSaved(saved);
    if (saved) {
      setPopCount((count) => count + 1);
    }
  }

  if (isComparing !== previousIsComparing) {
    setPreviousIsComparing(isComparing);
    setComparing(isComparing);
  }

  async function toggleSave() {
    if (busy) return;
    setBusy(true);

    const previous = saved;
    setSaved(!previous);

    try {
      const response = await fetch('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId, action: previous ? 'remove' : 'save' }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        setSaved(previous);
        if (response.status === 401) {
          window.dispatchEvent(new CustomEvent('win:sign-in-required'));
          return;
        }
        throw new Error(body.error ?? 'The listing could not be saved.');
      }
    } catch {
      setSaved(previous);
    } finally {
      setBusy(false);
    }
  }

  async function toggleCompare() {
    if (busy) return;
    setBusy(true);

    const previous = comparing;
    setComparing(!previous);

    try {
      const response = await fetch('/api/comparisons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ propertyId, action: previous ? 'remove' : 'add' }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        setComparing(previous);
        if (response.status === 401) {
          window.dispatchEvent(new CustomEvent('win:sign-in-required'));
          return;
        }
        throw new Error(body.error ?? 'The listing could not be compared.');
      }

      window.dispatchEvent(new CustomEvent('win:comparison-changed'));
    } catch {
      setComparing(previous);
    } finally {
      setBusy(false);
    }
  }

  const buttonClass = cn(
    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-emerald-600/30 disabled:opacity-60',
  );

  return (
    <div className={cn('flex items-center gap-2', className)}>
      <button
        type="button"
        onClick={() => void toggleSave()}
        disabled={busy}
        aria-pressed={saved}
        aria-label={saved ? 'Remove from saved properties' : 'Save this property'}
        className={cn(
          buttonClass,
          saved
            ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
            : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-300 hover:bg-emerald-50',
        )}
      >
        <Heart
          key={popCount}
          className={cn('size-3.5', saved && 'fill-current', popCount > 0 && 'favourite-pop')}
          aria-hidden
        />
        {compact ? null : saved ? 'Saved' : 'Save'}
      </button>

      <button
        type="button"
        onClick={() => void toggleCompare()}
        disabled={busy}
        aria-pressed={comparing}
        aria-label={comparing ? 'Remove from comparison' : 'Add to comparison'}
        className={cn(
          buttonClass,
          comparing
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
            : 'border-ink-200 bg-white text-ink-700 hover:border-emerald-300 hover:bg-emerald-50',
        )}
      >
        {comparing ? (
          <Check className="size-3.5" aria-hidden />
        ) : (
          <Scale className="size-3.5" aria-hidden />
        )}
        {compact ? null : comparing ? 'Comparing' : 'Compare'}
      </button>
    </div>
  );
}
