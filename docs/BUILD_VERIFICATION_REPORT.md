# Build verification report

**Project:** WEB INFO-NET  
**Audit date:** 19 December 2026  
**Branch and starting commit:** `codex/full-system-audit`, `7651c6a`

## Web and workspace builds

The browser test build was produced with `node tools/e2e/prepare.mjs --serve`.
That script sets `NEXT_PUBLIC_CONVEX_URL` to an empty string for both build and
server runtime, so it serves disclosed sample data and does not attach to the
configured live backend.

- The final Next.js production build compiled successfully and generated 151
  routes/pages.
- `pnpm run test:build` built the five shared packages successfully.
- `pnpm test` completed with 1,066 passing tests across 218 suites.
- `pnpm typecheck` passed all 13 workspace tasks.
- `pnpm lint` passed all 13 workspace tasks with no errors and one warning in
  the mobile tenancy hook dependency list.

## Android JavaScript export

The standard Expo Android export bundled 2,071 modules, then failed while
invoking the installed Windows Hermes compiler: `hermesc.exe` returned
`permission denied`. Expo's supported `--no-bytecode` mode was then used to
verify the JavaScript bundle independently. That export succeeded with one
Android bundle of 4.4 MB and 48 assets. Expo warns that no-bytecode mode is for
debugging; it is not a release artifact and does not establish Hermes startup
or native build behavior.

Android `adb`, Java and Gradle executables were unavailable in the environment.
No APK/AAB, emulator installation, device startup or role workflow was verified.
No EAS cloud build was started. iOS signing/build verification was not run.

## Repository scope

The audit began at baseline commit `822f253`; branch HEAD at audit start was
`7651c6a`. The committed changes from baseline include 25 files. The active
workspace also contained dashboard changes from the preceding UI request;
those were preserved. This audit added responsive fixes, a role-navigation
regression test and evidence documentation. No package manifest, lockfile or
Convex schema change was made by this audit.

The pre-existing untracked `apps/mobile/dist-audit/` directory was preserved.
Generated web build files and the browser crawl snapshot were restored from
their tracked contents after verification.

## 20 December 2026 current-HEAD build checks

- Offline Next.js production build: **passed**, 151 route artifacts generated.
- Workspace TypeScript check: **13/13 passed** before the type-only lint fix;
  Convex production and test typechecks passed after the fix.
- Workspace lint: after changing the `PropertyMediaEntry` object alias to an
  interface, **13/13 tasks passed**, 0 errors and one existing mobile hook
  warning.
- Root test command: **1,071 passed / 219 suites**.
- Browser suite: **697/698 passed**, with the one desktop search timeout
  passing on isolated retry. Public performance: **8/8 passed**.
- Android Expo export: **passed in no-bytecode debug mode** (2,081 modules,
  48 assets, 4.5 MB JavaScript bundle, written to `.tmp`).
- No APK/AAB, emulator install, native cold start or native role workflow was
  verified. `adb`, Java and Gradle remain unavailable.

These current-build checks used current HEAD at `4646aca` and an offline web
backend. The added lint correction changes a TypeScript declaration only; no
database schema or runtime business rule was changed.

## 20 December 2026 subscription working-tree verification

- Root test suite: **1,075 passed**, 0 failed/skipped across 220 suites.
- Convex production/test, web and native typechecks passed.
- Workspace lint: 0 errors and one existing mobile tenancy hook warning.
- Standalone Next.js production build passed, including TypeScript and all 151
  static pages.
- Standard Android Expo export was attempted but failed when Windows denied
  execution of the installed `hermesc.exe`. The source typecheck passed, but
  there is no successful Android export or installable native build for this
  working tree.
- `git diff --check` passed.

These results cover the current subscription changes in the working tree and
do not replace authenticated role, payment-provider, Android-device or iOS
verification. See [`SUBSCRIPTION_PAYWALL_TEST_REPORT.md`](./SUBSCRIPTION_PAYWALL_TEST_REPORT.md).
