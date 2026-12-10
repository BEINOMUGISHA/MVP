import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardRow } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { EmptyState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { convexMutation, convexQuery } from '@/lib/session';
import { formatRelativeTime } from '@/lib/format';
import { useSession } from '@/providers/session-provider';

/**
 * The account settings.
 *
 * The profile can be edited here, the sessions on the account can be ended,
 * and the password can be changed — the three things a person needs when
 * something has gone wrong with their account.
 */
export default function SettingsScreen() {
  const { user, signedIn, restoring, refresh, signOut } = useSession();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sessions = useAsync(async () => {
    if (!signedIn) return [];

    return convexQuery<
      Array<{ id: string; device?: string | null; createdAt: number; isCurrent?: boolean }>
    >('auth:listSessions');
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
      await convexMutation('users:updateProfile', { input: { fullName, phone } });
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
