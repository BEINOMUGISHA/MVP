import { useEffect, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as ImagePicker from 'expo-image-picker';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { convexMutation, convexQuery } from '@/lib/session';
import { formatRelativeTime } from '@/lib/format';
import { useSession } from '@/providers/session-provider';
import { useLocale } from '@/providers/locale-provider';
import { READY_APP_LOCALES } from '@webinfo-net/shared';
import type { AppLocale } from '@webinfo-net/shared';
import { profileEmojiFor } from '@webinfo-net/shared';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { useImagePreferences } from '@/providers/image-preferences-provider';
import { prepareAvatar } from '@/lib/image-processing';

/**
 * The account settings.
 *
 * The profile can be edited here, the sessions on the account can be ended,
 * and the password can be changed — the three things a person needs when
 * something has gone wrong with their account.
 */
export default function SettingsScreen() {
  const { user, signedIn, restoring, refresh, signOut } = useSession();
  const { dataSaver, setDataSaver } = useImagePreferences();
  const { locale, setLocale, t } = useLocale();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [emailNotificationsOverride, setEmailNotificationsOverride] = useState<boolean | null>(
    null,
  );
  const [smsNotificationsOverride, setSmsNotificationsOverride] = useState<boolean | null>(null);
  const [pushNotificationsOverride, setPushNotificationsOverride] = useState<boolean | null>(null);

  const sessions = useAsync(async () => {
    if (!signedIn) return [];

    return convexQuery<
      Array<{ id: string; device?: string | null; createdAt: number; isCurrent?: boolean }>
    >('auth:listSessions');
  }, [signedIn]);

  const preferences = useAsync(async () => {
    if (!signedIn) return null;

    const result = await convexQuery<{
      profile: {
        emailNotifications?: boolean;
        smsNotifications?: boolean;
        pushNotifications?: boolean;
      } | null;
    }>('users:me');

    return result.profile;
  }, [signedIn]);

  const emailNotifications =
    emailNotificationsOverride ?? preferences.data?.emailNotifications ?? true;
  const smsNotifications = smsNotificationsOverride ?? preferences.data?.smsNotifications ?? true;
  const pushNotifications =
    pushNotificationsOverride ?? preferences.data?.pushNotifications ?? true;

  const changePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setMessage('Allow photo access to choose a profile picture.');
      return;
    }

    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 1,
    });
    if (picked.canceled || !picked.assets[0]) return;

    setPhotoBusy(true);
    setMessage(null);
    try {
      const asset = picked.assets[0];
      const selectedType = asset.mimeType ?? 'image/jpeg';
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(selectedType)) {
        throw new Error('Choose a JPEG, PNG or WebP photo.');
      }
      setMessage('Preparing your photo…');
      const prepared = await prepareAvatar(asset);
      const contentType = 'image/webp';
      const file = prepared.image;
      setMessage('Uploading your photo…');
      const { uploadUrl } = await convexMutation<{ uploadUrl: string }>(
        'users:createAvatarUploadUrl',
        { contentType, sizeBytes: file.size },
      );
      const uploaded = await fetch(uploadUrl, {
        method: 'POST',
        headers: { 'Content-Type': contentType },
        body: file,
      });
      const result = (await uploaded.json()) as { storageId?: string };
      if (!uploaded.ok || !result.storageId) throw new Error('The photo could not be uploaded.');
      await convexMutation('users:setAvatar', { storageId: result.storageId });
      await refresh();
      setMessage('Profile photo updated.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your photo could not be updated.');
    } finally {
      setPhotoBusy(false);
    }
  };

  const removePhoto = async () => {
    setPhotoBusy(true);
    setMessage(null);
    try {
      await convexMutation('users:setAvatar', { storageId: null });
      await refresh();
      setMessage('Using your emoji portrait.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your photo could not be removed.');
    } finally {
      setPhotoBusy(false);
    }
  };

  useEffect(() => {
    if (!signedIn) return;

    void (async () => {
      try {
        const permission = await Notifications.requestPermissionsAsync();
        if (!permission.granted) return;
        const push = await Notifications.getExpoPushTokenAsync();
        await convexMutation('users:registerPushToken', {
          pushToken: push.data,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
        });
      } catch {
        // Expo Go and development simulators may not provide a push destination.
      }
    })();
  }, [signedIn]);

  if (restoring || sessions.loading || preferences.loading) {
    return (
      <Screen>
        <LoadingState label={t('loadingAccount')} />
      </Screen>
    );
  }

  if (preferences.error) {
    return (
      <Screen>
        <ErrorState message={preferences.error} onRetry={preferences.reload} />
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="p-4">
          <EmptyState title={t('signInToManageAccount')} />
        </ScrollView>
      </Screen>
    );
  }

  const save = async () => {
    setBusy(true);
    setMessage(null);

    try {
      await convexMutation('users:updateProfile', {
        input: {
          fullName,
          phone,
          emailNotifications,
          smsNotifications,
          pushNotifications,
        },
      });
      await refresh();
      preferences.reload();
      setMessage(t('detailsSaved'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : t('detailsCouldNotBeSaved'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <Card>
          <CardContent className="gap-3">
            <SectionTitle>{t('language')}</SectionTitle>
            <View className="flex-row flex-wrap gap-2">
              {READY_APP_LOCALES.map(({ id, label }) => (
                <Button
                  key={id}
                  variant={locale === id ? 'default' : 'outline'}
                  className="min-w-32"
                  onPress={() => setLocale(id as AppLocale)}
                >
                  <Text className={locale === id ? 'text-primary-foreground' : 'text-foreground'}>
                  {label}
                  </Text>
                </Button>
              ))}
            </View>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="gap-3">
            <SectionTitle>{t('notificationPreferences')}</SectionTitle>
            {(
              [
                [t('email'), emailNotifications, setEmailNotificationsOverride],
                [t('sms'), smsNotifications, setSmsNotificationsOverride],
                [t('push'), pushNotifications, setPushNotificationsOverride],
              ] as const
            ).map(([label, enabled, setEnabled]) => (
              <View key={label} className="flex-row items-center justify-between">
                <Text className="text-sm font-medium text-foreground">{label}</Text>
                <Button
                  variant={enabled ? 'default' : 'outline'}
                  size="sm"
                  onPress={() => setEnabled(!enabled)}
                >
                  <Text className={enabled ? 'text-primary-foreground' : 'text-foreground'}>
                    {enabled ? t('on') : t('off')}
                  </Text>
                </Button>
              </View>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex-row items-center gap-3">
            <View className="flex-1 gap-1">
              <SectionTitle>Save mobile data</SectionTitle>
              <Caption>Use smaller property photos and skip automatic gallery prefetching.</Caption>
            </View>
            <Button
              variant={dataSaver ? 'default' : 'outline'}
              accessibilityLabel={`Data saving ${dataSaver ? 'on' : 'off'}`}
              onPress={() => setDataSaver(!dataSaver)}
            >
              <Text className={dataSaver ? 'text-primary-foreground' : 'text-foreground'}>
                {dataSaver ? 'On' : 'Off'}
              </Text>
            </Button>
          </CardContent>
        </Card>

        <SectionTitle>{t('yourAccount')}</SectionTitle>

        <Card>
          <CardContent className="gap-3">
            <SectionTitle>Profile picture</SectionTitle>
            <View className="flex-row items-center gap-3">
              {user?.avatarUrl ? (
                <OptimizedImage
                  source={{ uri: user.avatarUrl }}
                  contentFit="cover"
                  className="size-16 rounded-full"
                  privateMedia
                />
              ) : (
                <View className="size-16 items-center justify-center rounded-full bg-emerald-50">
                  <Text className="text-3xl">{profileEmojiFor(user?.fullName ?? '')}</Text>
                </View>
              )}
              <Caption>Your emoji portrait is used until you add a photo.</Caption>
            </View>
            <Button variant="outline" disabled={photoBusy} onPress={() => void changePhoto()}>
              <Text className="font-medium text-foreground">
                {photoBusy
                  ? 'Updating photo…'
                  : user?.avatarUrl
                    ? 'Change photo'
                    : 'Add your photo'}
              </Text>
            </Button>
            {user?.avatarUrl ? (
              <Button variant="outline" disabled={photoBusy} onPress={() => void removePhoto()}>
                <Text className="font-medium text-foreground">Remove photo</Text>
              </Button>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="gap-3">
            <Input
              label={t('fullName')}
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />
            <Input
              label={t('phoneNumber')}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
            {user?.email ? (
              <CardRow>
                <Caption>{t('emailAddress')}</Caption>
                <Text className="text-sm text-foreground">{user.email}</Text>
              </CardRow>
            ) : null}
            {message ? <Caption className="text-primary">{message}</Caption> : null}
            <Button onPress={save} disabled={busy}>
              <Text className="font-medium text-primary-foreground">
                {busy ? t('saving') : t('saveDetails')}
              </Text>
            </Button>
          </CardContent>
        </Card>

        <View className="gap-2">
          <SectionTitle>{t('sessions')}</SectionTitle>
          {(sessions.data ?? []).map((session) => (
            <Card key={session.id}>
              <CardContent className="gap-1">
                <Text className="text-sm font-medium text-foreground">
                  {session.device ?? t('aDevice')}
                </Text>
                <Caption>
                  {formatRelativeTime(session.createdAt)}
                  {session.isCurrent ? ` · ${t('thisDevice')}` : ''}
                </Caption>
              </CardContent>
            </Card>
          ))}
        </View>

        <Button
          variant="outline"
          onPress={async () => {
            await signOut();
          }}
        >
          <Text className="font-medium text-foreground">{t('signOutThisDevice')}</Text>
        </Button>
      </ScrollView>
    </Screen>
  );
}
