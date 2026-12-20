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

## 20 December 2026 current-HEAD retest

- [x] Offline Next.js build succeeded: 151 route artifacts.
- [x] Root unit/integration tests: 1,071 passed across 219 suites.
- [x] Workspace typecheck: 13/13 passed; Convex production/test typecheck also
      passed after a type-only lint correction.
- [x] Workspace lint: 13/13 tasks, 0 errors, 1 existing mobile warning.
- [x] Public performance suite: 8/8 passed.
- [ ] Desktop/mobile-browser E2E fully green: current run was 697/698; one
      homepage search timeout passed on isolated desktop retry, so the full
      suite still needs a stable all-green run.
- [x] Expo Android JS export: 2,081 modules, 48 assets, 4.5 MB, no-bytecode.
- [ ] Isolated authenticated accounts and complete 13-role web/native flows.
- [ ] Provider sandbox purchase/callback/settlement and viewing-access journey.
- [ ] Native Android/iOS install and device workflow verification.

**Readiness remains NO-GO** because role, payment and native mandatory gates
remain unverified. The current test results do not change that decision.

## Subscription and free-trial rollout gates

- [x] Built-in Starter and Professional trials default to 30 days; untouched
      legacy 14-day plan catalogue rows are migrated by the existing plan
      installer. Admin-edited plan terms and recorded subscription dates are
      preserved.
- [x] New agency creation and first registration use the configured backend
      trial; a client cannot skip it or register a second subscription.
- [x] Backend checks now reject selected commercial writes after expiry while
      preserving billing and essential tenancy/customer obligations.
- [x] Web and native workspace code read the same backend entitlement query;
      restricted routes fail closed when it cannot be verified.
- [x] In-app trial notices are deduplicated and sent to billing owners, with
      staff expiry notices. Email, push and SMS delivery are not connected.
- [ ] Run the default plan installer in the approved staging deployment and
      inspect existing customized plan terms and agency subscription records.
- [ ] Complete isolated owner, delegated billing admin, employee, multi-agency,
      tenant and customer expiry/paywall flows on web and installed native apps.
- [ ] Capture real rendered active-trial, expiry, paywall, checkout, pending,
      failure and restoration evidence in a safe sandbox. Do not use concept art.
- [ ] Verify a signed provider sandbox transaction, invoice settlement and
      access restoration on every enabled provider before any live activation.
- [ ] Approve independent landlord billing, trial extension/exemption controls,
      listing visibility grace and revenue reporting before claiming full
      commercial-account coverage.

The current implementation does not change production records or payment mode.
Independent landlord subscriptions, audited trial extensions/exemptions,
outbound notification channels and public listing grace policy remain open.

## Subscription implementation verification (20 December 2026)

- [x] Root unit/integration suite after subscription changes: 1,075 passed,
      0 failed, 0 skipped across 220 suites.
- [x] Convex production/test, web and native typechecks passed.
- [x] Standalone Next.js production build passed and generated 151 static pages.
- [x] Workspace lint completed with 0 errors and one existing tenancy hook
      dependency warning.
- [x] `git diff --check` passed.
- [ ] Complete a successful Android Expo export. The export was attempted, but
      Windows denied execution of the bundled Hermes compiler (`hermesc.exe`);
      this environment did not produce an installable native build.
- [ ] Complete authenticated web/native role and expiry flows, provider sandbox
      checkout/callback checks and rollout validation described above.

The subscription feature has backend and UI coverage, but production launch
remains blocked on these runtime and provider checks. The separate viewing-pass
Flutterwave 401 cannot be cleared by subscription changes; the deployed backend
must be configured with a valid Flutterwave secret key before a live request can
be confirmed.
