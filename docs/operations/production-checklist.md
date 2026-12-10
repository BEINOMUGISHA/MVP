# The production checklist

What has to be true before WEB INFO-NET is released into the world.

The list is in the order the work happens. Sections 1 to 5 are gates: if one
of them fails, the release does not go out. Section 6 is the sign-off: the
fifteen acceptance tests, each one with the evidence that settles it.

**The rule.** A box is only ticked when the evidence named beside it exists
and has been seen. "It works on my machine" is not evidence, and neither is
"the tests pass" for a test that does not exist.

---

## 1. The code gates

| #   | Check                      | Command                     | Passes when                  |
| --- | -------------------------- | --------------------------- | ---------------------------- |
| 1   | TypeScript                 | `pnpm run typecheck`        | Every package, no errors     |
| 2   | Linting                    | `pnpm run lint`             | No errors                    |
| 3   | Formatting                 | `pnpm run format:check`     | No differences               |
| 4   | Unit and integration tests | `pnpm run test`             | All pass                     |
| 5   | Build                      | `pnpm run build`            | Every package builds         |
| 6   | Browser tests              | `pnpm run test:e2e`         | All pass, on both viewports  |
| 7   | Performance budgets        | `pnpm run test:performance` | Every page inside its budget |

**What the numbers were at the last run.** 855 tests in 167 suites, 0
failures. The browser suite covers the public search, the public photographs,
the phone layouts and the performance budgets.

**The performance budget is measured on its own.** `pnpm run test:performance`
runs the performance spec by itself, one worker at a time, because a budget
measured while other browser tests are competing for the same four cores is a
measurement of the laptop rather than of the site. The spec also warms the
photographs before it measures them: Next.js resizes an image the first time it
is asked for it, that work is paid once per photograph rather than once per
visitor, and measuring the cold resize turns the budget into a measurement of
how fast the machine can decode an image.

`pnpm run test:e2e` runs the functional tests on both viewports, and does not
include the performance spec. The two are separate gates, and both have to
pass.

**The security gate.** Before the release goes out, the security review
checklist in `docs/security/review-checklist.md` is completed. A release that
introduces a critical or high finding does not ship. That is not a judgement
call — it is the rule.

---

## 2. The backend — Convex

| #   | Check                                  | How                                              | Passes when                           |
| --- | -------------------------------------- | ------------------------------------------------ | ------------------------------------- |
| 8   | The environment is on the deployment   | `npx convex env list --prod --names-only`        | Every name in the template is there   |
| 9   | No secret is a public variable         | Read the two templates                           | No `NEXT_PUBLIC_` name holds a secret |
| 10  | The functions are deployed             | `npx convex deploy`                              | It prints the production URL          |
| 11  | The functions typecheck                | The output of the deploy                         | No type errors                        |
| 12  | The seed token is set and working      | `SEED_TOKEN=<token> pnpm seed:convex`            | It writes the data                    |
| 13  | The seed refuses a wrong token         | `pnpm seed:convex` with a wrong token            | It is refused                         |
| 14  | The backend answers                    | `npx convex run properties:getPublicStats '{}'`  | It answers with counts                |
| 15  | The payment mode is what was intended  | `npx convex env get PAYMENT_GATEWAY_MODE --prod` | `auto` for the first release          |
| 16  | The environment does not print secrets | `npx convex env list --prod`                     | The values are not printed            |

---

## 3. The website — Vercel

