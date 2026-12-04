import { FlaskConical } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * The sample-data notice.
 *
 * The platform runs on realistic development fixtures until a Convex
 * deployment is connected. When that is the case, every page that shows
 * listings says so — a visitor must never mistake an invented listing for a
 * real one, and a reviewer must never be left guessing.
 *
 * The notice is not rendered at all when the data is live.
 */
export interface SampleDataNoticeProps {
  /** Where the data came from, so the wording can be precise. */
  source: 'sample' | 'live';
  className?: string;
}

export function SampleDataNotice({ source, className }: SampleDataNoticeProps) {
  if (source !== 'sample') return null;

  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-3 rounded-xl border border-gold-500/30 bg-gold-500/10 px-4 py-3',
        className,
      )}
    >
      <FlaskConical className="mt-0.5 size-4 shrink-0 text-gold-700" aria-hidden />
      <p className="text-[13px] leading-relaxed text-ink-700">
        <span className="font-semibold">Showing sample listings.</span> These are development
        fixtures used while the live database is being connected — they are not real properties
        available to rent or buy. Every other part of the site works exactly as it will in
        production.
      </p>
    </div>
  );
}
