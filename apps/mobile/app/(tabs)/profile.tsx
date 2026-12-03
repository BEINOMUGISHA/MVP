import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text as MutedText } from '@/components/ui/text';

export default function ProfileScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <View className="flex-1 gap-4 p-4">
        <Text className="text-2xl font-bold text-foreground">Profile</Text>
        <MutedText className="text-sm">
          Sign in to manage your saved properties, inquiries and agency listings.
        </MutedText>
        <Button>
          <Text className="font-medium text-primary-foreground">Sign in</Text>
        </Button>
      </View>
    </SafeAreaView>
  );
}
