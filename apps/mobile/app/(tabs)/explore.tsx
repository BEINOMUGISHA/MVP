import { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PropertyCard } from '@/components/property/property-card';
import { Button } from '@/components/ui/button';
import { Text as MutedText } from '@/components/ui/text';
import { DISTRICT_NAMES } from '@webinfo-net/shared';

/**
 * Sample data used until the Convex backend is connected.
 * The filter state already matches `searchPropertiesSchema` so wiring the
 * real query later is a drop-in change.
 */
const SAMPLE_LISTINGS = [
  {
    id: 'sample-1',
    title: '3 Bedroom House for Rent',
    location: 'Ntinda, Kampala',
    district: 'Kampala',
    price: 'UGX 1,200,000/month',
    propertyType: 'House',
    bedrooms: 3,
    bathrooms: 2,
    amenities: ['Fenced compound', 'Borehole', 'Parking'],
  },
  {
    id: 'sample-2',
    title: '2 Bedroom Apartment',
    location: 'Kololo, Kampala',
    district: 'Kampala',
    price: 'UGX 900,000/month',
    propertyType: 'Apartment',
    bedrooms: 2,
    bathrooms: 2,
    amenities: ['Parking', 'Elevator', 'Gym'],
  },
  {
    id: 'sample-3',
    title: 'Bungalow for Sale',
    location: 'Mbarara Central',
    district: 'Mbarara',
    price: 'UGX 450,000,000',
    propertyType: 'Bungalow',
    bedrooms: 4,
    bathrooms: 3,
    amenities: ['Garden', 'Tiles'],
  },
];

export default function ExploreScreen() {
  const [search, setSearch] = useState('');
  const [district, setDistrict] = useState<string | undefined>(undefined);

  const results = useMemo(() => {
    const term = search.trim().toLowerCase();
    return SAMPLE_LISTINGS.filter((listing) => {
      if (district && listing.district !== district) return false;
      if (!term) return true;
      return `${listing.title} ${listing.location}`.toLowerCase().includes(term);
    });
  }, [search, district]);

  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <View className="flex-1 gap-4 p-4">
        <Text className="text-2xl font-bold text-foreground">Explore</Text>

        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search by title, area or district"
          placeholderTextColor="#64748b"
          className="rounded-md border border-input bg-background px-3 py-2.5 text-sm text-foreground"
          returnKeyType="search"
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="flex-row gap-2"
        >
          <Button
            size="sm"
            variant={district === undefined ? 'default' : 'outline'}
            onPress={() => setDistrict(undefined)}
          >
            <Text
              className={district === undefined ? 'text-primary-foreground' : 'text-foreground'}
            >
              All districts
            </Text>
          </Button>
          {DISTRICT_NAMES.slice(0, 10).map((name) => (
            <Button
              key={name}
              size="sm"
              variant={district === name ? 'default' : 'outline'}
              onPress={() => setDistrict(name)}
            >
              <Text className={district === name ? 'text-primary-foreground' : 'text-foreground'}>
                {name}
              </Text>
            </Button>
          ))}
        </ScrollView>

        <MutedText className="text-sm">
          {results.length} {results.length === 1 ? 'property' : 'properties'}
        </MutedText>

        <ScrollView className="flex-1" contentContainerClassName="gap-4 pb-10">
          {results.map((listing) => (
            <PropertyCard key={listing.id} {...listing} />
          ))}
          {results.length === 0 ? (
            <Text className="py-8 text-center text-sm text-muted-foreground">
              No properties match those filters yet.
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
