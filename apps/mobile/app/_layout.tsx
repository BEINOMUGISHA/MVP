import '../global.css';

import ManropeFont from '../assets/fonts/Manrope-Variable.ttf';
import InterFont from '../assets/fonts/Inter-Variable.ttf';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { colors } from '@/lib/colors';
import { Screen } from '@/components/ui/screen';
import { LoadingState } from '@/components/ui/state';
import { SessionProvider } from '@/providers/session-provider';
import { LocaleProvider } from '@/providers/locale-provider';
import { UpdateProvider } from '@/providers/update-provider';
import { ImagePreferencesProvider } from '@/providers/image-preferences-provider';

/**
 * The two variable fonts the phone draws with.
 *
 * They are bundled with the app rather than fetched, so the first screen is
 * already typeset correctly on a cold start with no network — and the
 * headings look the same on every device.
 */
const FONT_MAP = {
  Manrope: ManropeFont,
  Inter: InterFont,
};

/**
 * The splash screen is held back until the fonts are ready, so nobody ever
 * sees a frame of system type before the real type arrives.
 */
SplashScreen.preventAutoHideAsync().catch(() => {
  // The splash has already been dismissed — there is nothing to undo.
});

/**
 * The root of the app.
 *
 * The session is restored here, before anything else renders, so a screen
 * never has to ask whether the account is signed in — it either is or it is
 * not, and the answer is right from the first frame.
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONT_MAP);

  React.useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {
        // Already hidden.
      });
    }
  }, [fontsLoaded, fontError]);

  // A font that fails to load must never hold the product hostage: the
  // interface falls back to the system face and the app carries on.
  if (!fontsLoaded && !fontError) {
    return (
      <Screen>
        <LoadingState label="Preparing WEB INFO-NET…" />
      </Screen>
    );
  }

  return (
    <SafeAreaProvider>
      <LocaleProvider>
        <ImagePreferencesProvider>
          <UpdateProvider>
            <SessionProvider>
              <StatusBar style="dark" />
              <Stack
                screenOptions={{
                  headerShown: false,
                  headerStyle: { backgroundColor: colors.card },
                  headerTintColor: colors.brand,
                  headerTitleStyle: { fontFamily: 'Manrope', fontWeight: '700' },
                  headerShadowVisible: false,
                  contentStyle: { backgroundColor: colors.background },
                  animation: 'slide_from_right',
                }}
              >
                <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
                <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
                <Stack.Screen name="(app)" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen
                  name="property/[id]"
                  options={{ headerShown: true, title: 'Property details' }}
                />
                <Stack.Screen
                  name="listings/[slug]"
                  options={{ headerShown: true, title: 'Property details' }}
                />
                <Stack.Screen
                  name="listings"
                  options={{ headerShown: true, title: 'Explore properties' }}
                />
                <Stack.Screen name="agencies" options={{ headerShown: true, title: 'Agencies' }} />
                <Stack.Screen
                  name="agencies/[slug]"
                  options={{ headerShown: true, title: 'Agency profile' }}
                />
                <Stack.Screen
                  name="agents/[id]"
                  options={{ headerShown: true, title: 'Agent profile' }}
                />
                <Stack.Screen
                  name="agency/[slug]"
                  options={{ headerShown: true, title: 'Agency profile' }}
                />
                <Stack.Screen
                  name="agent/[id]"
                  options={{ headerShown: true, title: 'Agent profile' }}
                />
                <Stack.Screen name="map" options={{ headerShown: true, title: 'Map' }} />
                <Stack.Screen name="compare" options={{ headerShown: true, title: 'Compare' }} />
                <Stack.Screen name="pricing" options={{ headerShown: true, title: 'Pricing' }} />
                <Stack.Screen
                  name="passes"
                  options={{ headerShown: true, title: 'Viewing passes' }}
                />
                <Stack.Screen name="assistant" options={{ headerShown: true, title: 'Assistant' }} />
                <Stack.Screen name="support" options={{ headerShown: true, title: 'Support' }} />
                <Stack.Screen name="about" options={{ headerShown: true, title: 'About' }} />
                <Stack.Screen name="contact" options={{ headerShown: true, title: 'Contact us' }} />
                <Stack.Screen
                  name="privacy"
                  options={{ headerShown: true, title: 'Privacy policy' }}
                />
                <Stack.Screen
                  name="terms"
                  options={{ headerShown: true, title: 'Terms of service' }}
                />
                <Stack.Screen
                  name="workspace"
                  options={{ headerShown: false, animation: 'slide_from_right' }}
                />
                <Stack.Screen
                  name="admin"
                  options={{ headerShown: false, animation: 'slide_from_right' }}
                />
              </Stack>
            </SessionProvider>
          </UpdateProvider>
        </ImagePreferencesProvider>
      </LocaleProvider>
    </SafeAreaProvider>
  );
}
