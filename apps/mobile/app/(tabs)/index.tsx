import { Link } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PropertyCard } from '@/components/property/property-card';
import { Button } from '@/components/ui/button';
import { Text as MutedText } from '@/components/ui/text';

const SAMPLE_LISTINGS = [
  {
    id: 'sample-1',
    title: '3 Bedroom House for Rent',
    location: 'Ntinda, Kampala',
    price: 'UGX 1,200,000/month',
    propertyType: 'House',
    bedrooms: 3,
    bathrooms: 2,
    amenities: ['Fenced compound', 'Borehole'],
  },
  {
    id: 'sample-2',
    title: '2 Bedroom Apartment',
    location: 'Kololo, Kampala',
    price: 'UGX 900,000/month',
    propertyType: 'Apartment',
    bedrooms: 2,
    bathrooms: 2,
    amenities: ['Parking', 'Elevator'],
  },
];

export default function HomeScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-6 p-4 pb-10">
        <View className="gap-1">
          <Text className="text-2xl font-bold text-foreground">WEB INFO-NET</Text>
          <MutedText className="text-sm">Property agency and management, across Uganda.</MutedText>
        </View>

        <View className="flex-row gap-3">
          <Link href="/explore" asChild>
            <Button className="flex-1">
              <Text className="font-medium text-primary-foreground">Browse</Text>
            </Button>
          </Link>
          <Button variant="outline" className="flex-1">
            <Text className="font-medium text-foreground">List property</Text>
          </Button>
        </View>

        <View className="gap-3">
          <Text className="text-lg font-semibold text-foreground">Latest listings</Text>
          {SAMPLE_LISTINGS.map((listing) => (
            <Link key={listing.id} href={`/property/${listing.id}`} asChild>
              <PropertyCard {...listing} />
            </Link>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
