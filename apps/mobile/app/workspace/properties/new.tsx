import { useState } from 'react';
import { Image } from 'expo-image';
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
  const [viewingFee, setViewingFee] = useState('');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('1');
  const [district, setDistrict] = useState('Kampala');
  const [area, setArea] = useState('');
  const [address, setAddress] = useState('');
  const [images, setImages] = useState<string[]>([]);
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
      selectionLimit: 8,
      quality: 0.8,
    });

    if (picked.canceled) return;

    setImages((current) => [...current, ...picked.assets.map((asset) => asset.uri)]);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);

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
      imageUrls: images,
      videoUrls: [],
      price: transactionType === 'sale' ? Number(price) : undefined,
      rentAmount: transactionType === 'rent' ? Number(rentAmount) : undefined,
      viewingFee: viewingFee ? Number(viewingFee) : undefined,
      paymentPeriod: transactionType === 'rent' ? ('monthly' as const) : undefined,
    };

    const agencyId = await getAgencyId();

    const parsed = createPropertySchema.safeParse({ ...candidate, agencyId });

    if (!parsed.success) {
      setBusy(false);
      setError(parsed.error.issues[0]?.message ?? 'The listing could not be published.');
      return;
    }

    try {
      const propertyId = await convexMutation<string>('properties:createProperty', {
        agencyId,
        input: parsed.data,
      });

      router.replace(`/workspace/properties/${propertyId}`);
    } catch (cause) {
      setBusy(false);
      setError(cause instanceof Error ? cause.message : 'The listing could not be published.');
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

          <Input
            label="Viewing fee (UGX)"
            hint="Leave empty for a free viewing."
            value={viewingFee}
            onChangeText={setViewingFee}
            keyboardType="number-pad"
            placeholder="30000"
          />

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
                A listing with photographs is taken far more seriously than one without. Up to eight
                can be attached here.
              </Caption>

              {images.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-2 pr-4">
                    {images.map((uri) => (
                      <Image
                        key={uri}
                        source={{ uri }}
                        style={{ width: 96, height: 96 }}
                        contentFit="cover"
                      />
                    ))}
                  </View>
                </ScrollView>
              ) : null}

              <Button variant="outline" onPress={pickImages}>
                <Feather name="image" size={15} color={colors.foreground} />
                <Text className="font-medium text-foreground">Choose photographs</Text>
              </Button>
            </CardContent>
          </Card>

          {error ? <Caption className="text-destructive">{error}</Caption> : null}

          <Button onPress={submit} disabled={busy}>
            <Text className="font-medium text-primary-foreground">
              {busy ? 'Publishing…' : 'Publish the listing'}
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
