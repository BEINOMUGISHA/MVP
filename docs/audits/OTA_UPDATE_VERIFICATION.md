# OTA updates — 2026-12-18

`expo-updates` is installed. The app has an EAS project ID, the `https://u.expo.dev/…` updates URL, `appVersion` runtime policy, and preview/production build channels. Publishing commands are available as `pnpm mobile:ota:preview` and `pnpm mobile:ota:production`.

Still unverified: EAS account access, signing credentials, a fresh release APK, and update activation on a physical Android device. The installed APK must be rebuilt once with the configured update URL before it can receive EAS updates. No update was published. The local EAS CLI hits Node's `uv_os_get_passwd returned ENOMEM` system error; the Expo API request also failed inside the restricted network sandbox. Automatic approval review then rejected the remote APK build because it would upload app source and potentially signing-related project data to Expo without specific authorization. No remote build was started.
