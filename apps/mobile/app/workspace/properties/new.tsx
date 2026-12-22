import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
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
  NEGOTIABILITY_LABELS,
  NEGOTIABILITY_OPTIONS,
  PAYMENT_PERIODS,
  PROPERTY_TYPES,
  PROPERTY_TYPE_LABELS,
  TRANSACTION_TYPES,
  TRANSACTION_TYPE_LABELS,
} from '@webinfo-net/shared';
import { createPropertySchema } from '@webinfo-net/validation';
import { rolePermissions } from '@webinfo-net/business-logic';
import { AGENCY_ROLES, type AgencyRole } from '@webinfo-net/shared';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { colors } from '@/lib/colors';
import { convexMutation } from '@/lib/session';
import { getAgencyId, getWorkspace } from '@/lib/workspace';
import { useAsync } from '@/hooks/use-async';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { uploadPropertyPhoto } from '@/lib/property-photo-upload';

interface SelectedPhoto {
  uri: string;
  width: number;
  height: number;
}

/**
 * Publishing a listing.
 *
 * The form is checked by the same schema the website and the backend use, so
 * a listing accepted on the phone is accepted on the site — and one that is
 * refused says why, here as it does there.
 */
export default function NewListingScreen() {
  const router = useRouter();
  const workspace = useAsync(() => getWorkspace(), []);

  const [title, setTitle] = useState('');
  const [reference, setReference] = useState('');
  const [description, setDescription] = useState('');
  const [propertyType, setPropertyType] = useState('house');
  const [transactionType, setTransactionType] = useState('rent');
  const [price, setPrice] = useState('');
  const [rentAmount, setRentAmount] = useState('');
  const [viewingFee, setViewingFee] = useState('');
  const [currency, setCurrency] = useState('UGX');
  const [paymentPeriod, setPaymentPeriod] = useState('monthly');
  const [negotiability, setNegotiability] = useState('negotiable');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('1');
  const [sizeSqm, setSizeSqm] = useState('');
  const [plotSizeSqm, setPlotSizeSqm] = useState('');
  const [parkingSpaces, setParkingSpaces] = useState('0');
  const [furnishing, setFurnishing] = useState('unfurnished');
  const [district, setDistrict] = useState('Kampala');
  const [city, setCity] = useState('Kampala');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [availabilityStatus, setAvailabilityStatus] = useState('available-now');
  const [availableFrom, setAvailableFrom] = useState('');
  const [landlordName, setLandlordName] = useState('');
  const [landlordPhone, setLandlordPhone] = useState('');
  const [landlordEmail, setLandlordEmail] = useState('');
  const [amenities, setAmenities] = useState<string[]>([]);
  const [images, setImages] = useState<SelectedPhoto[]>([]);
  const [createdPropertyId, setCreatedPropertyId] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (workspace.loading) {
    return <LoadingState label="Checking your listing access…" />;
  }

  if (workspace.error || !workspace.data) {
    return (
      <ErrorState
        message={workspace.error ?? 'Your workspace could not be loaded.'}
        onRetry={workspace.reload}
      />
    );
  }

  const agencyRole = workspace.data.profile.agencyRole;
  const canCreateProperty =
    AGENCY_ROLES.includes(agencyRole as AgencyRole) &&
    rolePermissions(agencyRole as AgencyRole).includes('property:create');

  if (!canCreateProperty) {
    return (
      <Screen>
        <EmptyState
          title="Your role cannot post properties"
          description="Ask an agency administrator to update your role if you need to create listings."
          action={{ label: 'Go back', onPress: () => router.back() }}
        />
      </Screen>
    );
  }

  const pickImages = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      setError('The app needs permission to read your photographs before it can attach them.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.min(8, 20 - images.length),
    });

    if (picked.canceled) return;

    const selected = picked.assets.map((asset) => ({
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
    }));
    setImages((current) => {
      const additions = selected.filter((asset) => !current.some((item) => item.uri === asset.uri));
      return [...current, ...additions].slice(0, 20);
    });
    setError(null);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);

    let targetPropertyId = createdPropertyId;

    try {
      if (!targetPropertyId) {
        const candidate = {
          agencyId: 'pending',
          title,
          reference: reference.trim() || undefined,
          description,
          propertyType,
          transactionType,
          currency,
          negotiability,
          bedrooms: Number(bedrooms) || 0,
          bathrooms: Number(bathrooms) || 0,
          sizeSqm: sizeSqm.trim() ? Number(sizeSqm) : undefined,
          plotSizeSqm: plotSizeSqm.trim() ? Number(plotSizeSqm) : undefined,
          parkingSpaces: Number(parkingSpaces) || 0,
          furnishing,
          district,
          city: city.trim() || undefined,
          area: area.trim() || undefined,
          address: address.trim() || undefined,
          latitude: latitude.trim() ? Number(latitude) : undefined,
          longitude: longitude.trim() ? Number(longitude) : undefined,
          availabilityStatus,
          availableFrom:
            availabilityStatus === 'available-from' && availableFrom.trim()
              ? Date.parse(`${availableFrom.trim()}T00:00:00.000Z`)
              : undefined,
          landlord: landlordName.trim()
            ? {
                name: landlordName.trim(),
                phone: landlordPhone.trim(),
                email: landlordEmail.trim() || undefined,
              }
            : undefined,
          amenities,
          viewingFee: viewingFee.trim() ? Number(viewingFee) : undefined,
          // The selected files are local device paths. Register their real
          // Convex storage URLs only after the listing has been created.
          imageUrls: [],
          videoUrls: [],
          price:
            transactionType === 'rent' || transactionType === 'lease'
              ? undefined
              : price.trim()
                ? Number(price)
                : undefined,
          rentAmount:
            transactionType === 'rent' || transactionType === 'lease'
              ? rentAmount.trim()
                ? Number(rentAmount)
                : undefined
              : undefined,
          paymentPeriod:
            transactionType === 'rent' || transactionType === 'lease' ? paymentPeriod : undefined,
        };

        const agencyId = await getAgencyId();
        const parsed = createPropertySchema.safeParse({ ...candidate, agencyId });

        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? 'The listing could not be published.');
          return;
        }

        targetPropertyId = await convexMutation<string>('properties:createProperty', {
          agencyId,
          input: parsed.data,
        });
        setCreatedPropertyId(targetPropertyId);
      }

      const pendingPhotos = [...images];
      for (const [index, photo] of pendingPhotos.entries()) {
        setUploadStatus(`Compressing and uploading photo ${index + 1} of ${pendingPhotos.length}…`);
        await uploadPropertyPhoto(targetPropertyId, photo);
        setImages((current) => current.filter((item) => item.uri !== photo.uri));
      }

      router.replace(`/workspace/properties/${targetPropertyId}`);
    } catch (cause) {
      setError(
        targetPropertyId
          ? `The draft is saved. ${cause instanceof Error ? cause.message : 'A photo could not be uploaded.'} Choose Publish to retry the remaining photos.`
          : cause instanceof Error
            ? cause.message
            : 'The listing could not be published.',
      );
    } finally {
      setBusy(false);
      setUploadStatus(null);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
          <View className="gap-1 pb-1">
            <SectionTitle>New property listing</SectionTitle>
            <Caption>Complete the details customers need to assess the property.</Caption>
          </View>

          <Card>
            <CardContent className="gap-4">
              <SectionTitle>Property details</SectionTitle>
              <Input
                label="Listing title"
                value={title}
                onChangeText={setTitle}
                placeholder="Three-bedroom house for rent in Ntinda"
                returnKeyType="next"
              />
              <Input
                label="Agency reference"
                value={reference}
                onChangeText={setReference}
                placeholder="WIN-KLA-00421"
                hint="Leave blank to have a reference issued automatically."
                autoCapitalize="characters"
              />
              <Input
                label="Description"
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={5}
                style={{ minHeight: 132, paddingTop: 10, textAlignVertical: 'top' }}
                placeholder="Describe the property, its compound and the neighbourhood. At least 20 characters."
              />
              <ChoiceRow
                label="Property category"
                options={PROPERTY_TYPES.map((type) => ({
                  value: type,
                  label: PROPERTY_TYPE_LABELS[type],
                }))}
                value={propertyType}
                onChange={setPropertyType}
              />
              <ChoiceRow
                label="Transaction"
                options={TRANSACTION_TYPES.map((type) => ({
                  value: type,
                  label: TRANSACTION_TYPE_LABELS[type],
                }))}
                value={transactionType}
                onChange={setTransactionType}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-4">
              <SectionTitle>Price and terms</SectionTitle>
              {transactionType === 'rent' || transactionType === 'lease' ? (
                <Input
                  label="Rent amount"
                  value={rentAmount}
                  onChangeText={setRentAmount}
                  keyboardType="number-pad"
                  placeholder="1200000"
                />
              ) : (
                <Input
                  label="Sale price"
                  value={price}
                  onChangeText={setPrice}
                  keyboardType="number-pad"
                  placeholder="150000000"
                />
              )}
              <ChoiceRow
                label="Currency"
                options={CURRENCIES.map((value) => ({
                  value,
                  label: `${value} · ${CURRENCY_LABELS[value]}`,
                }))}
                value={currency}
                onChange={setCurrency}
              />
              {transactionType === 'rent' || transactionType === 'lease' ? (
                <ChoiceRow
                  label="Payment period"
                  options={PAYMENT_PERIODS.map((value) => ({
                    value,
                    label: value.replace('-', ' '),
                  }))}
                  value={paymentPeriod}
                  onChange={setPaymentPeriod}
                />
              ) : null}
              <Input
                label="Viewing fee (UGX)"
                value={viewingFee}
                onChangeText={setViewingFee}
                keyboardType="number-pad"
                placeholder="0 for a free viewing"
              />
              <ChoiceRow
                label="Negotiability"
                options={NEGOTIABILITY_OPTIONS.map((value) => ({
                  value,
                  label: NEGOTIABILITY_LABELS[value],
                }))}
                value={negotiability}
                onChange={setNegotiability}
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-4">
              <SectionTitle>Location</SectionTitle>
              <ChoiceRow
                label="District"
                options={DISTRICTS.map((value) => ({ value, label: value }))}
                value={district}
                onChange={setDistrict}
              />
              <Input
                label="City or town"
                value={city}
                onChangeText={setCity}
                placeholder="Kampala"
              />
              <Input
                label="Neighbourhood"
                value={area}
                onChangeText={setArea}
                placeholder="Ntinda"
              />
              <Input
                label="Street address"
                value={address}
                onChangeText={setAddress}
                placeholder="Plot 42, off Ntinda Road"
              />
              <View className="flex-row gap-3">
                <Input
                  className="flex-1"
                  label="GPS latitude"
                  value={latitude}
                  onChangeText={setLatitude}
                  keyboardType="decimal-pad"
                  placeholder="0.3476"
                />
                <Input
                  className="flex-1"
                  label="GPS longitude"
                  value={longitude}
                  onChangeText={setLongitude}
                  keyboardType="decimal-pad"
                  placeholder="32.6031"
                />
              </View>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-4">
              <SectionTitle>Size and condition</SectionTitle>
              <View className="flex-row gap-3">
                <Input
                  className="flex-1"
                  label="Bedrooms"
                  value={bedrooms}
                  onChangeText={setBedrooms}
                  keyboardType="number-pad"
                />
                <Input
                  className="flex-1"
                  label="Bathrooms"
                  value={bathrooms}
                  onChangeText={setBathrooms}
                  keyboardType="number-pad"
                />
              </View>
              <View className="flex-row gap-3">
                <Input
                  className="flex-1"
                  label="Parking spaces"
                  value={parkingSpaces}
                  onChangeText={setParkingSpaces}
                  keyboardType="number-pad"
                />
                <Input
                  className="flex-1"
                  label="Floor size (m²)"
                  value={sizeSqm}
                  onChangeText={setSizeSqm}
                  keyboardType="decimal-pad"
                  placeholder="180"
                />
              </View>
              <Input
                label="Plot size (m²)"
                value={plotSizeSqm}
                onChangeText={setPlotSizeSqm}
                keyboardType="decimal-pad"
                placeholder="Optional"
              />
              <ChoiceRow
                label="Furnishing"
                options={FURNISHING_LEVELS.map((value) => ({
                  value,
                  label: FURNISHING_LABELS[value],
                }))}
                value={furnishing}
                onChange={setFurnishing}
              />
              <ChoiceRow
                label="Availability"
                options={AVAILABILITY_STATUSES.map((value) => ({
                  value,
                  label: AVAILABILITY_LABELS[value],
                }))}
                value={availabilityStatus}
                onChange={setAvailabilityStatus}
              />
              {availabilityStatus === 'available-from' ? (
                <Input
                  label="Available from"
                  value={availableFrom}
                  onChangeText={setAvailableFrom}
                  placeholder="YYYY-MM-DD"
                  autoCapitalize="none"
                  hint="Enter the date as year-month-day, for example 2026-06-30."
                />
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Amenities</SectionTitle>
              <Caption>Select all amenities available at this property.</Caption>
              <View className="flex-row flex-wrap gap-2">
                {AMENITIES.map((amenity) => {
                  const selected = amenities.includes(amenity);

                  return (
                    <Pressable
                      key={amenity}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      onPress={() =>
                        setAmenities((current) =>
                          selected
                            ? current.filter((item) => item !== amenity)
                            : [...current, amenity],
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
                            ? 'text-xs font-medium text-primary-foreground'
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
            <CardContent className="gap-4">
              <SectionTitle>Landlord details</SectionTitle>
              <Caption>Leave this blank if your agency manages the property directly.</Caption>
              <Input label="Landlord name" value={landlordName} onChangeText={setLandlordName} />
              <Input
                label="Landlord phone"
                value={landlordPhone}
                onChangeText={setLandlordPhone}
                keyboardType="phone-pad"
                placeholder="0772 123 456"
              />
              <Input
                label="Landlord email"
                value={landlordEmail}
                onChangeText={setLandlordEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="gap-3">
              <SectionTitle>Property photographs</SectionTitle>
              <Caption>
                Photos are resized and location metadata is removed before upload. Add up to 20; the
                first photo is the cover image.
              </Caption>

              {images.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2 pr-4">
                    {images.map((photo, index) => (
                      <View key={photo.uri} className="relative">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={index === 0 ? 'Cover photo' : 'Set as cover photo'}
                          onPress={() => {
                            if (index === 0 || createdPropertyId) return;
                            setImages((current) => [
                              photo,
                              ...current.filter((item) => item.uri !== photo.uri),
                            ]);
                          }}
                        >
                          <OptimizedImage
                            source={photo.uri}
                            style={{ width: 112, height: 112, borderRadius: 12 }}
                            contentFit="cover"
                            privateMedia
                          />
                        </Pressable>
                        <View className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5">
                          <Text className="text-[9px] font-semibold text-white">
                            {index === 0 ? 'Cover' : createdPropertyId ? 'Queued' : 'Set cover'}
                          </Text>
                        </View>
                        {!busy ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Remove selected photograph"
                            onPress={() =>
                              setImages((current) =>
                                current.filter((item) => item.uri !== photo.uri),
                              )
                            }
                            className="absolute right-1 top-1 h-7 w-7 items-center justify-center rounded-full bg-black/70"
                          >
                            <Feather name="x" size={14} color="white" />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              ) : null}

              <Button variant="outline" onPress={pickImages} disabled={busy || images.length >= 20}>
                <Feather name="image" size={15} color={colors.foreground} />
                <Text className="font-medium text-foreground">
                  Choose photographs ({images.length}/20)
                </Text>
              </Button>
            </CardContent>
          </Card>

          <Caption>Your listing is saved as a draft for agency review.</Caption>

          {uploadStatus ? <Caption>{uploadStatus}</Caption> : null}
          {error ? <Caption className="text-destructive">{error}</Caption> : null}

          <Button onPress={submit} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
              {busy
                ? uploadStatus
                  ? 'Uploading photos…'
                  : 'Saving draft…'
                : 'Create listing draft'}
            </Text>
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

/**
 * A row of choices, one of which is picked.
 */
function ChoiceRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View className="gap-2">
      <Caption className="font-medium text-foreground">{label}</Caption>
      <View className="flex-row flex-wrap gap-2">
        {options.map((option) => {
          const picked = option.value === value;

          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: picked }}
              onPress={() => onChange(option.value)}
              className={
                picked
                  ? 'rounded-full bg-primary px-3 py-1.5'
                  : 'rounded-full border border-input bg-background px-3 py-1.5'
              }
            >
              <Text
                className={
                  picked
                    ? 'text-xs font-medium text-primary-foreground'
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
