# Android and iOS release build

This project uses Expo Application Services (EAS) for signed native release artifacts. Android can be delivered as an APK for direct installation or an AAB for Google Play. iOS devices use a signed IPA; an iOS Simulator build is not installable on a physical iPhone.

## Current project configuration

- Expo slug: `webinfo-net`
- Android application id: `com.webinfonet.mobile`
- iOS bundle id: `com.webinfonet.mobile`
- EAS project id: `c22eec31-6de0-47cf-b4fa-d93efe71644d`
- `release-apk` profile: internal distribution, Android APK, physical-device iOS build.
- `production` profile: Android AAB and physical-device iOS build.
- Production Convex URL and app URL are defined in `eas.json`; Google Maps key is optional for build, required for native maps.
- EAS Update URL is configured and `release-apk` publishes to the `production` update channel.

## Before running builds

1. Sign in to the Expo account that owns EAS project `c22eec31-6de0-47cf-b4fa-d93efe71644d`.
2. Ensure a current EAS CLI is available in the terminal.
3. Confirm Apple Developer membership and provisioning/signing credentials for `com.webinfonet.mobile`; EAS can manage credentials after account access is granted.
4. Confirm Android signing credentials are stored in EAS. Keep keystores and credentials out of the repository.
5. Verify production Convex URL and Google Maps key restrictions for both app identifiers. The maps key is public in the binary and should be restricted by package/bundle identifier and signing certificate.
6. Run `pnpm --filter @webinfo-net/mobile typecheck` and `pnpm --filter @webinfo-net/mobile build` before starting remote native builds.

## Over-the-air updates

The native binary must be built with `updates.url`, a runtime version, and the intended channel. Those values are now configured in `app.json` and `eas.json`. The runtime policy is `appVersion`; JavaScript and asset changes can be sent to matching builds, while adding or changing native modules requires a new APK first.

The `release-apk` profile uses the `production` channel. After signing in to EAS and installing a release APK built with this configuration, publish compatible updates from the repository root:

```sh
pnpm mobile:ota:preview
pnpm mobile:ota:production
pnpm mobile:ota:list
```

Use the preview channel to check the update on a preview build before publishing to production. The app checks for updates on launch, downloads them in the background and offers an **Update Now** restart prompt. Existing APKs built without the EAS update URL need to be replaced once with a new `release-apk`; they cannot acquire that native configuration through an OTA update.

Build a replacement APK with:

```sh
pnpm mobile:build:release-apk
```

## Build commands

For tomorrow's installable test artifacts:

```sh
eas build --profile release-apk --platform android
eas build --profile release-apk --platform ios
```

For store submission, build Android with `--profile production --platform android` (AAB) and iOS with `--profile production --platform ios` (IPA). Use the EAS build URL to download artifacts. Android APK installs directly; the iOS IPA requires an allowed distribution/signing method and registered device for ad hoc installation.

Do not distribute a test build as a store release without reviewing permissions, privacy disclosures, payment configuration, signing, and production backend readiness.
