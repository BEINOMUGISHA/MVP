# Expo OTA Update Guide

## Configuration

WEB INFO-NET uses Expo Updates with EAS. The mobile app uses:

- Expo SDK: `58.1.1`
- React Native: `0.88.1`
- OTA module: `expo-updates@~58.0.24`
- Application version: `0.1.0`
- Android package: `com.webinfonet.mobile`
- Runtime version policy: `appVersion`
- Production channel: `production`
- Preview channel: `preview`
- Update startup check: after 5 seconds, without blocking the splash screen
- Recheck cooldown: 6 hours

`runtimeVersion` is policy `appVersion`, so updates are compatible only with builds that share the configured application version. Native changes require a new build and an updated runtime version where required.

## Automatic update flow

1. The app waits until the fonts and session startup are ready.
2. After a 5-second startup delay, it checks the channel assigned to the installed build.
3. If a compatible update exists, it downloads in the background.
4. If download succeeds, the app shows `A new version of WEB INFO-NET is ready.`
5. The user chooses `Update Now` or `Restart Later`.
6. The app reloads only after `Update Now`; it never restarts during a payment or transaction workflow.
7. Offline or failed downloads show a non-blocking retry state and leave the last working launch available.

## Version distinctions

- Application version: the public release number, for example `0.1.0`.
- Runtime version: the native compatibility boundary. It is derived from application version by the current policy.
- OTA update identifier: the immutable EAS update and manifest identifier.
- Android version code: the native APK/AAB build number, incremented by `autoIncrement` in EAS.

A JavaScript, React UI, navigation, styling, business-logic, or compatible bundled-asset change can be published as an OTA update.

Native changes require a new APK/AAB, including native dependencies, Android permissions, native Android configuration, Expo or React Native upgrades that change native code, native modules, and signing or manifest changes.

## Project linking

The app intentionally has no guessed EAS project ID. Link the mobile app from the Expo account that owns the project before creating a remotely updatable APK:

```sh
cd apps/mobile
npx eas-cli whoami
npx eas-cli init
npx eas-cli update:configure
```

After linking, verify `extra.eas.projectId` and the generated updates URL in the resolved Expo configuration:

```sh
npx eas-cli project:info
npx expo config --type public
```

Do not publish a production update until the production build profile reports channel `production` and the preview build reports channel `preview`.
