import { useState } from 'react';
import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  TextInput,
  View,
} from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { AMENITY_LABELS, formatRelativeTime, VIEWING_FEE_UGX } from '@webinfo-net/shared';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
import { convexMutation } from '@/lib/session';
import {
  getListing,
  getListingFreshness,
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
  const { id, slug } = useLocalSearchParams<{ id?: string; slug?: string }>();
  const listingIdentifier = String(id ?? slug ?? '');
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { signedIn } = useSession();

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportDescription, setReportDescription] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Whether the listing is saved.
  //
  // The server's answer is the truth until the visitor changes it, so the
  // button shows what the server said and what the last tap said, in that
  // order. Holding it in one value rather than copying it from one place to
  // another keeps the two from drifting apart.
  const [savedOverride, setSavedOverride] = useState<boolean | null>(null);

  const detail = useAsync(async () => {
    const listing = await getListing(listingIdentifier);

    if (!listing) return null;

    await recordPropertyView(listing.id).catch(() => undefined);

    const [similar, freshness] = await Promise.all([
      getSimilarListings(listing.slug, 6).catch(() => []),
      getListingFreshness(listing.id).catch(() => null),
    ]);

    // Whether the listing is already saved is only known to a signed-in
    // visitor, so their saved list is read to find out. Anybody else is
    // left at not-saved, which is the truth on an empty account.
    const alreadySaved = signedIn
      ? await getSavedListings()
          .then((items) => items.some((item) => item.property.id === listing.id))
          .catch(() => false)
      : false;

    return { listing, similar, alreadySaved, freshness };
  }, [listingIdentifier, signedIn]);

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

  const { listing, similar, freshness } = detail.data;

  async function submitListingReport() {
    const description = reportDescription.trim();
    if (description.length < 10) {
      Alert.alert('Description required', 'Please describe the concern in at least 10 characters.');
      return;
    }

    setSubmittingReport(true);
    try {
      await convexMutation('trust:submitListingReport', {
        propertyId: listing.id,
        category: 'other',
        description,
      });
      setReportOpen(false);
      setReportDescription('');
      Alert.alert('Report sent', 'The report is awaiting review.');
    } catch (error) {
      Alert.alert('Report not sent', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSubmittingReport(false);
    }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: listing.title }} />
      <ScrollView className="flex-1" contentContainerClassName="gap-5 p-4 pb-28">
        <PropertyGallery
          urls={listing.imageUrls}
          thumbnailUrls={listing.imageThumbnailUrls}
          title={listing.title}
          privateMedia={listing.status !== 'published' || listing.isArchived}
        />

        <View className="gap-2">
          <View className="flex-row flex-wrap items-center gap-2">
            <Badge tone="brand">{propertyTypeName(listing.propertyType)}</Badge>
            {listing.isVerified ? <Badge tone="success">Verified</Badge> : null}
            {listing.isFeatured ? <Badge tone="warning">Featured</Badge> : null}
          </View>

          <Text className="font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
            {listing.title}
          </Text>
          <Text className="text-sm text-muted-foreground">{listingLocation(listing)}</Text>
          <Text className="text-xl font-bold text-primary">{listingPrice(listing)}</Text>

          {listingFacts(listing) ? (
            <Text className="text-sm text-muted-foreground">{listingFacts(listing)}</Text>
          ) : null}
        </View>

        <Card>
          <CardContent className="gap-2">
            <SectionTitle>Trust and availability</SectionTitle>
            <CardRow>
              <Caption>Property evidence</Caption>
              <Text className="text-sm font-medium text-foreground">
                {listing.isVerified ? 'Evidence reviewed' : 'Checks not complete'}
              </Text>
            </CardRow>
            <CardRow>
              <Caption>Agency identity</Caption>
              <Text className="text-sm font-medium text-foreground">
                {listing.agency?.isVerified ? 'Agency verified' : 'Not verified'}
              </Text>
            </CardRow>
            <CardRow>
              <Caption>Availability</Caption>
              <Text className="text-sm font-medium text-foreground">
                {freshness?.fresh
                  ? freshness.confirmedAt
                    ? `Confirmed ${formatRelativeTime(freshness.confirmedAt)}`
                    : 'Recently confirmed'
                  : freshness
                    ? 'Confirmation due'
                    : 'No recent confirmation recorded'}
              </Text>
            </CardRow>
          </CardContent>
        </Card>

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
            onPress={async () => {
              const shareText = `${listing.title} in ${listingLocation(listing)} — View photos free on WEB INFO-NET`;
              const appUrl = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://webinfo-net.com').replace(
                /\/$/,
                '',
              );
              const shareUrl = `${appUrl}/listings/${listing.slug ?? listing.id}`;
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
          <CardContent className="gap-3">
            <SectionTitle>Trust this listing</SectionTitle>
            <Caption>Report a concern or review it after a completed viewing.</Caption>
            <View className="flex-row gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onPress={() => {
                  setReportDescription('');
                  setReportOpen(true);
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
              <Text className="text-sm text-foreground">{listingPrice(listing)}</Text>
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
              <Pressable onPress={() => router.push(`/agents/${listing.agent?.id}`)}>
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
              <Pressable onPress={() => router.push(`/agencies/${listing.agency?.slug}`)}>
                <Caption className="text-primary">See the agency</Caption>
              </Pressable>
            </CardContent>
          </Card>
        ) : null}

        {similar.length > 0 ? (
          <View className="gap-3">
            <ListingSectionHeader title="You might also like" />
            <ListingRail listings={similar} />
          </View>
        ) : null}
      </ScrollView>
      <View
        style={{ paddingBottom: Math.max(insets.bottom, 12) }}
        className="border-t border-border bg-background px-4 pt-3"
      >
        <Button
          onPress={() => router.push(`/listings/${listing.slug}/book`)}
        >
          <Feather name="calendar" size={15} color="#ffffff" />
          <Text className="font-medium text-primary-foreground">
            {`Book a viewing · ${formatCurrency(VIEWING_FEE_UGX)}`}
          </Text>
        </Button>
      </View>
      <Modal
        animationType="fade"
        transparent
        visible={reportOpen}
        onRequestClose={() => setReportOpen(false)}
      >
        <View className="flex-1 justify-center bg-black/50 p-5">
          <View className="gap-4 rounded-2xl border border-border bg-card p-5">
            <View className="gap-1">
              <SectionTitle>Report this listing</SectionTitle>
              <Caption>Describe the concern in at least 10 characters.</Caption>
            </View>
            <TextInput
              accessibilityLabel="Describe the concern"
              className="min-h-28 rounded-xl border border-border bg-background p-3 text-sm text-foreground"
              multiline
              textAlignVertical="top"
              value={reportDescription}
              onChangeText={setReportDescription}
              placeholder="What should our team review?"
              placeholderTextColor={colors.mutedForeground}
              maxLength={1000}
            />
            <View className="flex-row gap-3">
              <Button
                variant="outline"
                className="flex-1"
                disabled={submittingReport}
                onPress={() => setReportOpen(false)}
              >
                <Text className="font-medium text-foreground">Cancel</Text>
              </Button>
              <Button
                className="flex-1"
                disabled={submittingReport || reportDescription.trim().length < 10}
                onPress={() => void submitListingReport()}
              >
                <Text className="font-medium text-primary-foreground">
                  {submittingReport ? 'Sending…' : 'Submit report'}
                </Text>
              </Button>
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
}
