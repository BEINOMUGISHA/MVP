import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { twMerge } from 'tailwind-merge';

import { Text as MutedText } from '@/components/ui/text';

export interface PropertyCardProps extends ViewProps {
  title: string;
  location: string;
  price: string;
  propertyType: string;
  bedrooms?: number;
  bathrooms?: number;
  amenities?: string[];
}

/** A listing summary card for the mobile screens. */
export function PropertyCard({
  title,
  location,
  price,
  propertyType,
  bedrooms,
  bathrooms,
  amenities = [],
  className,
  ...props
}: PropertyCardProps) {
  return (
    <View
      className={twMerge('rounded-xl border border-border bg-card shadow-sm', className)}
      {...props}
    >
      <View className="aspect-[16/10] w-full items-center justify-center rounded-t-xl bg-muted">
        <MutedText className="text-sm">No photo yet</MutedText>
      </View>

      <View className="gap-2 p-4">
        <View className="flex-row items-start justify-between gap-2">
          <MutedText className="flex-1 text-base font-semibold text-foreground">{title}</MutedText>
          <View className="rounded-full bg-secondary px-2 py-0.5">
            <MutedText className="text-xs text-secondary-foreground">{propertyType}</MutedText>
          </View>
        </View>

        <MutedText className="text-sm">{location}</MutedText>
        <MutedText className="text-base font-semibold text-primary">{price}</MutedText>

        {bedrooms !== undefined || bathrooms !== undefined ? (
          <MutedText className="text-sm">
            {bedrooms ?? 0} bed · {bathrooms ?? 0} bath
          </MutedText>
        ) : null}

        {amenities.length > 0 ? (
          <View className="flex-row flex-wrap gap-1.5">
            {amenities.map((amenity) => (
              <View key={amenity} className="rounded-full border border-border px-2 py-0.5">
                <MutedText className="text-xs">{amenity}</MutedText>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}
