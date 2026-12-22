import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import {
  AMENITIES,
  AMENITY_LABELS,
  AVAILABILITY_LABELS,
  AVAILABILITY_STATUSES,
  CURRENCIES,
  CURRENCY_LABELS,
  DISTRICTS,
  FURNISHING_LABELS,
  FURNISHING_LEVELS,
  MAX_IMAGES_PER_PROPERTY,
  MAX_VIDEOS_PER_PROPERTY,
  NEGOTIABILITY_LABELS,
  NEGOTIABILITY_OPTIONS,
  PAYMENT_PERIODS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
} from '@webinfo-net/shared';
import type { ListingDetail } from '@webinfo-net/shared/catalogue';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { useAsync } from '@/hooks/use-async';
import { getListing } from '@/lib/catalogue';
import { convexMutation } from '@/lib/session';
import { uploadPropertyPhoto, uploadPropertyVideo } from '@/lib/property-photo-upload';

interface ListingDraft {
  title: string;
  description: string;
  propertyType: string;
  price: string;
  rentAmount: string;
  viewingFee: string;
  currency: string;
  paymentPeriod: string;
  negotiability: string;
  bedrooms: string;
  bathrooms: string;
  sizeSqm: string;
  plotSizeSqm: string;
  parkingSpaces: string;
  furnishing: string;
  district: string;
  city: string;
  area: string;
  address: string;
  latitude: string;
  longitude: string;
  availabilityStatus: string;
  availableFrom: string;
  amenities: string[];
  landlordName: string;
  landlordPhone: string;
  landlordEmail: string;
}

function fromListing(property: ListingDetail): ListingDraft {
  return {
    title: property.title,
    description: property.description,
    propertyType: property.propertyType,
    price: property.price ? String(property.price) : '',
    rentAmount: property.rentAmount ? String(property.rentAmount) : '',
    viewingFee: property.viewingFee ? String(property.viewingFee) : '',
    currency: property.currency,
    paymentPeriod: property.paymentPeriod ?? 'monthly',
    negotiability: property.negotiability,
    bedrooms: String(property.bedrooms),
    bathrooms: String(property.bathrooms),
    sizeSqm: property.sizeSqm ? String(property.sizeSqm) : '',
    plotSizeSqm: property.plotSizeSqm ? String(property.plotSizeSqm) : '',
    parkingSpaces: String(property.parkingSpaces),
    furnishing: property.furnishing,
    district: property.district,
    city: property.city ?? '',
    area: property.area ?? '',
    address: property.address ?? '',
    latitude: property.latitude ? String(property.latitude) : '',
    longitude: property.longitude ? String(property.longitude) : '',
    availabilityStatus: property.availabilityStatus,
    availableFrom: property.availableFrom
      ? new Date(property.availableFrom).toISOString().slice(0, 10)
      : '',
    amenities: [...property.amenities],
    landlordName: property.landlord?.name ?? '',
    landlordPhone: property.landlord?.phone ?? '',
    landlordEmail: property.landlord?.email ?? '',
  };
}

