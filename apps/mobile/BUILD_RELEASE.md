# Android and iOS release build

This project uses Expo Application Services (EAS) for signed native release artifacts. Android can be delivered as an APK for direct installation or an AAB for Google Play. iOS devices use a signed IPA; an iOS Simulator build is not installable on a physical iPhone.

## Current project configuration

- Expo slug: `webinfo-net`
- Android application id: `com.webinfonet.mobile`
- iOS bundle id: `com.webinfonet.mobile`
- `release-apk` profile: internal distribution, Android APK, physical-device iOS build.
- `production` profile: Android AAB and physical-device iOS build.
- Production Convex URL and app URL are defined in `eas.json`; Google Maps key is optional for build, required for native maps.

## Before running builds

1. Ensure the Expo project is linked to the correct Expo account/project (`extra.eas.projectId` is not currently present in app config).
2. Install or invoke the current EAS CLI and sign in to the Expo account that owns the app.
3. Confirm Apple Developer membership and provisioning/signing credentials for `com.webinfonet.mobile`; EAS can manage credentials after account access is granted.
4. Confirm Android signing credentials are stored in EAS. Keep keystores and credentials out of the repository.
5. Verify production Convex URL and Google Maps key restrictions for both app identifiers. The maps key is public in the binary and should be restricted by package/bundle identifier and signing certificate.
6. Run `pnpm --filter @webinfo-net/mobile typecheck` and `pnpm --filter @webinfo-net/mobile build` before starting remote native builds.

## Build commands

For tomorrow's installable test artifacts:

```sh
eas build --profile release-apk --platform android
eas build --profile release-apk --platform ios
```

For store submission, build Android with `--profile production --platform android` (AAB) and iOS with `--profile production --platform ios` (IPA). Use the EAS build URL to download artifacts. Android APK installs directly; the iOS IPA requires an allowed distribution/signing method and registered device for ad hoc installation.

Do not distribute a test build as a store release without reviewing permissions, privacy disclosures, payment configuration, signing, and production backend readiness.
