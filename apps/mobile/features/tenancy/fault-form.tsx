import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Pressable, ScrollView, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { colors } from '@/lib/colors';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { uploadMaintenancePhoto } from '@/lib/maintenance-photo-upload';
import type { MaintenanceCategory, MobileLease } from '@/lib/tenancy';

/**
 * The form a tenant uses to report a fault.
 *
 * It is a sheet rather than a page, because a fault is reported from the
 * tenancy screen — the tenant is already there, looking at the house.
 */
export function FaultForm({
  lease,
  onDismiss,
  onReport,
}: {
  lease: MobileLease;
  onDismiss: () => void;
  onReport: (input: {
    title: string;
    description: string;
    category: MaintenanceCategory;
    priority: 'low' | 'medium' | 'high' | 'urgent';
    photoUrls: string[];
  }) => Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<MaintenanceCategory>('plumbing');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [photos, setPhotos] = useState<
    Array<{ asset: ImagePicker.ImagePickerAsset; uploadedUrl?: string }>
  >([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(0);

  const pickPhotos = async () => {
    const remaining = 5 - photos.length;
    if (remaining <= 0) {
      setError('You can attach up to five photographs.');
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      setError('The app needs permission to read your photographs before it can attach them.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 1,
    });

    if (picked.canceled) return;

    setPhotos((current) => [
      ...current,
      ...picked.assets.slice(0, remaining).map((asset) => ({ asset })),
    ]);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);

    try {
      const photoUrls: string[] = [];
      for (const [index, photo] of photos.entries()) {
        let url = photo.uploadedUrl;
        if (!url) {
          if (!lease.propertyId || !lease.tenantId) {
            throw new Error('Your tenancy could not be confirmed. Refresh the page and try again.');
          }
          setUploadingPhoto(index + 1);
          url = await uploadMaintenancePhoto(lease.propertyId, lease.tenantId, photo.asset);
          setPhotos((current) =>
            current.map((item, itemIndex) =>
              itemIndex === index ? { ...item, uploadedUrl: url } : item,
            ),
          );
        }
        photoUrls.push(url);
      }
      setUploadingPhoto(0);
      await onReport({
        title,
        description,
        category,
        priority,
        photoUrls,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The fault could not be reported.');
      setUploadingPhoto(0);
      setBusy(false);
    }
  };

  return (
    <ScrollView className="max-h-[85%] bg-background" contentContainerClassName="gap-4 p-4">
      <View className="flex-row items-center justify-between">
        <SectionTitle>Report a fault</SectionTitle>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onDismiss}>
          <Feather name="x" size={20} color={colors.mutedForeground} />
        </Pressable>
      </View>

      <Caption>
        {lease.propertyTitle ?? 'Your home'}
        {lease.propertyAddress ? ` · ${lease.propertyAddress}` : ''}
      </Caption>

      <Input
        label="What is wrong?"
        value={title}
        onChangeText={setTitle}
        placeholder="The kitchen tap is leaking"
      />

      <ChoiceRow
        label="The kind of fault"
        value={category}
        onChange={(value) => setCategory(value as MaintenanceCategory)}
        options={[
          { value: 'plumbing', label: 'Plumbing' },
          { value: 'electrical', label: 'Electrical' },
          { value: 'appliance', label: 'Appliance' },
          { value: 'structural', label: 'Structural' },
          { value: 'pest-control', label: 'Pests' },
          { value: 'other', label: 'Something else' },
        ]}
      />

      <ChoiceRow
        label="How urgent is it?"
        value={priority}
        onChange={(value) => setPriority(value as 'low' | 'medium' | 'high' | 'urgent')}
        options={[
          { value: 'low', label: 'Not urgent' },
          { value: 'medium', label: 'Soon' },
          { value: 'high', label: 'Urgent' },
          { value: 'urgent', label: 'Very urgent' },
        ]}
      />

      <Input
        label="Tell us more"
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={4}
        style={{ height: 100, paddingTop: 10 }}
        placeholder="Where is it, and what have you already tried?"
      />

      <Card>
        <CardContent className="gap-2">
          <Text className="text-sm font-semibold text-foreground">Photographs</Text>
          <Caption>
            A photograph tells the agency what it is looking at, and it usually saves a visit.
          </Caption>

          {photos.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2 pr-4">
                {photos.map(({ asset }) => (
                  <OptimizedImage
                    key={asset.assetId ?? asset.uri}
                    source={{ uri: asset.uri }}
                    style={{ width: 88, height: 88 }}
                    contentFit="cover"
                    privateMedia
                  />
                ))}
              </View>
            </ScrollView>
          ) : null}

          <Button variant="outline" onPress={pickPhotos}>
            <Feather name="image" size={15} color={colors.foreground} />
            <Text className="font-medium text-foreground">Attach photographs</Text>
          </Button>
        </CardContent>
      </Card>

      {error ? <Caption className="text-destructive">{error}</Caption> : null}

      <View className="flex-row gap-3">
        <Button variant="outline" className="flex-1" onPress={onDismiss}>
          <Caption className="font-medium text-foreground">Cancel</Caption>
        </Button>
        {photos.length ? (
          <Caption>
            {photos.length} of 5 photos attached. Uploaded only when you send the report.
          </Caption>
        ) : null}
        <Button className="flex-1" onPress={submit} disabled={busy || !title || !description}>
          <Text className="font-medium text-primary-foreground">
            {busy
              ? uploadingPhoto
                ? `Uploading photo ${uploadingPhoto}…`
                : 'Sending…'
              : 'Send the report'}
          </Text>
        </Button>
      </View>
    </ScrollView>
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