| #   | Check                                          | How                                                  | Passes when                             |
| --- | ---------------------------------------------- | ---------------------------------------------------- | --------------------------------------- |
| 17  | The project builds                             | The Vercel build log                                 | The build succeeds                      |
| 17a | The Root Directory is right                    | Vercel → Settings → General                          | `apps/web`                              |
| 18  | The workspace packages are built too           | The build log                                        | The shared packages compile first       |
| 19  | `NEXT_PUBLIC_CONVEX_URL` is the production one | Vercel → Settings → Environment Variables            | It matches the URL the deploy printed   |
| 20  | `NEXT_PUBLIC_APP_URL` is the real address      | The same                                             | `https://webinfo-net.ug`                |
| 21  | The domain resolves                            | `curl https://webinfo-net.ug/api/health`             | It answers                              |
| 22  | The certificate is valid                       | `curl -vI https://webinfo-net.ug`                    | No certificate warning                  |
| 23  | `www` redirects to the bare domain             | `curl -I https://www.webinfo-net.ug`                 | It redirects                            |
| 24  | The health endpoint answers                    | `curl https://webinfo-net.ug/api/health`             | `status: ok`, `backend.reachable: true` |
| 25  | The cron secret is set                         | Vercel → Settings → Environment Variables            | `CRON_SECRET` is present                |
| 25a | The sweep secret is set on both sides          | Vercel and `npx convex env list --prod --names-only` | `SWEEP_SECRET` is on both               |
| 26  | The scheduled sweep runs                       | The Vercel log for `/api/cron/sweeps`                | A 200 at 06:00 UTC                      |
| 27  | The scheduled job refuses a stranger           | `curl https://webinfo-net.ug/api/cron/sweeps`        | A 401                                   |
| 27a | The sweep actually did its work                | The response body of the sweep                       | Every sweep reports `ok: true`          |
| 27b | The backend refuses a sweep without the secret | `npx convex run subscriptions:sweep '{}'`            | It is refused without `cronToken`       |
| 28  | The analytics are arriving                     | Vercel → Analytics                                   | Page views are counted                  |
| 29  | The errors are being reported                  | sentry.io → Issues                                   | The environment tag is `production`     |
| 30  | The source maps are uploaded                   | sentry.io → the issue's stack trace                  | It reads in TypeScript                  |
| 31  | No report carries personal data                | sentry.io → any recent issue                         | No name, email, phone or account number |

---

## 4. The application — Expo and EAS

| #   | Check                                            | How                                            | Passes when                                      |
| --- | ------------------------------------------------ | ---------------------------------------------- | ------------------------------------------------ |
| 32  | The project is linked                            | `eas project:info` in `apps/mobile`            | It names the project                             |
| 33  | The artwork is generated                         | `python tools/generate-app-assets.py`          | It writes five files to `apps/mobile/assets`     |
| 34  | The icon is right at every size                  | The generated `mipmap-*` resources             | Every density is present                         |
| 35  | The Android permissions are right                | `npx expo prebuild --platform android --clean` | Only `INTERNET` and `VIBRATE` survive            |
| 36  | Cleartext traffic is off                         | The same manifest                              | `usesCleartextTraffic="false"`                   |
| 37  | The maps and dialler intents are declared        | The same manifest                              | `google.navigation`, `https` and `tel` are there |
| 38  | The application points at the production backend | `eas env:list --environment production`        | It matches the website's backend                 |
| 39  | The Android build is an app bundle               | The EAS build                                  | The artefact is `.aab`                           |
| 40  | The iOS build is an archive                      | The EAS build                                  | The artefact is `.ipa`                           |
| 41  | The version was incremented                      | The EAS build log                              | `versionCode` and `buildNumber` went up          |
| 42  | The store listing is filled in                   | `apps/mobile/store/`                           | Both checklists are complete                     |
| 43  | The privacy policy is published                  | `curl -I https://webinfo-net.ug/privacy`       | It answers `200` with the policy                 |
| 43a | The terms of service are published               | `curl -I https://webinfo-net.ug/terms`         | It answers `200` with the terms                  |
| 43b | The store copy and the website agree             | `pnpm run test`                                | The legal tests pass                             |

---

## 5. The backup — GitHub Actions

| #   | Check                              | How                                                                                                                            | Passes when                                                                           |
| --- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| 44  | The nightly export runs            | GitHub Actions → the `Backup` workflow                                                                                         | A green run at 02:00 UTC                                                              |
| 45  | The export holds the data          | The run's artifact, and the manifest beside it                                                                                 | Every required table is there, and `users`, `agencies` and `properties` are not empty |
| 46  | The export verifies against itself | `node --experimental-strip-types --import ./tools/register-ts-resolver.mjs tools/backup/verify-backup.ts --archive <the file>` | "The backup is intact"                                                                |
| 47  | The workflow can reach production  | The repository's secrets                                                                                                       | `CONVEX_DEPLOY_KEY` is present                                                        |
| 48  | The workspace builds from nothing  | `pnpm run clean && pnpm run test:build`                                                                                        | All five packages build                                                               |

**The deploy key and the `--deployment` flag do not go together.** The Convex
CLI refuses the pair, because a deploy key already names the deployment. The
backup script leaves the flag out when the key is set, and passes it when
there is no key and the CLI has to be told where to go.

**A backup that has not run is not a backup.** The workflow failed on its first
and only run, before it reached the export at all, and the failure was silent
because nothing watches the run. A green run is the evidence, not the
workflow's existence.

---

## 6. The acceptance tests

The fifteen tests that decide whether this is a product or a deployment. Each
one names where it is settled.

