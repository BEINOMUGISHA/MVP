import { Bath, BedDouble, MapPin } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export interface PropertyCardProps {
  title: string;
  location: string;
  price: string;
  propertyType: string;
  amenities?: string[];
  bedrooms?: number;
  bathrooms?: number;
  imageUrl?: string;
  isVerified?: boolean;
}

/**
 * A listing summary card.
 *
 * Presentational only — it takes plain props so it can render on the server
 * and be reused inside the mobile app's equivalent screen.
 */
export function PropertyCard({
  title,
  location,
  price,
  propertyType,
  amenities = [],
  bedrooms,
  bathrooms,
  imageUrl,
  isVerified = false,
}: PropertyCardProps) {
  return (
    <Card className="overflow-hidden">
      <div className="relative aspect-[16/10] w-full bg-muted">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageUrl} alt={title} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm text-muted-foreground">
            No photo yet
          </div>
        )}
        {isVerified ? <Badge className="absolute left-3 top-3">Verified</Badge> : null}
      </div>

      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-semibold leading-tight">{title}</h3>
          <Badge variant="secondary" className="shrink-0">
            {propertyType}
          </Badge>
        </div>

        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="h-4 w-4" aria-hidden />
          {location}
        </p>

        <p className="text-lg font-semibold text-primary">{price}</p>

        {bedrooms !== undefined || bathrooms !== undefined ? (
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            {bedrooms !== undefined ? (
              <span className="flex items-center gap-1.5">
                <BedDouble className="h-4 w-4" aria-hidden />
                {bedrooms} bed
              </span>
            ) : null}
            {bathrooms !== undefined ? (
              <span className="flex items-center gap-1.5">
                <Bath className="h-4 w-4" aria-hidden />
                {bathrooms} bath
              </span>
            ) : null}
          </div>
        ) : null}

        {amenities.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {amenities.slice(0, 4).map((amenity) => (
              <li key={amenity}>
                <Badge variant="outline" className="font-normal">
                  {amenity}
                </Badge>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}
