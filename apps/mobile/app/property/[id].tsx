import { useLocalSearchParams, useRouter } from 'expo-router';
import { Alert, Linking, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AMENITY_LABELS } from '@webinfo-net/shared';

import { ListingRail, ListingSectionHeader } from '@/components/listing/listing-list';
import { PropertyGallery } from '@/components/property/property-gallery';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { convexMutation } from '@/lib/session';
import {
  getListing,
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

  const detail = useAsync(async () => {
    const listing = await getListing(String(id));

    if (!listing) return null;

    await recordPropertyView(listing.id).catch(() => undefined);

    const similar = await getSimilarListings(listing.slug, 6).catch(() => []);

    return { listing, similar };
  }, [id]);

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
            onPress={async () => {
              await toggleSavedListing(listing.id).catch(() => undefined);
              detail.reload();
            }}
          >
            <Feather name="heart" size={15} color="#ffffff" />
            <Text className="font-medium text-primary-foreground">Save</Text>
          </Button>
          <Button
            variant="outline"
            className="flex-1"
            onPress={async () => {
              const shareText = `${listing.title} in ${listingLocation(listing)} — View photos free on WEB INFO-NET`;
              const shareUrl = `https://webinfo-net.ug/listings/${listing.slug ?? listing.id}`;
              try {
                await Share.share({
                  title: listing.title,
                  message: `${shareText}\n${shareUrl}`,
                  url: shareUrl,
                });
              } catch {
                if (Platform.OS === 'web') {
                  Linking.openURL(
                    `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`,
                  ).catch(() => undefined);
                }
              }
            }}
          >
            <Feather name="share-2" size={15} color={colors.foreground} />
            <Text className="font-medium text-foreground">Share</Text>
          </Button>
        </View>

        <Card>
          <CardContent className="gap-3">
            <SectionTitle>Trust this listing</SectionTitle>
            <Caption>Report a concern or review it after a completed viewing.</Caption>
            <View className="flex-row gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onPress={() => {
                  Alert.prompt(
                    'Report listing',
                    'Describe the concern in at least 10 characters.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Submit',
                        onPress: (description) => {
                          if (!description || description.trim().length < 10) {
                            Alert.alert('Description required', 'Please describe the concern.');
                            return;
                          }
                          void convexMutation('trust:submitListingReport', {
                            propertyId: listing.id,
                            category: 'other',
                            description: description.trim(),
                          })
                            .then(() =>
                              Alert.alert('Report sent', 'The report is awaiting review.'),
                            )
                            .catch((error) =>
                              Alert.alert(
                                'Report not sent',
                                error instanceof Error ? error.message : 'Please try again.',
                              ),
                            );
                        },
                      },
                    ],
                    'plain-text',
                  );
                }}
              >
                <Text className="font-medium text-foreground">Report</Text>
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onPress={() => {
                  Alert.alert(
                    'Leave a viewing review',
                    'Choose a rating.',
                    [1, 2, 3, 4, 5].map((rating) => ({
                      text: `${rating} star${rating === 1 ? '' : 's'}`,
                      onPress: () => {
                        void convexMutation('trust:submitPropertyReview', {
                          propertyId: listing.id,
                          rating,
                        })
                          .then(() =>
                            Alert.alert(
                              'Review submitted',
                              'Your review is waiting for moderation.',
                            ),
                          )
                          .catch((error) =>
                            Alert.alert(
                              'Review not submitted',
                              error instanceof Error ? error.message : 'Please try again.',
                            ),
                          );
                      },
                    })),
                  );
                }}
              >
                <Text className="font-medium text-foreground">Review</Text>
              </Button>
            </View>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="gap-1.5">
            <SectionTitle>Location</SectionTitle>
            <Text className="text-sm font-medium text-foreground">
              {listing.address ?? `${listingLocation(listing)} (approximate area)`}
            </Text>
            {listing.address &&
            listing.latitude !== undefined &&
            listing.longitude !== undefined ? (
              <Button
                variant="outline"
                className="mt-2"
                onPress={() => {
                  Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${listing.latitude},${listing.longitude}`,
                  ).catch(() => undefined);
                }}
              >
                <Feather name="map-pin" size={15} color={colors.foreground} />
                <Text className="font-medium text-foreground">Open in Google Maps</Text>
              </Button>
            ) : (
              <Caption>
                Exact street address and Google Maps directions unlock once your physical viewing
                fee is paid.
              </Caption>
            )}
          </CardContent>
        </Card>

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
