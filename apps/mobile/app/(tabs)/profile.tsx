import { Link } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Text as MutedText } from '@/components/ui/text';

export default function ProfileScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <ScrollView className="flex-1" contentContainerClassName="gap-4 p-4">
        <Text className="text-2xl font-bold text-foreground">Profile</Text>
        <MutedText className="text-sm">
          Sign in to manage your saved properties, inquiries and agency listings.
        </MutedText>

        {/* A tenant's tenancy is the reason to sign in on a phone. */}
        <Link href="/tenancy" asChild>
          <Card>
            <CardContent className="gap-1">
              <Text className="text-base font-semibold text-foreground">My tenancy</Text>
              <MutedText className="text-sm">
                Your lease, your balance, your bills and the faults you have reported.
              </MutedText>
            </CardContent>
          </Card>
        </Link>

        <Button>
          <Text className="font-medium text-primary-foreground">Sign in</Text>
        </Button>
      </ScrollView>
    </SafeAreaView>
  );
}
