import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { Text, Caption, SectionTitle } from '@/components/ui/text';
import { useAsync } from '@/hooks/use-async';
import { getMyNotifications, getMyInquiries } from '@/lib/catalogue';
import { formatRelativeTime } from '@/lib/format';
import { useSession } from '@/providers/session-provider';

/**
 * The notification centre.
 *
 * The notifications are grouped by kind, and the tabs are the kinds that are
 * actually there — a person with three reminders and no maintenance should
 * not have to press through empty tabs to find them.
 */
export default function NotificationsScreen() {
  const { signedIn, restoring } = useSession();
  const [tab, setTab] = useState<string>('all');

  const notifications = useAsync(async () => {
    if (!signedIn) return [];

    return getMyNotifications();
  }, [signedIn]);

  const inquiries = useAsync(async () => {
    if (!signedIn) return [];

    return getMyInquiries();
  }, [signedIn]);

  const kinds = useMemo(() => {
    const found = new Set((notifications.data ?? []).map((item) => item.kind ?? 'other'));

    return ['all', ...Array.from(found)];
  }, [notifications.data]);

  if (restoring || notifications.loading) {
    return (
      <Screen>
        <LoadingState label="Loading your notifications…" />
      </Screen>
    );
  }

  if (notifications.error) {
    return (
      <Screen>
        <ErrorState message={notifications.error} onRetry={notifications.reload} />
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen>
        <ScrollView className="flex-1" contentContainerClassName="p-4">
          <EmptyState title="Sign in to see your notifications" />
        </ScrollView>
      </Screen>
    );
  }

  const all = notifications.data ?? [];
  const shown = tab === 'all' ? all : all.filter((item) => (item.kind ?? 'other') === tab);

  return (
    <Screen>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4 pb-10">
        <SectionTitle>Notifications</SectionTitle>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row gap-2 pr-4">
            {kinds.map((kind) => (
              <Pressable
                key={kind}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === tab }}
                onPress={() => setTab(kind)}
                className={
                  kind === tab
                    ? 'rounded-full bg-primary px-3 py-1.5'
                    : 'rounded-full border border-input bg-background px-3 py-1.5'
                }
              >
                <Text
                  className={
                    kind === tab
                      ? 'text-xs font-medium capitalize text-primary-foreground'
                      : 'text-xs font-medium capitalize text-foreground'
                  }
                >
                  {kind}
                </Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {shown.length > 0 ? (
          shown.map((item) => (
            <Card key={item.id}>
              <CardContent className="gap-1">
                <View className="flex-row items-center gap-2">
                  <Text className="flex-1 text-sm font-semibold text-foreground">{item.title}</Text>
                  {item.isRead ? null : <Badge tone="brand">New</Badge>}
                </View>
                {item.body ? (
                  <Text className="text-sm text-muted-foreground">{item.body}</Text>
                ) : null}
                <Caption>{formatRelativeTime(item.createdAt)}</Caption>
              </CardContent>
            </Card>
          ))
        ) : (
          <EmptyState title="Nothing to read" description="You are all caught up." />
        )}

        {inquiries.data && inquiries.data.length > 0 ? (
          <View className="gap-2">
            <SectionTitle>Your enquiries</SectionTitle>
            {inquiries.data.map((inquiry) => (
              <Card key={inquiry.id}>
                <CardContent className="gap-1">
                  <Text className="text-sm font-semibold text-foreground">
                    {inquiry.propertyTitle ?? 'Enquiry'}
                  </Text>
                  {inquiry.message ? (
                    <Text className="text-sm text-muted-foreground">{inquiry.message}</Text>
                  ) : null}
                  <Caption>
                    {inquiry.status} · {formatRelativeTime(inquiry.createdAt)}
                  </Caption>
                </CardContent>
              </Card>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
