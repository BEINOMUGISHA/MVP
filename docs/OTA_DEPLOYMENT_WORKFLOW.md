# OTA Deployment Workflow

## One-time setup

1. Sign in to Expo:

```sh
cd apps/mobile
npx eas-cli whoami
```

2. Link the app to the real EAS project:

```sh
npx eas-cli init
npx eas-cli update:configure
```

3. Confirm channels and project metadata:

```sh
npx eas-cli channel:list
npx eas-cli update:list
npx eas-cli project:info
npx expo config --type public
```

4. Confirm Android credentials and `com.webinfonet.mobile` signing in EAS.

## Development

```sh
cd apps/mobile
pnpm dev
```

Use a development build for native debugging. Development builds do not use production OTA updates for normal development.

## Preview

Build an installable preview APK:

```sh
cd apps/mobile
pnpm build:release-apk
```

Publishing a preview update:

```sh
cd apps/mobile
pnpm ota:preview -- --message "Preview: describe this change"
```

Preview updates publish only to the `preview` channel. They must not be used for production builds.

## Production APK

Generate the first remotely updatable production APK:

```sh
cd apps/mobile
pnpm build:release-apk
```

The `release-apk` profile uses:

- Distribution: internal APK
- Channel: `production`
- Runtime policy: application version
- Android package: `com.webinfonet.mobile`
- Auto-incremented Android version code

For a Play Store production AAB:

```sh
cd apps/mobile
npx eas-cli build --profile production --platform android
```

Do not publish a production update until the APK/AAB is installed from the build associated with the `production` channel.

## Production OTA update

After tests and review:

```sh
cd apps/mobile
pnpm ota:production -- --message "Release: describe the compatible change"
```

The direct command is:

```sh
npx eas-cli update --channel production --message "Release: describe the compatible change"
```

Verify the update:

```sh
npx eas-cli update:list --channel production
npx eas-cli channel:list
```

## Publish gate

Do not publish unfinished code. Before every production OTA:

- Run mobile typecheck.
- Run mobile and workspace tests.
- Run a mobile Android export/build.
- Confirm no native dependency or permission changed.
- Confirm no payment or authentication flow was weakened.
- Confirm the update is compatible with the installed runtime version.
- Review the update in preview first.