| #   | The test                                         | Settled by                                                                | Result |
| --- | ------------------------------------------------ | ------------------------------------------------------------------------- | ------ |
| 1   | A visitor can search without registration        | `convex/test/search.test.ts`, `e2e/public-browsing.spec.ts`               | ☐      |
| 2   | A visitor can browse property photos for free    | `e2e/public-browsing.spec.ts`, `convex/test/properties.test.ts`           | ☐      |
| 3   | A customer can purchase a viewing pass           | `convex/test/viewingPasses.test.ts`, `convex/test/payments.test.ts`       | ☐      |
| 4   | A verified payment issues credits exactly once   | `convex/test/payments.test.ts`, `convex/test/transactionWorkflow.test.ts` | ☐      |
| 5   | A customer can book multiple eligible properties | `convex/test/viewings.test.ts`                                            | ☐      |
| 6   | A viewing consumes the correct credit            | `convex/test/viewings.test.ts`                                            | ☐      |
| 7   | Eligible cancellations release reserved credits  | `convex/test/viewings.test.ts`                                            | ☐      |
| 8   | Directions are protected                         | `convex/test/mapAccess.test.ts`, `convex/test/viewingJourney.test.ts`     | ☐      |
| 9   | Agents can manage assigned properties            | `convex/test/agencyManagement.test.ts`                                    | ☐      |
| 10  | Landlords can access authorized property records | `convex/test/properties.test.ts`, `convex/test/rentalManagement.test.ts`  | ☐      |
| 11  | Tenants can view their own rental information    | `convex/test/tenantIsolation.test.ts`                                     | ☐      |
| 12  | Agencies cannot access other agencies' data      | `convex/test/tenantIsolation.test.ts`                                     | ☐      |
| 13  | Commissions calculate correctly                  | `convex/test/commissionCalculations.test.ts`                              | ☐      |
| 14  | SaaS subscription restrictions work              | `convex/test/subscriptionEnforcement.test.ts`                             | ☐      |
| 15  | Platform administrators can monitor the system   | `convex/test/platformAdmin.test.ts`                                       | ☐      |

### What each of them actually asserts

1. **A visitor can search without registration.** A search with no session
   returns results, and the browser never asks for an account — not on the
   home page, not on the results page, not on a property page.
2. **A visitor can browse property photos for free.** The gallery opens, the
   photographs can be walked through, the lightbox opens, and no sign-in wall
   appears at any point.
3. **A customer can purchase a viewing pass.** A pass package is bought, the
   credits land on the wallet, and the purchase is recorded as a transaction.
4. **A verified payment issues credits exactly once.** The same payment
   reference, presented twice, issues the credits once. The second attempt
   is refused, and the wallet does not grow.
5. **A customer can book multiple eligible properties.** One pass covers
   several properties, and each booking is a separate record.
6. **A viewing consumes the correct credit.** The right number of credits
   leaves the wallet, and the right entitlement is the one that is charged.
7. **Eligible cancellations release reserved credits.** A cancellation that
   is eligible returns the reserved credit; one that is not, does not.
8. **Directions are protected.** The exact address of a property is not
   public. It is released only to a customer with a confirmed viewing, and a
   paid viewing is confirmed by its payment — the address stays hidden while
   the money is still in flight. A public pin is never the true position.
9. **Agents can manage assigned properties.** An agent manages the
   properties their agency has been given, and not the ones it has not.
10. **Landlords can access authorized property records.** A landlord sees
    the records of the properties they own, and nobody else's.
11. **Tenants can view their own rental information.** A tenant sees their
    own rent, invoices and arrears. Another tenant sees nothing.
12. **Agencies cannot access other agencies' private data.** A member of one
    agency cannot read another agency's records by guessing an identifier,
    by changing a request, or by being signed in. The boundary is enforced
    by the backend.
13. **Commissions calculate correctly.** The commission on a transaction is
    the agreed percentage of the agreed base, with the agreed deductions.
14. **SaaS subscription restrictions work.** A subscription past its period
    is read-only, whether or not a scheduled sweep has run — the access is
    derived from the dates at the moment of the request, not from a stored
    flag.
15. **Platform administrators can monitor the entire system.** Platform staff
    see the queues, the analytics, the agencies and the audit trail — and
    only platform staff do.

---

## 7. The sign-off

| Role        | Name | Date | Signature |
| ----------- | ---- | ---- | --------- |
| Engineering |      |      |           |
| Security    |      |      |           |
| Product     |      |      |           |
| Operations  |      |      |           |

**The release goes out when every box above is ticked and every acceptance
test is marked.** A release that ships with an unticked box is a release
with a known unknown in it, and the people who find it will not be the people
who shipped it.
