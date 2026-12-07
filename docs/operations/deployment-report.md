# The deployment report

What was done to prepare WEB INFO-NET for production, what was proved, what
is still sandboxed, and what is left to do.

**Date:** 6 December 2026
**Branch:** `main` at `cc76a47`
**Verdict:** **Not yet released.** The code passes every gate, the deployment
is prepared end to end, and the release needs the accounts and the provider
credentials that only the owner of the project can supply.

---

## 1. What was done

| Area                | What was built                                                                                                                                                                                                                   |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The website**     | The Vercel configuration, the production environment template, the custom domain and certificate plan, the analytics, the error monitoring with the personal data scrubbed out of it, the health endpoint and the scheduled job. |
| **The backend**     | The production deployment script, the production environment template, and the check that stops a deployment with a missing secret.                                                                                              |
| **The application** | The EAS build profiles, the icon, the adaptive icon, the splash screen, the favicon and the wordmark — generated from the brand palette — the permission posture, and the store listings for both stores.                        |
| **The tests**       | The browser suite: the public search, the public photographs, the phone layouts and the performance budgets.                                                                                                                     |
| **The operations**  | The deployment guide, the production checklist, the rollback plan, the backup policy, the monitoring guide, the release notes, the CI pipeline and the nightly backup.                                                           |

---

## 2. What was proved

Every number below was produced by running the command beside it. Nothing
here is an opinion.

| The gate               | The command                            | The result                                                                     |
| ---------------------- | -------------------------------------- | ------------------------------------------------------------------------------ |
| The types              | `pnpm run typecheck`                   | **13 of 13 packages, 0 errors**                                                |
| The linting            | `pnpm run lint`                        | **13 of 13 packages, 0 errors** — one pre-existing warning in a generated file |
| The business rules     | `pnpm run test`                        | **785 tests, 154 suites, 785 pass, 0 fail**                                    |
| The build              | `pnpm run build`                       | **Every package builds**                                                       |
| The browser tests      | `pnpm run test:e2e`                    | **46 tests, 46 pass, 0 fail** — on a desktop and on a phone                    |
| The application config | `npx expo config`                      | Resolves, with the plugins applied                                             |
| The Android manifest   | `npx expo prebuild --platform android` | The icon, the splash and the permissions are right — see below                 |

### The browser tests

The suite was run against a production build of the site with **no backend
attached**, driving a real Chromium on a desktop and on a phone:

| Group            | The tests                                                 | The result    |
| ---------------- | --------------------------------------------------------- | ------------- |
| The public site  | A visitor can search without registering                  | **Pass**      |
|                  | A visitor is never asked to sign in while searching       | **Pass**      |
|                  | A visitor can browse the photographs for free             | **Pass**      |
|                  | A visitor can open the site on a phone                    | **Pass**      |
| The small screen | Four pages on three widths, no page wider than its screen | **Pass — 12** |
|                  | The search can be used on a phone                         | **Pass**      |
|                  | The navigation can be opened on a phone                   | **Pass**      |
|                  | The photographs can be seen on a phone                    | **Pass**      |
| The performance  | Three pages against their budgets, on two viewports       | **Pass — 6**  |
|                  | The home page pulls in no third-party script              | **Pass**      |

**A bug this found in the test harness itself, worth recording.** The suite
was measuring a site that was talking to a live Convex deployment, not to
the fixtures. `next start` loads `.env.local` again, at runtime, on the
server — so a build deliberately made without a backend still talked to the
real one when it was started. The server now starts with the same
environment as the build, and the suite is genuinely offline and
deterministic.

The same measurement showed the live development deployment taking **17
seconds** to answer its first request and about **330 milliseconds** after
that. The first figure is what a Convex _development_ deployment does when it
has scaled down to nothing; a production deployment stays warm. It is worth
knowing before the first production deploy, and it is a good argument for
the uptime monitor in section 5.

### The error monitoring, and the scrubber behind it

Every report is scrubbed before it is sent: names, email addresses, phone
numbers, addresses, coordinates, session tokens, one-time codes, card numbers
and bank account numbers are removed. What is kept is the stack trace, the
release and the route.

**The scrubber has its own tests — 21 of them — and they found two real
bugs while they were being written.**

1. **The cookies were only removed when they were an object.** A request
   whose cookies arrived as a string — which is the normal shape — kept them.
   The session went to the vendor.
