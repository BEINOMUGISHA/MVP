import { useLocalSearchParams, useRouter } from 'expo-router';
import { Link } from 'expo-router';
import { Linking, ScrollView, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import type { PropertyType, TransactionType } from '@webinfo-net/shared';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { useAsync } from '@/hooks/use-async';
import { colors } from '@/lib/colors';
import { formatCurrency } from '@/lib/format';
import { convexQuery } from '@/lib/session';
import { setListingStatus } from '@/lib/workspace';
import {
  useWorkspaceAction,
  WorkspaceActionNotice,
} from '@/features/workspace/use-workspace-action';

/**
 * One of the agency's listings, with the controls to act on it.
 *
 * A draft can be published from here, and a live listing can be taken off
 * the market — the two things an agent does most often with their own
 * listings.
 */
export default function WorkspacePropertyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const action = useWorkspaceAction();

  const property = useAsync(
    () =>
      convexQuery<{
        _id: string;
        title: string;
        slug?: string;
        status: string;
        propertyType: PropertyType;
        transactionType: TransactionType;
        price?: number;
        rentAmount?: number;
        currency?: string;
        district?: string;
        area?: string;
        bedrooms: number;
        bathrooms: number;
        description?: string;
        viewCount?: number;
        enquiryCount?: number;
        createdAt: number;
      }>('properties:getProperty', { propertyId: String(id) }),
    [id],
  );

  if (property.loading) {
    return (
      <Screen>
        <LoadingState label="Loading the listing…" />
      </Screen>
    );
  }

  if (property.error || !property.data) {
    return (
      <Screen>
        <ErrorState
          message={property.error ?? 'The listing could not be loaded.'}
          onRetry={property.reload}
        />
      </Screen>
    );
  }

  const listing = property.data;

  const act = async (status: string) => {
    const saved = await action.run(
      status,
      () => setListingStatus(listing._id, status),
      status === 'published' ? 'Listing published.' : 'Listing taken off the market.',
      'Could not update this listing. Try again.',
    );
    if (saved) property.reload();
  };

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <View className="gap-2">
          <View className="flex-row items-center gap-2">
            <Text className="flex-1 font-display text-[30px] leading-9 font-extrabold tracking-tight text-foreground">
              {listing.title}
            </Text>
            <Badge tone={listing.status === 'published' ? 'success' : 'neutral'}>
              {listing.status}
            </Badge>
          </View>
          <Caption>
            {listing.area ?? listing.district ?? 'Kampala'} ·{' '}
            {formatCurrency(listing.rentAmount ?? listing.price ?? 0)}
          </Caption>
        </View>

        <Link
          href={{ pathname: '/workspace/properties/[id]/edit', params: { id: listing._id } }}
          asChild
        >
          <Button variant="outline">
            <Text className="font-medium text-foreground">Edit listing details</Text>
          </Button>
        </Link>

        <Card>
          <CardContent className="gap-1">
            <SectionTitle>The listing</SectionTitle>
            <CardRow>
              <Caption>Bedrooms</Caption>
              <Text className="text-sm text-foreground">{listing.bedrooms}</Text>
            </CardRow>
            <CardRow>
              <Caption>Bathrooms</Caption>
              <Text className="text-sm text-foreground">{listing.bathrooms}</Text>
            </CardRow>
            <CardRow>
              <Caption>Views</Caption>
              <Text className="text-sm text-foreground">{listing.viewCount ?? 0}</Text>
            </CardRow>
            <CardRow>
              <Caption>Enquiries</Caption>
              <Text className="text-sm text-foreground">{listing.enquiryCount ?? 0}</Text>
            </CardRow>
          </CardContent>
        </Card>

        {listing.description ? (
          <View className="gap-1">
            <SectionTitle>Description</SectionTitle>
            <Text className="text-sm text-muted-foreground">{listing.description}</Text>
          </View>
        ) : null}

        <WorkspaceActionNotice error={action.error} success={action.success} />

        {listing.status !== 'published' ? (
          <Button onPress={() => act('published')} disabled={action.pendingKey !== null}>
            <Text className="font-medium text-primary-foreground">
              {action.pendingKey ? 'Saving…' : 'Publish this listing'}
            </Text>
          </Button>
        ) : (
          <>
            <Button
              onPress={() => {
                if (listing.slug) router.push(`/listings/${listing.slug}`);
              }}
            >
              <Text className="font-medium text-primary-foreground">See it on the public site</Text>
            </Button>
            <Button
              variant="outline"
              onPress={() => {
                Linking.openURL(`https://wa.me/?text=${encodeURIComponent(listing.title)}`).catch(
                  () => undefined,
                );
              }}
            >
              <Feather name="share" size={15} color={colors.foreground} />
              <Text className="font-medium text-foreground">Share it</Text>
            </Button>
            <Button
              variant="outline"
              onPress={() => act('archived')}
              disabled={action.pendingKey !== null}
            >
              <Text className="font-medium text-foreground">
                {action.pendingKey ? 'Saving…' : 'Take it off the market'}
              </Text>
            </Button>
          </>
        )}

        {listing.status === 'archived' ? (
          <EmptyState
            title="This listing is withdrawn"
            description="It is not on the public site. Publish it again to put it back."
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}
