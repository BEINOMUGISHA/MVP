import '../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/lib/colors';
import { SessionProvider } from '@/providers/session-provider';

/**
 * The root of the app.
 *
 * The session is restored here, before anything else renders, so a screen
 * never has to ask whether the account is signed in — it either is or it is
 * not, and the answer is right from the first frame.
 */
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="property/[id]" options={{ headerShown: true }} />
          <Stack.Screen name="listings" options={{ headerShown: true }} />
          <Stack.Screen name="agencies" options={{ headerShown: true }} />
          <Stack.Screen name="agency/[slug]" options={{ headerShown: true }} />
          <Stack.Screen name="agent/[id]" options={{ headerShown: true }} />
          <Stack.Screen name="map" options={{ headerShown: true }} />
          <Stack.Screen name="compare" options={{ headerShown: true }} />
          <Stack.Screen name="pricing" options={{ headerShown: true }} />
          <Stack.Screen name="passes" options={{ headerShown: true }} />
          <Stack.Screen name="wallet" options={{ headerShown: true }} />
          <Stack.Screen name="support" options={{ headerShown: true }} />
          <Stack.Screen name="about" options={{ headerShown: true }} />
          <Stack.Screen name="contact" options={{ headerShown: true }} />
          <Stack.Screen name="notifications" options={{ headerShown: true }} />
          <Stack.Screen name="settings" options={{ headerShown: true }} />
          <Stack.Screen name="viewings" options={{ headerShown: true }} />
          <Stack.Screen name="viewings/[id]" options={{ headerShown: true }} />
          <Stack.Screen name="viewings/book" options={{ headerShown: true }} />
          <Stack.Screen name="tenancy" options={{ headerShown: true }} />
          <Stack.Screen name="workspace" options={{ headerShown: false }} />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
