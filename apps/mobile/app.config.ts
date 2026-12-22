import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * The app configuration.
 *
 * `app.json` holds everything that does not change between environments. This
 * file adds the one thing that does: the Google Maps key, which is read from
 * the environment so that the same source tree can be pointed at a different
 * Google Cloud project without a code change.
 *
 * ## Why the key is a plugin and not a field in app.json
 *
 * A map on a phone is drawn by the native Maps SDK, not by the browser. The
 * SDK reads the key out of the Android manifest and the iOS `Info.plist`, and
 * neither of those is written by hand — the `react-native-maps` plugin writes
 * them at build time from the key given here. Without it the phone shows a
 * grey grid that says the map is not authorised, which is not a thing to
 * show a customer.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  /**
   * The Google Maps key.
   *
   * It is public by nature — it is in the bundle — and Google restricts it by
   * the application it is allowed to serve, so it is an `EXPO_PUBLIC_*` value
   * like the others.
   */
  const googleMapsKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY;

  const plugins = (config.plugins ?? []) as unknown[];
  const isLocalDevelopment =
    process.env.NODE_ENV === 'development' && !process.env.EAS_BUILD_PROFILE;

  return {
    ...config,
    updates: config.updates
      ? {
          ...config.updates,
          checkAutomatically: isLocalDevelopment
            ? 'NEVER'
            : (config.updates.checkAutomatically ?? 'ON_LOAD'),
        }
      : undefined,
    plugins: [
      ...plugins,
      [
        'react-native-maps',
        {
          androidGoogleMapsApiKey: googleMapsKey,
          iosGoogleMapsApiKey: googleMapsKey,
        },
      ],
    ],
  } as ExpoConfig;
};
