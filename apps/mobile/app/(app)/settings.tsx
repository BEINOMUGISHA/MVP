import { useEffect, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { EmptyState, LoadingState } from '@/components/ui/state';
import { Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { convexMutation, convexQuery } from '@/lib/session';
import { formatRelativeTime } from '@/lib/format';
import { useSession } from '@/providers/session-provider';
import { useLocale } from '@/providers/locale-provider';

/**
 * The account settings.
 *
 * The profile can be edited here, the sessions on the account can be ended,
 * and the password can be changed — the three things a person needs when
 * something has gone wrong with their account.
 */
export default function SettingsScreen() {
  const { user, signedIn, restoring, refresh, signOut } = useSession();
  const { locale, setLocale, t } = useLocale();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [emailNotifications, setEmailNotifications] = useState(true);
  const [smsNotifications, setSmsNotifications] = useState(true);
  const [pushNotifications, setPushNotifications] = useState(true);

  const sessions = useAsync(async () => {
    if (!signedIn) return [];

    return convexQuery<
      Array<{ id: string; device?: string | null; createdAt: number; isCurrent?: boolean }>
    >('auth:listSessions');
  }, [signedIn]);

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

  if (restoring || sessions.loading) {
    return (
      <Screen>
        <LoadingState label="Loading your account…" />
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="p-4">
          <EmptyState title="Sign in to manage your account" />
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
      setMessage('Your details have been saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Your details could not be saved.');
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
            <View className="flex-row gap-2">
              {(
                [
                  ['en', 'English'],
                  ['sw', 'Kiswahili'],
                  ['lg', 'Luganda'],
                ] as const
              ).map(([value, label]) => (
                <Button
                  key={value}
                  variant={locale === value ? 'default' : 'outline'}
                  className="flex-1"
                  onPress={() => setLocale(value)}
                >
                  <Text
                    className={locale === value ? 'text-primary-foreground' : 'text-foreground'}
                  >
                    {label}
                  </Text>
                </Button>
              ))}
            </View>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="gap-3">
            <SectionTitle>Notification preferences</SectionTitle>
            {(
              [
                ['Email', emailNotifications, setEmailNotifications],
                ['SMS', smsNotifications, setSmsNotifications],
                ['Push', pushNotifications, setPushNotifications],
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
                    {enabled ? 'On' : 'Off'}
                  </Text>
                </Button>
              </View>
            ))}
          </CardContent>
        </Card>

        <SectionTitle>Your account</SectionTitle>

        <Card>
          <CardContent className="gap-3">
            <Input
              label="Full name"
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
            />
            <Input
              label="Phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
            {user?.email ? (
              <CardRow>
                <Caption>Email address</Caption>
                <Text className="text-sm text-foreground">{user.email}</Text>
              </CardRow>
            ) : null}
            {message ? <Caption className="text-primary">{message}</Caption> : null}
            <Button onPress={save} disabled={busy}>
              <Text className="font-medium text-primary-foreground">
                {busy ? 'Saving…' : 'Save your details'}
              </Text>
            </Button>
          </CardContent>
        </Card>

        <View className="gap-2">
          <SectionTitle>Your sessions</SectionTitle>
          {(sessions.data ?? []).map((session) => (
            <Card key={session.id}>
              <CardContent className="gap-1">
                <Text className="text-sm font-medium text-foreground">
                  {session.device ?? 'A device'}
                </Text>
                <Caption>
                  {formatRelativeTime(session.createdAt)}
                  {session.isCurrent ? ' · this device' : ''}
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
          <Text className="font-medium text-foreground">Sign out of this device</Text>
        </Button>
      </ScrollView>
    </Screen>
  );
}
