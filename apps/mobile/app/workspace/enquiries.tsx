import { Link } from 'expo-router';
import { View } from 'react-native';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Caption, Text } from '@/components/ui/text';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state';
import { formatRelativeTime } from '@/lib/format';
import { getMobileEnquiries } from '@/lib/enquiries';
import { WorkspaceScreen } from '@/features/workspace/workspace-screen';
import { useAgencyData } from '@/features/workspace/use-agency-data';

/** Enquiries with the same customer, listing and status details as the web dashboard. */
export default function WorkspaceEnquiriesScreen() {
  const enquiries = useAgencyData(getMobileEnquiries);

  return (
    <WorkspaceScreen title="Enquiries" subtitle="People who have asked about your listings.">
      {enquiries.loading ? <LoadingState label="Loading enquiries…" /> : null}
      {enquiries.error ? <ErrorState message={enquiries.error} onRetry={enquiries.reload} /> : null}

      {enquiries.data && enquiries.data.length > 0 ? (
        <View className="gap-2">
          {enquiries.data.map((enquiry) => (
            <Link
              key={enquiry.id}
              href={{ pathname: '/workspace/enquiries/[id]', params: { id: enquiry.id } }}
              asChild
            >
              <Card>
                <CardContent className="gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text className="flex-1 text-sm font-semibold text-foreground">
                      {enquiry.guestName}
                    </Text>
                    <Badge tone={enquiry.isResolved ? 'neutral' : 'success'}>
                      {enquiry.isResolved ? 'Closed' : 'Open'}
                    </Badge>
                  </View>
                  <Caption>{enquiry.propertyTitle}</Caption>
                  <Caption>{formatRelativeTime(enquiry.createdAt)}</Caption>
                  <Text numberOfLines={2} className="mt-1 text-sm leading-5 text-muted-foreground">
                    {enquiry.message}
                  </Text>
                </CardContent>
              </Card>
            </Link>
          ))}
        </View>
      ) : null}

      {enquiries.data && enquiries.data.length === 0 ? (
        <EmptyState
          title="No enquiries yet"
          description="Customer questions about your listings will appear here."
        />
      ) : null}
    </WorkspaceScreen>
  );
}
