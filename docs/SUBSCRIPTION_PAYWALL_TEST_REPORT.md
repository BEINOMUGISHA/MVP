# Subscription paywall test report

## Verified in this workspace

- Focused Convex subscription lifecycle and enforcement run: **57 passed, 0 failed** (`subscriptions.test.ts` and `subscriptionEnforcement.test.ts`).
- Final root test run: **1,075 passed, 0 failed, 0 skipped** across 220 suites.
- New agency receives its configured 30-day trial using the backend test clock.
- First registration starts the configured trial even when a legacy client sends `startTrial: false`.
- Duplicate registration is refused; a colleague without billing permission cannot register billing.
- Trial reminders are written once per offset; billing owner gets the 7-day reminder and active employees receive the expiry notification.
- An expired agency cannot create or directly edit a property; existing property data stays present.
- Existing subscription payment tests continue to verify signed callback and idempotent settlement behavior.
- Convex production/test, web and native typechecks passed.
- Next.js production build passed and generated all 151 static pages.
- Workspace lint passed with 0 errors; it reported one existing hook dependency warning in `apps/mobile/app/(app)/tenancy.tsx`.
- `git diff --check` passed.

## Not verified in this run

- No authenticated web screenshot or live Convex browser session was available to capture the trial and expired paywall states.
- No Android/iOS device or installed build was used. Native runtime, app-resume transitions and Android back behavior remain unverified. The Android export was attempted, but Windows denied execution of the bundled `hermesc.exe`; this prevented completion of the Expo export.
- No new end-to-end role coverage was run for all 13 roles, multiple agencies or account switching.
- No live or sandbox provider transaction was started; successful callback coverage is unit/integration coverage only. Flutterwave credentials for a deployed Convex environment were not inspected or changed.
- There is no standalone independent landlord subscription flow to test.

The suite and static checks do not establish full acceptance. Complete the authenticated web/native, provider and rollout gates in [the production checklist](./PRODUCTION_LAUNCH_CHECKLIST.md).
