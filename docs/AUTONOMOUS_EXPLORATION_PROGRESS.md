# Autonomous exploration progress

**Last updated:** 20 December 2026
**Branch / HEAD:** `codex/full-system-audit` / `4646aca`
**Current decision:** NO-GO pending authenticated, payment-sandbox and installed-native evidence.

## Checkpoint

- **Current phase:** record the current-HEAD runtime results and preserve an exact resume point.
- **Current role:** public visitor / signed-out browser. No role-specific account was used.
- **Current platform:** Next.js web, offline production build served at `localhost:3120` during the run. Convex URL was forced empty.
- **Source inventory:** 97 Next.js page modules, 77 API handler modules, 59 Expo Router screen modules and 6 Expo layout modules; 13 canonical roles.
- **Current-run route inspection:** 86 static QA routes and three populated dynamic route patterns (listing, agency and agent) passed the focused desktop route suite, 99/99. The earlier 68 static routes and two dynamic route patterns were opened in both desktop and mobile browser profiles. The full current E2E run reported 697/698 passed. One desktop homepage search timed out at 45 seconds; the exact test passed in a 4.8-second single-worker retry. The full suite remains recorded as 697/698, not all-green.
- **Current responsive inspection:** eight public web pages across 10 widths in both browser profiles; the responsive cases passed. This is mobile-web evidence only.
- **Current source correction:** changed `PropertyMediaEntry` in `convex/propertyMedia.ts` from an object type alias to an interface after lint found a P3 style error. No runtime behavior or schema changed.
- **Workspace state:** preserved pre-existing untracked `apps/mobile/dist-audit/`. Restored the tracked crawl snapshot after the browser suite. Fresh screenshot evidence and the current export are in the requested docs/.tmp locations.

## Current-run results

| Check | Status | Result |
| --- | --- | --- |
| Current Next.js production build | Passed | Offline fixture build succeeded; 151 route artifacts. |
| Desktop/mobile browser E2E | Partial | 697/698 passed; desktop homepage search timeout did not reproduce on isolated retry. |
| Current public performance suite | Passed | 8/8 desktop and mobile-browser checks. |
| Unit/integration suite | Passed | `pnpm test`: 1,071 passed, 219 suites, 0 failed/skipped/cancelled. |
| Workspace typecheck | Passed | `pnpm typecheck`: 13/13 before the type-only lint fix; after the fix, Convex production and test typechecks passed. |
| Workspace lint | Passed with warning | `pnpm lint`: 13/13 tasks, 0 errors, one existing React hook dependency warning in mobile tenancy. |
| Expo Android JavaScript export | Passed, limited | 2,081 modules, 48 assets, 4.5 MB; `--no-bytecode`, written to `.tmp/mobile-export-current-head`. Not an installable release build. |
| Authenticated role workflows | Blocked | No isolated authorized role accounts/backend in the prior documented environment. All 13 role rows remain partial. |
| Native Android/iOS runtime | Blocked | No `adb`, Java or Gradle executable and no attached device. No native screen was opened. |
| Payment provider sandbox | Blocked | No sandbox account/callback; no payment was initiated. |
| Current visual evidence | Captured | Home, listings and property detail desktop/mobile-web captures in `docs/audit-evidence/ui-ux/public/web/`. |

## Counts at this checkpoint

- Discovered: 156 screen route templates (97 web + 59 native) and 6 native layout modules.
- Render-route sampled: 86 static web route templates + 3 populated dynamic route patterns in the focused desktop suite; 68 static + 2 dynamic templates also have both desktop and mobile browser evidence.
- Fully verified under the brief's complete UI/functional/backend/security/performance criteria: 0.
- Authenticated roles explored: 0 of 13.
- Native screens explored on a device: 0.
- Reproduced source defects: 1 P3 lint issue, fixed. The E2E timeout was not reproduced.

## Exact next actions

1. Continue the complete matrix from the current source inventory. Inspect each route's interactive controls and loading, empty, error, success and permission states; the new route pass proves route rendering and expected signed-out redirects only.
2. Preserve the six current screenshots as public web evidence; capture any additional states with route and account context when authorized fixtures are available.
3. Resume all 13 role journeys when isolated authorized accounts and a safe backend are made available; verify permission/data boundaries on every action.
4. Resume native exploration when Android/iOS tooling or a device is available; the current Expo export only establishes bundling.
5. Complete sandbox viewing payment, notifications, full accessibility/localization and constrained-network/device performance checks when their prerequisites are available.
6. Re-run the complete browser suite if a stable all-green run is required; preserve the current 697/698 full-run result, isolated search retry, and separate 99/99 focused route result accurately.

Do not restart completed work. The next source-level checkpoint is per-route interaction and state coverage, followed by isolated-account prerequisites. Do not mark any screen complete from route rendering or source presence alone.

## 20 December 2026 subscription policy implementation

- Added server-enforced configured initial trials; Starter and Professional default to 30 days. The idempotent plan installer migrates only untouched built-in 14-day rows and leaves administrator-edited terms and existing subscription dates alone.
- Added deduplicated 7/3/1-day, expiry and three-days-after in-app trial reminders. Billing owners receive the payment action; staff are directed to their billing administrator.
- Added the shared `requireAgencyWriteAccess` gate to selected new commercial writes and route-level billing gates/countdowns on web and native. Existing obligations, payment reconciliation, tenancy, urgent maintenance and viewing pass operations remain available.
- Added plan selection and first-trial registration for agencies without a subscription record.
- Focused subscription lifecycle/enforcement tests: 57 passed, 0 failed. The final root suite passed 1,075/1,075 across 220 suites. Convex production/test, web and native typechecks passed; workspace lint had 0 errors and one existing mobile tenancy hook warning; `git diff --check` passed.
- The standalone Next.js production build completed successfully and generated all 151 static pages. The Android Expo export was attempted but Windows denied execution of the bundled Hermes compiler, so this working tree has no successful Android export or installable build.
- The separate viewing-pass Flutterwave authorization error was not exercised against a live provider. The viewing action is available to guests; the backend's `FLUTTERWAVE_SECRET_KEY` must be valid in the deployed Convex environment for Flutterwave to authorize checkout.
- This is source and unit-test evidence only. No authenticated browser session, provider sandbox checkout, production data migration or installed native runtime was used. Independent landlord subscriptions, admin trial extensions/exemptions, outbound notification channels and configurable listing visibility grace remain open.

See [`SUBSCRIPTION_ARCHITECTURE.md`](./SUBSCRIPTION_ARCHITECTURE.md),
[`SUBSCRIPTION_ROLE_MATRIX.md`](./SUBSCRIPTION_ROLE_MATRIX.md),
[`SUBSCRIPTION_ENTITLEMENT_MATRIX.md`](./SUBSCRIPTION_ENTITLEMENT_MATRIX.md),
[`FREE_TRIAL_POLICY.md`](./FREE_TRIAL_POLICY.md),
[`SUBSCRIPTION_PAYWALL_TEST_REPORT.md`](./SUBSCRIPTION_PAYWALL_TEST_REPORT.md),
[`SUBSCRIPTION_MIGRATION_PLAN.md`](./SUBSCRIPTION_MIGRATION_PLAN.md) and
[`FINANCIAL_AUDIT.md`](./FINANCIAL_AUDIT.md).
