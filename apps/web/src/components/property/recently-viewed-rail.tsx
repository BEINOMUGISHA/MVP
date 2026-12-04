import { History } from 'lucide-react';
import Link from 'next/link';

import { ListingCard } from '@/components/property/listing-card';
import { SectionHeading } from '@/components/marketing/section-heading';
import { getRecentlyViewed } from '@/lib/data/repository';

/**
 * The recently-viewed rail.
 *
 * A visitor who has looked at three houses and then gone to lunch wants to
 * come back to them without searching again. The rail is that way back.
 *
 * It is personal, so it only appears for a signed-in visitor who has actually
 * opened something.
 */
export interface RecentlyViewedRailProps {
  /** Hides the rail when there is nothing to show. */
  className?: string;
}

export async function RecentlyViewedRail({ className }: RecentlyViewedRailProps) {
  const viewed = await getRecentlyViewed();

  if (viewed.length === 0) return null;

  return (
    <section className={className} aria-label="Recently viewed properties">
      <SectionHeading
        eyebrow="Your history"
        title="Recently viewed"
        description="The properties you looked at most recently."
        action={
          <Link
            href="/saved"
            className="text-[13px] font-semibold text-emerald-700 transition-colors hover:text-emerald-900"
          >
            Saved properties
          </Link>
        }
      />

      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {viewed.slice(0, 4).map((item) => (
          <li key={item.property.id}>
            <ListingCard listing={item.property} />
          </li>
        ))}
      </ul>

      <p className="mt-4 flex items-center gap-1.5 text-[12px] text-ink-400">
        <History className="size-3.5" aria-hidden />
        Only you can see what you have viewed.
      </p>
    </section>
  );
}
