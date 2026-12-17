# OTA Update Troubleshooting

## No update is received

Check all four boundaries:

1. The installed build has channel `production` or `preview`.
2. The update was published to the same channel.
3. The build and update share the same runtime version.
4. The app is not running in Expo Go or a development build.

Commands:

```sh
cd apps/mobile
npx eas-cli channel:list
npx eas-cli update:list --channel production
npx eas-cli update:list --channel preview
npx expo config --type public
```

## Project ID is missing

Do not invent a project ID. Authenticate and link the app:

```sh
npx eas-cli whoami
npx eas-cli init
npx eas-cli update:configure
npx eas-cli project:info
```

## Preview update reached production users

Stop publishing to the preview channel and audit the build profiles. `preview` must use channel `preview`; `release-apk` and `production` must use channel `production`.

Rebuild the production APK or AAB if an existing build has the wrong channel.

## Update downloaded but did not activate

The app reloads only after the user taps `Update Now`. If reload fails, the app retains the previous launch and shows a retry/error state. Users can continue using the app and retry later.

## Update download fails on a poor connection

The app catches fetch errors, keeps the last launch, and applies a 30-second retry cooldown. The app's normal network and session logic remain available offline.

## Runtime mismatch

An update is intentionally excluded when native runtime compatibility differs. Native changes require a new APK/AAB. Do not change `runtimeVersion` just to bypass the incompatibility check.

## Native dependency or permission was added

Rebuild a native binary. OTA is not a substitute for APK/AAB generation. Publishing that change through EAS Update can make the update incompatible or unavailable.

## Rollback

Because OTA updates are immutable manifests, rollback options are:

1. Publish a tested correction as a new EAS update to the same channel.
2. Roll back or republish an earlier known-good branch update only after compatibility checks.
3. Build and distribute a new APK/AAB for native or runtime-breaking fixes.

Do not force an immediate reload during payments or other critical workflows. The app's update banner is explicit and user-controlled.

## Offline startup

Offline startup uses the last downloaded launch. Update checks stop silently in Expo Go/development and catch network failures in production.

## Verification procedure

1. Install a production-channel APK.
2. Open the app and confirm startup.
3. Publish a compatible text/UI-only change to `production`.
4. Relaunch or return to the app after the 5-second startup window.
5. Confirm the banner text and tap `Update Now`.
6. Verify the changed UI appears without reinstalling the APK.
7. Repeat with preview channel separation.

Do not claim OTA verification until steps 3-6 are performed on a real installed Android APK.
