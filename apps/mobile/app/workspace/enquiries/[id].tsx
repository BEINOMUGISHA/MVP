import { useLocalSearchParams } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Caption, SectionTitle, Text } from '@/components/ui/text';
import { ErrorState, LoadingState } from '@/components/ui/state';
import { useAsync } from '@/hooks/use-async';
import { formatRelativeTime } from '@/lib/format';
import { getMobileEnquiry, notifyMobileLandlord, resolveMobileInquiry } from '@/lib/enquiries';
import { colors } from '@/lib/colors';
import { WorkspaceScreen } from '@/features/workspace/workspace-screen';

/** A single enquiry, with native contact and agency actions. */
export default function WorkspaceEnquiryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const enquiry = useAsync(() => getMobileEnquiry(id), [id]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  const tellLandlord = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const landlordName = await notifyMobileLandlord(id);
      setNotice({
        tone: 'success',
        text: `${landlordName} has been told. They will get a message in their account.`,
      });
      enquiry.reload();
    } catch (cause) {
      setNotice({
        tone: 'error',
        text: cause instanceof Error ? cause.message : 'The landlord could not be told. Try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const closeEnquiry = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await resolveMobileInquiry(id);
      setNotice({ tone: 'success', text: 'The enquiry has been closed.' });
      enquiry.reload();
    } catch (cause) {
      setNotice({
        tone: 'error',
        text: cause instanceof Error ? cause.message : 'That did not work. Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  if (enquiry.loading) {
    return (
      <WorkspaceScreen title="Enquiry">
        <LoadingState label="Loading the enquiry…" />
      </WorkspaceScreen>
    );
  }

  if (enquiry.error || !enquiry.data) {
    return (
      <WorkspaceScreen title="Enquiry">
        <ErrorState
          message={enquiry.error ?? 'This enquiry could not be found.'}
          onRetry={enquiry.reload}
        />
      </WorkspaceScreen>
    );
  }

  const item = enquiry.data;
  return (
    <WorkspaceScreen title={item.propertyTitle} subtitle={`${item.guestName} · ${formatRelativeTime(item.createdAt)}`}>
      <Card>
        <CardContent className="gap-4">
          <View className="flex-row items-center justify-between gap-3">
            <SectionTitle>The customer</SectionTitle>
            <Badge tone={item.isResolved ? 'neutral' : 'success'}>
              {item.isResolved ? 'Closed' : 'Open'}
            </Badge>
          </View>
          <View className="gap-3">
            <View className="gap-0.5">
              <Caption>Name</Caption>
              <Text className="text-sm font-semibold text-foreground">{item.guestName}</Text>
            </View>
            <View className="gap-0.5">
              <Caption>Preferred contact</Caption>
              <Text className="text-sm text-foreground">
                {item.contactPreference === 'whatsapp'
                  ? 'WhatsApp'
                  : item.contactPreference === 'email'
                    ? 'Email'
                    : 'A phone call'}
              </Text>
            </View>
            <Button variant="outline" onPress={() => void Linking.openURL(`tel:${item.guestPhone}`)}>
              <Feather name="phone" size={16} color={colors.foreground} />
              <Text className="font-medium text-foreground">{item.guestPhone}</Text>
            </Button>
            {item.guestEmail ? (
              <Button
                variant="outline"
                onPress={() => void Linking.openURL(`mailto:${item.guestEmail}`)}
              >
                <Feather name="mail" size={16} color={colors.foreground} />
                <Text className="font-medium text-foreground">{item.guestEmail}</Text>
              </Button>
            ) : null}
          </View>
          <View className="gap-1 rounded-xl border border-border bg-secondary/40 p-4">
            <Caption>Message</Caption>
            <Text className="text-sm leading-6 text-foreground">{item.message}</Text>
          </View>
          <View className="gap-2">
            {item.landlordNotifiedAt ? (
              <Caption>{item.landlordName ?? 'The landlord'} has been told.</Caption>
            ) : item.landlordName ? (
              <Button disabled={busy} onPress={() => void tellLandlord()}>
                <Text className="font-semibold text-primary-foreground">Tell the landlord</Text>
              </Button>
            ) : (
              <Caption>No landlord is attached to this listing yet.</Caption>
            )}
            {!item.isResolved ? (
              <Button disabled={busy} variant="outline" onPress={() => void closeEnquiry()}>
                <Text className="font-semibold text-foreground">Close the enquiry</Text>
              </Button>
            ) : null}
          </View>
          {notice ? (
            <Text
              accessibilityRole="alert"
              className={notice.tone === 'error' ? 'text-sm text-destructive' : 'text-sm text-primary'}
            >
              {notice.text}
            </Text>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="gap-2">
          <SectionTitle>The landlord</SectionTitle>
          {item.landlordName ? (
            <Text className="text-sm leading-6 text-muted-foreground">
              {item.landlordName} owns this property.{' '}
              {item.landlordNotifiedAt
                ? `You told them ${formatRelativeTime(item.landlordNotifiedAt)}.`
                : 'They have not been told yet; the agency speaks to the customer first.'}
            </Text>
          ) : (
            <Text className="text-sm leading-6 text-muted-foreground">
              This listing has no landlord on file, so there is nobody to notify.
            </Text>
          )}
        </CardContent>
      </Card>
    </WorkspaceScreen>
  );
}
