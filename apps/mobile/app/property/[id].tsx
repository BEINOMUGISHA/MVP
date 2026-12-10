import { useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AMENITY_LABELS } from '@webinfo-net/shared';

import { ListingRail, ListingSectionHeader } from '@/components/listing/listing-list';
import { AnimatedHeart } from '@/components/motion';
import { PropertyGallery } from '@/components/property/property-gallery';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import {
  getListing,
  getSavedListings,
  getSimilarListings,
  recordPropertyView,
  toggleSavedListing,
} from '@/lib/catalogue';
import { colors } from '@/lib/colors';
import {
  formatCurrency,
  listingFacts,
  listingLocation,
  listingPrice,
  listingSize,
  propertyTypeName,
} from '@/lib/format';
import { useSession } from '@/providers/session-provider';

/**
 * A listing, on its own screen.
 *
 * The details are the website's details: the same photographs, the same
 * facts, the same description, the same agent and agency, and the same
 * "you might also like" rail underneath.
 */
export default function PropertyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { signedIn } = useSession();

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Whether the listing is saved.
  //
  // The server's answer is the truth until the visitor changes it, so the
  // button shows what the server said and what the last tap said, in that
  // order. Holding it in one value rather than copying it from one place to
  // another keeps the two from drifting apart.
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);

  const detail = useAsync(async () => {
    const listing = await getListing(String(id));

    if (!listing) return null;

    await recordPropertyView(listing.id).catch(() => undefined);

    const similar = await getSimilarListings(listing.slug, 6).catch(() => []);

    // Whether the listing is already saved is only known to a signed-in
    // visitor, so their saved list is read to find out. Anybody else is
    // left at not-saved, which is the truth on an empty account.
    const alreadySaved = signedIn
      ? await getSavedListings()
          .then((items) => items.some((item) => item.property.id === listing.id))
          .catch(() => false)
      : false;

    return { listing, similar, alreadySaved };
  }, [id, signedIn]);

  const saved = savedOverride ?? detail.data?.alreadySaved ?? false;

  if (detail.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the listing…" />
      </Screen>
    );
  }

  if (detail.error) {
    return (
      <Screen>
        <ErrorState message={detail.error} onRetry={detail.reload} />
      </Screen>
    );
  }

  if (!detail.data) {
    return (
      <Screen>
        <EmptyState
          title="That listing is no longer available"
          description="It may have been rented, sold or withdrawn by the agency."
          action={{ label: 'Browse the listings', onPress: () => router.replace('/listings') }}
        />
      </Screen>
    );
  }

  const { listing, similar } = detail.data;

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-5 p-4 pb-10">
        <PropertyGallery urls={listing.imageUrls} title={listing.title} />

        <View className="gap-2">
          <View className="flex-row flex-wrap items-center gap-2">
            <Badge tone="brand">{propertyTypeName(listing.propertyType)}</Badge>
            {listing.isVerified ? <Badge tone="success">Verified</Badge> : null}
            {listing.isFeatured ? <Badge tone="warning">Featured</Badge> : null}
          </View>

          <Text className="text-2xl font-bold text-foreground">{listing.title}</Text>
          <Text className="text-sm text-muted-foreground">{listingLocation(listing)}</Text>
          <Text className="text-xl font-bold text-primary">{listingPrice(listing)}</Text>

          {listingFacts(listing) ? (
            <Text className="text-sm text-muted-foreground">{listingFacts(listing)}</Text>
          ) : null}
        </View>

        <View className="flex-row gap-3">
          <Button
            className="flex-1"
            disabled={saving}
            onPress={async () => {
              // Saving belongs to an account, so a visitor who is not signed
              // in is told what is needed rather than left with a button that
              // quietly does nothing.
              if (!signedIn) {
                setNotice(
                  'Sign in to save properties you like. Your saved list is there on every device you sign in on.',
                );
                return;
              }

              setSaving(true);
              setNotice(null);

              try {
                const result = await toggleSavedListing(listing.id);

                setSavedOverride(result.isFavorite);
              } catch (error) {
                setNotice(
                  error instanceof Error
                    ? error.message
                    : 'The listing could not be saved. Please try again.',
                );
              } finally {
                setSaving(false);
              }
            }}
          >
            <AnimatedHeart favourite={saved} size={15} color="#ffffff" favouriteColor="#ffffff" />
            <Text className="font-medium text-primary-foreground">
              {saved ? 'Saved' : saving ? 'Saving...' : 'Save'}
            </Text>
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            onPress={() => {
              const address = listing.address ?? listingLocation(listing);

              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
              ).catch(() => undefined);
            }}
          >
            <Feather name="map-pin" size={15} color={colors.foreground} />
            <Text className="font-medium text-foreground">Map</Text>
          </Button>
        </View>

        {notice ? (
          <View className="gap-3 rounded-lg border border-border bg-muted p-4">
            <Text className="text-sm text-muted-foreground">{notice}</Text>
            {!signedIn ? (
              <Link href="/sign-in" asChild>
                <Button size="sm" variant="outline" className="self-start">
                  <Text className="font-medium text-foreground">Sign in</Text>
                </Button>
              </Link>
            ) : null}
          </View>
        ) : null}

        <Card>
          <CardContent className="gap-1">
            <SectionTitle>The details</SectionTitle>
            <CardRow>
              <Caption>Bedrooms</Caption>
              <Text className="text-sm text-foreground">{listing.bedrooms}</Text>
            </CardRow>
            <CardRow>
              <Caption>Bathrooms</Caption>
              <Text className="text-sm text-foreground">{listing.bathrooms}</Text>
            </CardRow>
            {listingSize(listing) ? (
              <CardRow>
                <Caption>Size</Caption>
                <Text className="text-sm text-foreground">{listingSize(listing)}</Text>
              </CardRow>
            ) : null}
            <CardRow>
              <Caption>Parking spaces</Caption>
              <Text className="text-sm text-foreground">{listing.parkingSpaces}</Text>
            </CardRow>
            <CardRow>
              <Caption>Furnishing</Caption>
              <Text className="text-sm text-foreground">{listing.furnishing}</Text>
            </CardRow>
            <CardRow>
              <Caption>Availability</Caption>
              <Text className="text-sm text-foreground">{listing.availabilityStatus}</Text>
            </CardRow>
            <CardRow>
              <Caption>Price</Caption>
              <Text className="text-sm text-foreground">{formatCurrency(listing.price)}</Text>
            </CardRow>
          </CardContent>
        </Card>

        {listing.description ? (
          <View className="gap-2">
            <SectionTitle>About this property</SectionTitle>
            <Text className="text-sm leading-5 text-muted-foreground">{listing.description}</Text>
          </View>
        ) : null}

        {listing.amenities.length > 0 ? (
          <View className="gap-2">
            <SectionTitle>What it offers</SectionTitle>
            <View className="flex-row flex-wrap gap-2">
              {listing.amenities.map((amenity) => (
                <View key={amenity} className="rounded-full border border-border px-3 py-1">
                  <Text className="text-xs text-foreground">
                    {AMENITY_LABELS[amenity] ?? amenity}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {listing.agent ? (
          <Card>
            <CardContent className="gap-2">
              <SectionTitle>{listing.agent.name}</SectionTitle>
              <Caption>
                {listing.agent.title ?? 'Agent'} · {listing.agent.agencyName}
              </Caption>
              {listing.agent.phone ? (
                <Button
                  variant="outline"
                  onPress={() => {
                    Linking.openURL(`tel:${listing.agent?.phone}`).catch(() => undefined);
                  }}
                >
                  <Feather name="phone" size={15} color={colors.foreground} />
                  <Text className="font-medium text-foreground">Call {listing.agent.name}</Text>
                </Button>
              ) : null}
              <Pressable onPress={() => router.push(`/agent/${listing.agent?.id}`)}>
                <Caption className="text-primary">See the agent&apos;s profile</Caption>
              </Pressable>
            </CardContent>
          </Card>
        ) : null}

        {listing.agency ? (
          <Card>
            <CardContent className="gap-1">
              <SectionTitle>{listing.agency.name}</SectionTitle>
              <Caption>
                {listing.agency.district} · {listing.agency.listingCount} listings
              </Caption>
              <Pressable onPress={() => router.push(`/agency/${listing.agency?.slug}`)}>
                <Caption className="text-primary">See the agency</Caption>
              </Pressable>
            </CardContent>
          </Card>
        ) : null}

        <Button
          onPress={() =>
            router.push(`/viewings/book?propertyId=${listing.id}&slug=${listing.slug}`)
          }
        >
          <Feather name="calendar" size={15} color="#ffffff" />
          <Text className="font-medium text-primary-foreground">
            {listing.viewingFee && listing.viewingFee > 0
              ? `Book a viewing · ${formatCurrency(listing.viewingFee)}`
              : 'Book a viewing'}
          </Text>
        </Button>

        {listing.viewingFee && listing.viewingFee > 0 ? (
          <Caption className="text-center">
            The viewing fee is the agency&apos;s own arrangement fee, shown before you commit. No
            account needed.
          </Caption>
        ) : null}

        {similar.length > 0 ? (
          <View className="gap-3">
            <ListingSectionHeader title="You might also like" />
            <ListingRail listings={similar} />
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