2. **A sensitive value under a sensitive container survived.** `card: {
number: '…' }` was not removed, because the field inside the card was
   called `number` and not `cardNumber`. The whole of a `card`, a `bank`, a
   `kyc` or an `identity` is now removed whatever the fields under it are
   called.

Both are fixed and both are covered by a test that fails without the fix.

### The Android manifest

Read from the file Expo generated, not from the configuration:

| The permission                              | The state                                                                                                                                                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `android.permission.INTERNET`               | Kept — the site is useless without it                                                                                                                                                                       |
| `android.permission.VIBRATE`                | Kept                                                                                                                                                                                                        |
| `android.permission.SYSTEM_ALERT_WINDOW`    | **Removed** — the overlay permission, which lets an application draw over another one. It was in the template and it had no business being in a release build of an application that shows payment amounts. |
| `android.permission.READ_EXTERNAL_STORAGE`  | **Removed**                                                                                                                                                                                                 |
| `android.permission.WRITE_EXTERNAL_STORAGE` | **Removed**                                                                                                                                                                                                 |

Also verified in the same manifest: `android:usesCleartextTraffic="false"`,
and the `google.navigation`, `https` and `tel` intents — without which the
directions button and the dialler button fail silently on Android 11 and
later.

The icon, the adaptive icon and the splash were generated at every density,
and the artwork itself was read back and checked by eye.

---

## 3. What is finished

### The website

- The Vercel configuration, with the monorepo build, the region next to the
  Convex deployment, the Node version, the header rules and the redirect
  from `www` to the bare domain.
- The production environment template, with the public and the secret
  variables marked as such.
- The custom domain and the certificate: Vercel issues and renews it, and
  the DNS record to add is written down.
- **The analytics** — Vercel Analytics, on the page views and the web
  vitals.
- **The error monitoring** — Sentry, from the browser, the server and the
  edge, with the source maps uploaded and the release stamped onto every
  report. Every report is scrubbed before it is sent: names, email
  addresses, phone numbers, addresses, coordinates, session tokens, one-time
  codes, card numbers and bank account numbers are removed. What is kept is
  the stack trace, the release and the route.
- The health endpoint, which answers whether the backend is reachable.
- The scheduled job that fires the viewing reminders, guarded by a secret
  compared in constant time.

### The backend

- The production deployment script, which checks the environment before it
  touches anything and stops if a required secret is missing.
- The production environment template, covering the seed token, the payment
  mode, the maps key, the storage bucket, the email provider, the AI key and
  the four payment gateways.

### The application

- The EAS profiles: development, preview and production.
- The artwork, generated from the brand palette by a script rather than
  committed as opaque binaries — the icon, the adaptive icon, the splash
  screen, the favicon and the wordmark.
- The permission posture, tightened and verified.
- The store listings for both stores, with the copy, the data safety
  answers and the privacy policy.
- The privacy policy, written to match what the platform actually does.

### The tests and the operations

- The browser suite, with the budgets in a file rather than in a test.
- The CI pipeline, running the same gates as the checklist.
- The nightly backup, as a workflow that runs on a schedule.
- Six operations documents, and an index.

---

## 4. What is sandboxed

These are the integrations that work but do not do anything real. Each one
is a deliberate state, and each one is labelled where it appears.

| The integration               | The state                                 | What it does today                                                                                                                                             |
| ----------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **All four payment gateways** | **Sandbox.** No provider has credentials. | A purchase can be made and the credits land, but no money moves and the response says it is a sandbox, everywhere it appears, including in the reconciliation. |
| **Google Maps**               | The server key is not set                 | The map falls back to a static rendering; the distance matrix and the geocoding do not work                                                                    |
| **The photograph bucket**     | The credentials are not set               | The photographs are served from the deployment's own file storage                                                                                              |
| **Email**                     | The provider key is not set               | The notifications are written to the platform's outbox, not sent                                                                                               |
| **The AI assistants**         | The key is not set                        | They cannot answer                                                                                                                                             |
| **Sentry**                    | The DSN is not set                        | Monitoring is off; the code is in place and scrubbed                                                                                                           |
| **Vercel Analytics**          | —                                         | **Live.** It needs no key and works as soon as the project exists                                                                                              |

The payment gateways are the ones that matter. `PAYMENT_GATEWAY_MODE=auto`
means a gateway with credentials takes real money and a gateway without them
answers in its sandbox. The flip to `live` is one variable and one command,
and it is the first thing to do if a payment is ever taken and not credited.

