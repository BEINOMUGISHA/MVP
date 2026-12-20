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
