# Production launch checklist

## Convex

- Deploy the schema and functions after a backup.
- Set `PAYMENT_GATEWAY_MODE=live` before accepting real money.
- Set `AUTH_PEPPER` and `CRON_SECRET`.
- Set `AUTH_EXPOSE_OTP=false`.
- Create a `platform-super-admin` account through an approved administrator process.
- Confirm agency, landlord and property verification queues are staffed.

## Web

- Set `NEXT_PUBLIC_APP_URL` to the public HTTPS domain.
- Set `NEXT_PUBLIC_CONVEX_URL`.
- Set and restrict the Google Maps browser key.
- Set `GOOGLE_MAPS_SERVER_KEY`.
- Configure Sentry DSN and environment.
- Configure live payment providers and callback secrets.
- Verify `/api/health` and payment callback routes.
- Run web E2E and performance suites against the deployed environment.

## Mobile

- Set `EXPO_PUBLIC_CONVEX_URL`.
- Set app name, Android package and iOS bundle identifiers.
- Restrict the mobile Google Maps key to the app identifiers.
- Build Android and iOS release bundles.
- Test secure-store session restore and sign-out.

## Data and privacy

- Enforce private storage for title deeds and identity documents.
- Review public property location exposure.
- Verify platform-super-admin-only verification decisions.
- Verify agency isolation and audit logging.
- Do not display exact coordinates outside authorized directions.

## Acceptance gates

- Unit and integration suite passes.
- Typecheck passes.
- Lint passes.
- Web production build passes.
- Android export passes.
- iOS build passes on macOS when available.
- Payment callbacks use live provider verification.
- No sandbox fallback is active in production.

## 19 December 2026 audit status

**Launch decision: NOT READY.** The repository checks below pass, but production
acceptance remains blocked on the unverified role workflows and native release
requirements.

- [x] Root unit/integration suite: 1,066 passed, 0 failed.
- [x] Workspace typecheck: 13 tasks passed.
- [x] Workspace lint: 13 tasks passed, 0 errors; one mobile tenancy hook
      dependency warning remains.
- [x] Offline Next.js production build: 151 routes/pages generated.
- [x] Public browser journeys and responsive checks: all 698 cases passed when
      combining the 696-case full-run passes with the 2 final 320px retests.
- [x] Public desktop/mobile-profile performance checks: 8/8 passed.

The browser chronology matters: one full run had 696 passes and two failures
on the same 320px homepage issue. Both corrected cases passed in a separate
final-build retest; the full 698-case suite was not rerun as one all-green job.

- [ ] Create isolated accounts for all 13 roles and verify workflows, action
      permissions, data boundaries, navigation and screenshots.
- [ ] Run a signed provider sandbox transaction, callback verification,
      settlement and reconciliation without using live funds.
- [ ] Produce a standard Hermes-enabled Android release build and install/start
      it on a device or emulator. The Windows Hermes compiler was denied execution;
      Android SDK/ADB/Java/Gradle were unavailable. A no-bytecode JS export is not
      a release build.
- [ ] Build and exercise the iOS app on macOS/iOS tooling.
- [ ] Complete full-screen localization, accessibility and native-device
      review; six locales still use English fallback.
- [ ] Review staging/production secrets and integration settings without
      displaying secret values; no live deployment was accessed by this audit.

See [`FINAL_IMPLEMENTATION_AUDIT.md`](./FINAL_IMPLEMENTATION_AUDIT.md) and
[`BUILD_VERIFICATION_REPORT.md`](./BUILD_VERIFICATION_REPORT.md) for the scope
and limits behind these checkboxes.