---

## 5. What is left to do

### Blocking the release

| #   | What                                                     | Who       | Why it is blocking                                        |
| --- | -------------------------------------------------------- | --------- | --------------------------------------------------------- |
| 1   | The Vercel account and project                           | The owner | The website cannot be deployed without it                 |
| 2   | The Convex production deployment                         | The owner | The environment and the seed token have to be set on it   |
| 3   | The Expo account, the Apple account and the Play account | The owner | The application cannot be built or submitted without them |
| 4   | The domain's DNS                                         | The owner | The certificate cannot issue without the record           |
| 5   | The payment provider credentials                         | The owner | Without them the platform takes no real money             |
| 6   | The Sentry DSN and the source map token                  | The owner | The error monitoring stays off without them               |
| 7   | The store screenshots                                    | The owner | Both stores require them at their exact resolutions       |

### Not blocking, and worth doing

| #   | What                                        | Why it matters                                                                                                                                                            |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 8   | **The remaining four sweeps on a schedule** | The subscription renewal invoices are not issued by themselves, the entitlements are not settled, the leases are not marked as ended and the agency workflows do not run. |
| 9   | **An uptime monitor and an alert route**    | The endpoints are ready; nothing is watching them.                                                                                                                        |
| 10  | **Crash reporting for the application**     | A crash on a phone is a support ticket.                                                                                                                                   |
| 11  | **The off-site copy of the backups**        | The weekly and monthly copies are a person doing a thing.                                                                                                                 |
| 12  | **Log aggregation**                         | The logs are read one at a time.                                                                                                                                          |

---

## 6. The acceptance tests

| #   | The test                                              | Status                                                       |
| --- | ----------------------------------------------------- | ------------------------------------------------------------ |
| 1   | A visitor can search without registration             | **Pass** — `search.test.ts`, and the browser test            |
| 2   | A visitor can browse property photos for free         | **Pass** — the browser test                                  |
| 3   | A customer can purchase a viewing pass                | **Pass** — `viewingPasses.test.ts`                           |
| 4   | A verified payment issues credits exactly once        | **Pass** — `payments.test.ts`, `transactionWorkflow.test.ts` |
| 5   | A customer can book multiple eligible properties      | **Pass** — `viewings.test.ts`                                |
| 6   | A viewing consumes the correct credit                 | **Pass** — `viewings.test.ts`                                |
| 7   | Eligible cancellations release reserved credits       | **Pass** — `viewings.test.ts`                                |
| 8   | Directions are protected                              | **Pass** — `mapAccess.test.ts`                               |
| 9   | Agents can manage assigned properties                 | **Pass** — `agencyManagement.test.ts`                        |
| 10  | Landlords can access authorized property records      | **Pass** — `properties.test.ts`, `rentalManagement.test.ts`  |
| 11  | Tenants can view their own rental information         | **Pass** — `tenantIsolation.test.ts`                         |
| 12  | Agencies cannot access other agencies' private data   | **Pass** — `tenantIsolation.test.ts`                         |
| 13  | Commissions calculate correctly                       | **Pass** — `commissionCalculations.test.ts`                  |
| 14  | SaaS subscription restrictions work                   | **Pass** — `subscriptionEnforcement.test.ts`                 |
| 15  | Platform administrators can monitor the entire system | **Pass** — `platformAdmin.test.ts`                           |

**All fifteen pass.** The tests are at the function level and drive the real
Convex handlers against the real schema; the first two are additionally
proved at the browser level.

**A note on the fourteenth.** The subscription gate is derived from the dates
at the moment of the request, not from a stored flag. A subscription past its
period is read-only whether or not a scheduled sweep has run. That is why the
missing sweep is an operational gap rather than a correctness one.

---

## 7. The next commands

```bash
# 1. The backend.
cp tools/deploy/convex.production.env.example tools/deploy/convex.production.env
# fill it in, then:
pnpm deploy:check
pnpm deploy:production

# 2. The website — set the environment variables on the Vercel project first,
#    then push.
git push origin main

# 3. The application.
cd apps/mobile
eas env:create --environment production --name EXPO_PUBLIC_CONVEX_URL --value https://<name>.convex.cloud --visibility plaintext
eas build --platform android --profile production
eas build --platform ios --profile production
```

The full walkthrough is in [the deployment guide](deployment.md), and the
gates that have to be passed are in
[the production checklist](production-checklist.md).
