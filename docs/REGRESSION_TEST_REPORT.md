# Regression test report

**Project:** WEB INFO-NET  
**Audit date:** 19 December 2026  
**Workspace:** `codex/full-system-audit` at `7651c6af807a0e44c50226512384b23442f23101`

## Automated checks

| Check                             | Command                                     | Result                                                                                                             |
| --------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Package builds used by tests      | `pnpm run test:build`                       | 5/5 packages passed                                                                                                |
| Unit and integration tests        | `pnpm test`                                 | 1,066 passed; 218 suites; 0 failed, skipped or cancelled                                                           |
| TypeScript workspace checks       | `pnpm typecheck`                            | 13/13 tasks passed                                                                                                 |
| ESLint workspace checks           | `pnpm lint`                                 | 13/13 tasks passed; 0 errors and 1 existing warning in `apps/mobile/app/(app)/tenancy.tsx:119`                     |
| Desktop/mobile browser suite      | Playwright, desktop + mobile projects       | 696/698 passed in the full run; the two 320px homepage cases passed after the final correction when rerun directly |
| Responsive and anonymous journeys | Playwright focused run                      | 18/18 passed; final 320px QA retest 2/2 passed                                                                     |
| Public performance suite          | Playwright performance + performance-mobile | 8/8 passed after the final production build                                                                        |
| Translation catalog coverage      | `pnpm run i18n:coverage`                    | 114/114 entries in English, Kiswahili and Luganda; 0/114 in each of six fallback locales                           |

The browser results are combined across the full run and the final targeted
retest. They are not represented as a single all-green run of all 698 cases.
The two full-run failures were the same 320px verified-agency card overflow;
both now pass on the final build.

## Security and authorization regressions

`apps/web/test/platform-navigation.test.ts` and
`convex/test/qa-role-matrix.test.ts` cover the legacy `platform-admin` role's
read-only behavior and restricted web navigation. The root test run includes
these cases. Anonymous route and API checks in the Playwright suite passed;
they verify signed-out behavior and do not replace authenticated, per-role
action testing.

## Formatting and diff checks

The repository-wide `pnpm format:check` run reported 54 files needing
formatting, including files outside this audit and generated mobile audit
output. The entire repository was not rewritten. Changed source and audit
documents are checked separately; see the final verification notes in
[`FINAL_IMPLEMENTATION_AUDIT.md`](./FINAL_IMPLEMENTATION_AUDIT.md).

`git diff --check` identified trailing Markdown whitespace in the role
permission matrix addendum; that line was corrected before the final diff
check.

## Limits

No isolated role accounts, live Convex deployment, provider sandbox journey,
real payment, Android device/emulator or iOS device was used. The test server
served explicitly disclosed development fixtures. Those areas remain
unverified even though the repository test suites pass.

## 20 December 2026 current-HEAD retest

- `pnpm test`: **1,071 passed**, 219 suites, 0 failed/skipped/cancelled.
- `pnpm typecheck`: **13/13 workspace tasks passed** before a type-only lint
  correction; after the correction, `pnpm --filter @webinfo-net/convex
  typecheck` passed both production and test TypeScript projects.
- `pnpm lint`: the first current run found one P3 style error in
  `convex/propertyMedia.ts` (`PropertyMediaEntry` used a type alias). It was
  converted to an interface. The focused Convex lint and the full rerun then
  passed; full lint was 13/13 tasks with 0 errors and the existing warning at
  `apps/mobile/app/(app)/tenancy.tsx:119`.
- Current production web build: succeeded and generated 151 Next.js route
  artifacts.
- Current desktop/mobile-browser E2E: **697/698 passed**. The failing desktop
  search interaction stayed on `/` until the 45-second limit. The mobile
  version passed; an isolated desktop retry passed in 4.8 seconds. No source
  change was made for this non-reproduced full-suite timeout.
- Current public performance suite: **8/8 passed**.
- Current Expo Android JavaScript export: succeeded with `--no-bytecode`,
  bundling 2,081 modules and 48 assets into a 4.5 MB JS bundle under `.tmp`.
  It is not a release artifact and does not establish native startup.
- Expanded current-HEAD route suite: **99/99 passed** in the desktop profile.
  It covers 86 static route cases, linked listing/agency/agent detail routes,
  and selected signed-out privacy checks. Its result is separate from the
  697/698 full browser-suite result above.

The browser build was disconnected from Convex and used local disclosed sample
fixtures. No authenticated role test, payment-provider transaction, production
write, deployment or native device test was performed. The browser crawl's
generated `docs/QA/.crawl.json` was restored to its pre-run repository version.
