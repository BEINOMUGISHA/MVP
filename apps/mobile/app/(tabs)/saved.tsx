import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text as MutedText } from '@/components/ui/text';

export default function SavedScreen() {
  return (
    <SafeAreaView className="flex-1 bg-background" edges={['top']}>
      <View className="flex-1 gap-2 p-4">
        <Text className="text-2xl font-bold text-foreground">Saved</Text>
        <MutedText className="text-sm">
          Properties you save appear here so you can compare them later.
        </MutedText>
      </View>
    </SafeAreaView>
  );
}
