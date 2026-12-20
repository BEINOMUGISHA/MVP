import { AMENITY_LABELS, formatRelativeTime } from '@webinfo-net/shared';

import { PropertyCard } from '@/components/property/property-card';
import { locationLabel, listingPrice } from '@/lib/format';
import type { ListingSummary } from '@/lib/data/types';

/**
 * Listing card.
 *
 * Adapts the data model to the presentational card, so every page that shows
 * a listing renders the same price, the same location and the same link.
 */
export interface ListingCardProps {
  listing: ListingSummary;
  /** Marks a listing published in the last week. */
  isNew?: boolean;
  className?: string;
}

/** A listing published within the last seven days is worth calling "new". */
function isRecentlyAdded(listing: ListingSummary): boolean {
  const published = listing.publishedAt ?? listing.createdAt;
  if (!published) return false;
  return Date.now() - published < 7 * 24 * 60 * 60 * 1000;
}

export function ListingCard({ listing, isNew, className }: ListingCardProps) {
  const price = listingPrice(listing);
  const area = listing.sizeSqm ?? listing.plotSizeSqm;

  return (
    <PropertyCard
      href={`/listings/${listing.slug}`}
      title={listing.title}
      location={locationLabel(listing)}
      price={price.amount}
      priceSuffix={price.suffix}
      propertyType={listing.propertyType.replace(/-/g, ' ')}
      bedrooms={listing.bedrooms}
      bathrooms={listing.bathrooms}
      area={area}
      amenities={listing.amenities.slice(0, 3).map((amenity) => AMENITY_LABELS[amenity])}
      imageUrl={listing.imageUrls[0]}
      imagePlaceholderUrl={listing.imageThumbnailUrls?.[0]}
      imageAlt={listing.title}
      agency={
        listing.agency
          ? {
              name: listing.agency.name,
              verified: listing.agency.isVerified,
              slug: listing.agency.slug,
            }
          : undefined
      }
      listedAt={formatRelativeTime(listing.publishedAt ?? listing.createdAt)}
      isVerified={listing.isVerified}
      isNew={isNew ?? isRecentlyAdded(listing)}
      className={className}
    />
  );
}
