import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import {
  DISTRICTS,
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
  const [description, setDescription] = useState('');
  const [propertyType, setPropertyType] = useState('house');
  const [transactionType, setTransactionType] = useState<'sale' | 'rent'>('rent');
  const [price, setPrice] = useState('');
  const [rentAmount, setRentAmount] = useState('');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('1');
  const [district, setDistrict] = useState('Kampala');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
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
      description,
      propertyType,
      transactionType,
      currency: 'UGX',
      negotiability: 'negotiable',
      bedrooms: Number(bedrooms) || 0,
      bathrooms: Number(bathrooms) || 0,
      parkingSpaces: 0,
      furnishing: 'unfurnished',
      district,
      city: 'Kampala',
      area: area || undefined,
      address: address || undefined,
      availabilityStatus: 'available-now',
      amenities: [],
      // The selected files are local device paths. Register their real Convex
      // storage URLs only after the listing has been created.
      imageUrls: [],
      videoUrls: [],
      price: transactionType === 'sale' ? Number(price) : undefined,
      rentAmount: transactionType === 'rent' ? Number(rentAmount) : undefined,
      paymentPeriod: transactionType === 'rent' ? ('monthly' as const) : undefined,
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
          <SectionTitle>Publish a listing</SectionTitle>

          <Input
            label="Title"
            value={title}
            onChangeText={setTitle}
            placeholder="Three-bedroom house for rent in Ntinda"
          />

          <Input
            label="Description"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={5}
            style={{ height: 120, paddingTop: 10 }}
            placeholder="What is the property like? At least twenty characters."
          />

          <ChoiceRow
            label="Property type"
            options={PROPERTY_TYPES.map((type) => ({
              value: type,
              label: PROPERTY_TYPE_LABELS[type],
            }))}
            value={propertyType}
            onChange={setPropertyType}
          />

          <ChoiceRow
            label="Buy or rent"
            options={TRANSACTION_TYPES.map((type) => ({
              value: type,
              label: TRANSACTION_TYPE_LABELS[type],
            }))}
            value={transactionType}
            onChange={(value) => setTransactionType(value as 'sale' | 'rent')}
          />

          {transactionType === 'sale' ? (
            <Input
              label="Price (UGX)"
              value={price}
              onChangeText={setPrice}
              keyboardType="number-pad"
              placeholder="150000000"
            />
          ) : (
            <Input
              label="Monthly rent (UGX)"
              value={rentAmount}
              onChangeText={setRentAmount}
              keyboardType="number-pad"
              placeholder="1200000"
            />
          )}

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

          <ChoiceRow
            label="District"
            options={DISTRICTS.map((value) => ({ value, label: value }))}
            value={district}
            onChange={setDistrict}
          />

          <Input label="Area" value={area} onChangeText={setArea} placeholder="Ntinda" />

          <Input
            label="Address"
            value={address}
            onChangeText={setAddress}
            placeholder="Crown Towers, Kintu Road"
          />

          <Card>
            <CardContent className="gap-2">
              <SectionTitle>Photographs</SectionTitle>
              <Caption>
                Photos are resized and stripped of location metadata before upload. Up to 20 can be
                attached; the first is the cover.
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
                            style={{ width: 96, height: 96, borderRadius: 12 }}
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
                            onPress={() => setImages((current) => current.filter((item) => item.uri !== photo.uri))}
                            className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-black/70"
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
                <Text className="font-medium text-foreground">Choose photographs ({images.length}/20)</Text>
              </Button>
            </CardContent>
          </Card>

          {uploadStatus ? <Caption>{uploadStatus}</Caption> : null}
          {error ? <Caption className="text-destructive">{error}</Caption> : null}

          <Button onPress={submit} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
            {busy ? (uploadStatus ? 'Uploading photos…' : 'Saving draft…') : 'Publish the listing'}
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