/** Edit the listing details from a phone while preserving its existing media. */
export default function EditWorkspacePropertyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const property = useAsync(() => getListing(String(id ?? '')), [id]);
  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [mediaMessage, setMediaMessage] = useState<string | null>(null);

  useEffect(() => {
    if (property.data) setDraft(fromListing(property.data));
  }, [property.data]);

  const set = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  const save = async () => {
    if (!property.data || !draft) return;
    if (!draft.title.trim() || !draft.description.trim()) {
      setMessage('Add a title and description before saving.');
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const input: Record<string, unknown> = {
        title: draft.title.trim(),
        description: draft.description.trim(),
        propertyType: draft.propertyType,
        transactionType: property.data.transactionType,
        currency: draft.currency,
        negotiability: draft.negotiability,
        bedrooms: Number(draft.bedrooms) || 0,
        bathrooms: Number(draft.bathrooms) || 0,
        parkingSpaces: Number(draft.parkingSpaces) || 0,
        furnishing: draft.furnishing,
        district: draft.district,
        availabilityStatus: draft.availabilityStatus,
        amenities: draft.amenities,
        imageUrls: property.data.imageUrls,
        videoUrls: property.data.videoUrls,
        ...(draft.city.trim() ? { city: draft.city.trim() } : {}),
        ...(draft.area.trim() ? { area: draft.area.trim() } : {}),
        ...(draft.address.trim() ? { address: draft.address.trim() } : {}),
        ...(draft.latitude.trim() ? { latitude: Number(draft.latitude) } : {}),
        ...(draft.longitude.trim() ? { longitude: Number(draft.longitude) } : {}),
        ...(draft.sizeSqm.trim() ? { sizeSqm: Number(draft.sizeSqm) } : {}),
        ...(draft.plotSizeSqm.trim() ? { plotSizeSqm: Number(draft.plotSizeSqm) } : {}),
        ...(draft.viewingFee.trim() ? { viewingFee: Number(draft.viewingFee) } : {}),
        ...(draft.availableFrom.trim()
          ? { availableFrom: new Date(draft.availableFrom).getTime() }
          : {}),
        ...(property.data.reference ? { reference: property.data.reference } : {}),
        ...(draft.landlordName.trim()
          ? {
              landlord: {
                name: draft.landlordName.trim(),
                phone: draft.landlordPhone.trim(),
                ...(draft.landlordEmail.trim() ? { email: draft.landlordEmail.trim() } : {}),
              },
            }
          : {}),
      };
      if (property.data.transactionType === 'rent' || property.data.transactionType === 'lease') {
        input.rentAmount = Number(draft.rentAmount) || 0;
        input.paymentPeriod = draft.paymentPeriod;
      } else {
        input.price = Number(draft.price) || 0;
      }
      await convexMutation('properties:updateProperty', { propertyId: property.data.id, input });
      setMessage('Listing details saved.');
      property.reload();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'The listing could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const addMedia = async (kind: 'image' | 'video') => {
    const currentCount =
      kind === 'image' ? property.data!.imageUrls.length : property.data!.videoUrls.length;
    const limit = kind === 'image' ? MAX_IMAGES_PER_PROPERTY : MAX_VIDEOS_PER_PROPERTY;
    const remaining = limit - currentCount;
    if (remaining <= 0) {
      setMediaMessage(
        `This listing already has the maximum of ${limit} ${kind === 'image' ? 'photos' : 'video tours'}.`,
      );
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setMediaMessage('Allow photo library access to attach media to this listing.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: kind === 'image' ? ['images'] : ['videos'],
      allowsMultipleSelection: true,
      selectionLimit: Math.min(remaining, kind === 'image' ? 8 : 5),
      videoMaxDuration: 120,
    });
    if (picked.canceled || !picked.assets.length) return;

    setBusy(true);
    setMediaMessage(kind === 'image' ? 'Uploading photographs…' : 'Uploading video tours…');
    let uploaded = 0;
    try {
      for (const asset of picked.assets) {
        if (kind === 'image') {
          await uploadPropertyPhoto(property.data!.id, asset);
        } else {
          await uploadPropertyVideo(property.data!.id, {
            uri: asset.uri,
            mimeType: asset.mimeType,
            fileSize: asset.fileSize,
            fileName: asset.fileName ?? undefined,
          });
        }
        uploaded += 1;
      }
      setMediaMessage(
        `${uploaded} ${kind === 'image' ? 'photo' : 'video tour'}${uploaded === 1 ? '' : 's'} attached.`,
      );
      property.reload();
    } catch (cause) {
      setMediaMessage(cause instanceof Error ? cause.message : 'The media could not be attached.');
    } finally {
      setBusy(false);
    }
  };

  if (property.loading)
    return (
      <Screen>
        <LoadingState label="Loading listing details…" />
      </Screen>
    );
  if (property.error || !property.data || !draft)
    return (
      <Screen>
        <ErrorState
          message={property.error ?? 'This listing could not be loaded.'}
          onRetry={property.reload}
        />
      </Screen>
    );

  const isRental =
    property.data.transactionType === 'rent' || property.data.transactionType === 'lease';

  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-4 p-4 pb-10"
        >
          <View className="gap-1">
            <Text className="font-display text-[27px] font-extrabold tracking-tight text-foreground">
              Edit listing
            </Text>
            <Caption>
              {property.data.title} · {PROPERTY_TYPE_LABELS[property.data.propertyType]}
            </Caption>
          </View>
          {message ? (
            <Card className="border-primary/20 bg-accent">
              <CardContent>
                <Caption>{message}</Caption>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Listing details</SectionTitle>
              <Input
                label="Title"
                value={draft.title}
                onChangeText={(value) => set('title', value)}
              />
              <Input
                label="Description"
                value={draft.description}
                onChangeText={(value) => set('description', value)}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
              />
              <ChoiceRow
                label="Property type"
                options={PROPERTY_TYPES.map((value) => ({
                  value,
                  label: PROPERTY_TYPE_LABELS[value],
                }))}
                value={draft.propertyType}
                onChange={(value) => set('propertyType', value)}
              />
              <ChoiceRow
                label="Currency"
                options={CURRENCIES.map((value) => ({ value, label: CURRENCY_LABELS[value] }))}
                value={draft.currency}
                onChange={(value) => set('currency', value)}
              />
              <ChoiceRow
                label="Negotiability"
                options={NEGOTIABILITY_OPTIONS.map((value) => ({
                  value,
                  label: NEGOTIABILITY_LABELS[value],
                }))}
                value={draft.negotiability}
                onChange={(value) => set('negotiability', value)}
              />
              {isRental ? (
                <>
                  <Input
                    label="Rent amount"
                    value={draft.rentAmount}
                    onChangeText={(value) => set('rentAmount', value)}
                    keyboardType="numeric"
                  />
                  <ChoiceRow
                    label="Payment period"
                    options={PAYMENT_PERIODS.map((value) => ({
                      value,
                      label: value.replace('-', ' '),
                    }))}
                    value={draft.paymentPeriod}
                    onChange={(value) => set('paymentPeriod', value)}
                  />
                </>
              ) : (
                <Input
                  label="Sale price"
                  value={draft.price}
                  onChangeText={(value) => set('price', value)}
                  keyboardType="numeric"
                />
              )}
              <Input
                label="Viewing fee (UGX)"
                value={draft.viewingFee}
                onChangeText={(value) => set('viewingFee', value)}
                keyboardType="numeric"
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Location</SectionTitle>
              <ChoiceRow
                label="District"
                options={DISTRICTS.map((value) => ({ value, label: value }))}
                value={draft.district}
                onChange={(value) => set('district', value)}
              />
              <Input
                label="City or town"
                value={draft.city}
                onChangeText={(value) => set('city', value)}
              />
              <Input
                label="Neighbourhood"
                value={draft.area}
                onChangeText={(value) => set('area', value)}
              />
              <Input
                label="Street address"
                value={draft.address}
                onChangeText={(value) => set('address', value)}
              />
              <View className="flex-row gap-2">
                <Input
                  className="flex-1"
                  label="GPS latitude"
                  value={draft.latitude}
                  onChangeText={(value) => set('latitude', value)}
                  keyboardType="decimal-pad"
                />
                <Input
                  className="flex-1"
                  label="GPS longitude"
                  value={draft.longitude}
                  onChangeText={(value) => set('longitude', value)}
                  keyboardType="decimal-pad"
                />
              </View>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Property features</SectionTitle>
              <View className="flex-row gap-2">
                <Input
                  className="flex-1"
                  label="Bedrooms"
                  value={draft.bedrooms}
                  onChangeText={(value) => set('bedrooms', value)}
                  keyboardType="numeric"
                />
                <Input
                  className="flex-1"
                  label="Bathrooms"
                  value={draft.bathrooms}
                  onChangeText={(value) => set('bathrooms', value)}
                  keyboardType="numeric"
                />
              </View>
              <View className="flex-row gap-2">
                <Input
                  className="flex-1"
                  label="Floor area (m²)"
                  value={draft.sizeSqm}
                  onChangeText={(value) => set('sizeSqm', value)}
                  keyboardType="decimal-pad"
                />
                <Input
                  className="flex-1"
                  label="Plot area (m²)"
                  value={draft.plotSizeSqm}
                  onChangeText={(value) => set('plotSizeSqm', value)}
                  keyboardType="decimal-pad"
                />
              </View>
              <Input
                label="Parking spaces"
                value={draft.parkingSpaces}
                onChangeText={(value) => set('parkingSpaces', value)}
                keyboardType="numeric"
              />
              <ChoiceRow
                label="Furnishing"
                options={FURNISHING_LEVELS.map((value) => ({
                  value,
                  label: FURNISHING_LABELS[value],
                }))}
                value={draft.furnishing}
                onChange={(value) => set('furnishing', value)}
              />
              <ChoiceRow
                label="Availability"
                options={AVAILABILITY_STATUSES.map((value) => ({
                  value,
                  label: AVAILABILITY_LABELS[value],
                }))}
                value={draft.availabilityStatus}
                onChange={(value) => set('availabilityStatus', value)}
              />
              {draft.availabilityStatus === 'available-from' ? (
                <Input
                  label="Available from (YYYY-MM-DD)"
                  value={draft.availableFrom}
                  onChangeText={(value) => set('availableFrom', value)}
                  autoCapitalize="none"
                />
              ) : null}
              <View className="flex-row flex-wrap gap-2">
                {AMENITIES.map((amenity) => {
                  const selected = draft.amenities.includes(amenity);
                  return (
                    <Pressable
                      key={amenity}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      onPress={() =>
                        set(
                          'amenities',
                          selected
                            ? draft.amenities.filter((value) => value !== amenity)
                            : [...draft.amenities, amenity],
                        )
                      }
                      className={
                        selected
                          ? 'rounded-full bg-primary px-3 py-2'
                          : 'rounded-full border border-input bg-background px-3 py-2'
                      }
                    >
                      <Text
                        className={
                          selected
                            ? 'text-xs font-semibold text-primary-foreground'
                            : 'text-xs font-medium text-foreground'
                        }
                      >
                        {AMENITY_LABELS[amenity]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Landlord details</SectionTitle>
              <Input
                label="Landlord name"
                value={draft.landlordName}
                onChangeText={(value) => set('landlordName', value)}
              />
              <Input
                label="Landlord phone"
                value={draft.landlordPhone}
                onChangeText={(value) => set('landlordPhone', value)}
                keyboardType="phone-pad"
              />
              <Input
                label="Landlord email"
                value={draft.landlordEmail}
                onChangeText={(value) => set('landlordEmail', value)}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Photos and video tours</SectionTitle>
              <Caption>
                {property.data.imageUrls.length} photos · {property.data.videoUrls.length} video
                tours attached
              </Caption>
              {mediaMessage ? <Caption>{mediaMessage}</Caption> : null}
              <Button variant="outline" disabled={busy} onPress={() => void addMedia('image')}>
                <Text className="font-medium text-foreground">Add photographs</Text>
              </Button>
              <Button variant="outline" disabled={busy} onPress={() => void addMedia('video')}>
                <Text className="font-medium text-foreground">Add a video tour</Text>
              </Button>
            </CardContent>
          </Card>
          <Caption>Existing media stays attached while listing details are saved.</Caption>
          <Button onPress={() => void save()} disabled={busy}>
            <Text className="font-semibold text-primary-foreground">
              {busy ? 'Saving…' : 'Save listing changes'}
            </Text>
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

function ChoiceRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View className="gap-2">
      <Caption className="font-medium text-foreground">{label}</Caption>
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              className={
                selected
                  ? 'rounded-full bg-primary px-3 py-2'
                  : 'rounded-full border border-input bg-background px-3 py-2'
              }
            >
              <Text
                className={
                  selected
                    ? 'text-xs font-semibold text-primary-foreground'
                    : 'text-xs font-medium text-foreground'
                }
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
