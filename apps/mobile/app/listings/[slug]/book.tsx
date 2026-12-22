import { Redirect, useLocalSearchParams } from 'expo-router';

/** Preserve canonical web booking links while using the native booking flow. */
export default function ListingBookingScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();

  return <Redirect href={{ pathname: '/viewings/book', params: { propertyId: slug } }} />;
}
