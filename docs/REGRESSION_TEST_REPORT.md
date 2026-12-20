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
