# Deployment

How WEB INFO-NET is put into production: the backend, the website and the
mobile application, in that order, and why that order.

---

## 0. The shape of the deployment

There are three things to deploy, and they are not the same thing.

| Part            | Where it runs     | How it is deployed          | How long it takes   |
| --------------- | ----------------- | --------------------------- | ------------------- |
| The backend     | Convex            | `npx convex deploy`         | ~2 minutes          |
| The website     | Vercel            | Push to `main`              | ~4 minutes          |
| The application | Expo, through EAS | `eas build`, then the store | 10 minutes to hours |

**The order matters.** The backend is deployed first, because the website
reads the backend's address at build time. If the website is deployed first it
is built against the wrong backend, and the wrong backend is the kind of
mistake that is not obvious until a customer signs in.

The application is built last, because the build has to point at the backend
that is already live.

---

## 1. What is needed before you start

### Accounts

| Account | For                     | Where it is made          |
| ------- | ----------------------- | ------------------------- |
| Convex  | The backend             | `npx convex login`        |
| Vercel  | The website             | dashboard.vercel.com      |
| Expo    | The application         | expo.dev, via `eas login` |
| Apple   | The iOS application     | developer.apple.com       |
| Google  | The Android application | play.google.com           |
| Sentry  | The error monitoring    | sentry.io                 |

### The keys

| Key                             | Belongs to            | Where it comes from                |
| ------------------------------- | --------------------- | ---------------------------------- |
| `SEED_TOKEN`                    | Convex                | `openssl rand -hex 32`             |
| `SWEEP_SECRET`                  | Convex **and** Vercel | `openssl rand -hex 32`             |
| `CRON_SECRET`                   | Vercel                | `openssl rand -base64 32`          |
| `EMAIL_API_KEY` / `EMAIL_FROM`  | Convex                | Resend API key and verified sender |
| `NEXT_PUBLIC_APP_URL`           | Convex                | `https://webinfo-net.ug`           |
| Provider collection keys        | Convex                | Each provider's dashboard          |
| `SENTRY_DSN`                    | Vercel                | sentry.io → Settings → Client Keys |
| `SENTRY_ORG` / `SENTRY_PROJECT` | Vercel                | sentry.io                          |
| `SENTRY_AUTH_TOKEN`             | Vercel                | sentry.io → Auth Tokens            |

The templates that list every variable are
`tools/deploy/convex.production.env.example` for the backend and
`apps/web/.env.production.example` for the website. Fill them in, and do not
put the result in the repository.

---

## 2. The backend — Convex

### 2.1 Set the environment on the deployment

The environment lives on the deployment, not in the repository and not in the
application. Copy the template, fill it in, and push it:

```bash
cp tools/deploy/convex.production.env.example tools/deploy/convex.production.env
# fill it in
npx convex env set --from-file tools/deploy/convex.production.env --prod
npx convex env list --prod --names-only
```

The second command prints the names only, never the values. That is the
command to run when you want to check the environment without printing
secrets into a terminal that is being shared.

### 2.2 Deploy the functions

```bash
npx convex deploy
```

`convex deploy` targets the project's **default production deployment** unless
`CONVEX_DEPLOY_KEY` is set, in which case it targets the deployment that key
belongs to — which is how it is done in a pipeline. It typechecks the
functions, regenerates `convex/_generated`, bundles them and pushes them.

**Read the output.** It prints the production URL. That URL is the one thing
that must be copied into the website's environment.

### 2.3 Seed the deployment

An empty marketplace has nothing to show. The seed writes the demonstration
data — the agencies, the agents, the properties, the landlords and the
leases — through the one mutation that is allowed to write them:

```bash
SEED_TOKEN=<the same token that is on the deployment> pnpm seed:convex
```

The token is checked against the deployment's own `SEED_TOKEN`. A seed call
with the wrong token is refused, so an accidental run cannot rewrite the
database.

Add `--replace` to clear what is there first. On a deployment that has real
customers, **do not** use `--replace`.

> **The seed is a demo tool, not a migration.** `pnpm seed:convex` writes the
> demonstration marketplace, and `--replace` deletes the users, agents,
> listings and media it owns before doing so. Run it on a fresh deployment or
> a development one. Never run it against a database that holds real
> customers.
>
> The deployment script `tools/deploy/production.mjs` therefore does **not**
> seed unless `--seed` is given, and the runbook below leaves it out. A
> deployment that quietly writes a thousand invented properties into a live
> database is a worse accident than a database with nothing in it.

### 2.4 Check it

```bash
npx convex run properties:getPublicStats '{}'
```

It should answer with the counts. It should not answer with an error.

---

## 3. The website — Vercel

### 3.1 Create the project

1. Import the repository from the Vercel dashboard.
2. Set **Root Directory** to **`apps/web`**. The repository is a workspace and
   the website is one package inside it; Vercel reads the `vercel.json` from
   the Root Directory, and the website's `next.config.ts` has to be where
   Vercel looks for it.
3. Leave **Framework Preset** on **Next.js**. The `vercel.json` in
   `apps/web` supplies the rest.

The `apps/web/vercel.json` says what to do:

```json
{
  "installCommand": "pnpm install --frozen-lockfile",
  "buildCommand": "pnpm --filter @webinfo-net/web... build",
  "outputDirectory": ".next",
  "regions": ["iad1"]
}
```

The `...` after the package name matters: it builds the workspace packages
the website depends on as well as the website itself. Without it the build
succeeds and the site then fails at runtime, because the shared types were
never compiled.

The Node.js version is not one of these keys. Vercel's published schema sets
`additionalProperties: false`, so a `vercel.json` carrying a key the schema
does not know — `"node": { "version": "22.x" }`, for instance — is refused and
the deployment fails with "Deployment failed" before the build starts. The
version is pinned where Vercel reads it instead, in the `engines` field of
`apps/web/package.json`.

Both commands work wherever they are run from, because pnpm finds the
workspace by walking up from the directory it is in. The install pulls the
whole workspace; the build compiles the packages the website needs and then
the website.

`iad1` is the region closest to the Convex deployment, which is where the
platform's data lives.

**If Vercel cannot find the framework**, the Root Directory is the thing to
change — not the build command. Set it to the repository root, move the
`vercel.json` to the root of the repository and change `outputDirectory` to
`apps/web/.next`. Nothing else changes.

### 3.2 Set the environment

Every variable in `apps/web/.env.production.example`, on the Vercel project.

The two that matter most:

| Variable                 | Why                                                            |
| ------------------------ | -------------------------------------------------------------- |
| `NEXT_PUBLIC_CONVEX_URL` | The backend the site talks to. Wrong here means a broken site. |
| `NEXT_PUBLIC_APP_URL`    | The canonical address, used in the emails and the sitemap.     |

`NEXT_PUBLIC_*` variables are compiled into the browser bundle. Only public
values may carry that prefix. **A secret behind a `NEXT_PUBLIC_` name is a
secret that has been published.**

Set `CRON_SECRET` — the scheduled sweep refuses to run without it, and a
missing secret is better than a guessable one.

Set `SWEEP_SECRET` — the **same value** on the Convex deployment and on the
Vercel project. The website proves to the backend that the caller is the
scheduled job by forwarding it; it is a server-side value and never reaches
the browser. A deployment with no `SWEEP_SECRET` cannot be swept at all.

### 3.3 The custom domain and the certificate

Until the domain resolves, the site answers on the project's own `vercel.app`
address, and that is the address `NEXT_PUBLIC_APP_URL` should carry. Change it
to `https://webinfo-net.ug` in the project's environment variables once the
records below are in place and the certificate has been issued — the canonical
URLs, the sitemap and the share links are all built from it.

1. Add `webinfo-net.ug` to the project's **Domains** section.
2. Vercel prints the records to add. For a zone on Cloudflare, a DNS record
   with proxying **off** is what is wanted, or the certificate will not issue.
3. Wait for the certificate. Vercel issues and renews it on its own; there
   is nothing to renew by hand, and nothing to install.

**SSL.** The certificate covers `webinfo-net.ug` and `www.webinfo-net.ug`. The
`vercel.json` redirects everything on `www` to the bare domain, so there is
one address, not two, and the cookies do not have to care.

The certificate is issued automatically and renewed automatically. The thing
that breaks it is a DNS record that is proxied, or a domain whose nameserver
points somewhere else.

### 3.4 The analytics and the error monitoring

**Vercel Analytics** is on by being imported. The `<Analytics />` component
in the root layout reports page views and the web vitals. It needs no
configuration and no key. If the project has Analytics switched off in its
settings, the component renders nothing and costs nothing.

**Sentry** needs the DSN and the source map credentials:

| Variable                        | Why                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `SENTRY_DSN`                    | Where the reports go.                                                          |
| `NEXT_PUBLIC_SENTRY_DSN`        | The same, for reports from the browser.                                        |
| `SENTRY_ORG` / `SENTRY_PROJECT` | Which project the source maps go to.                                           |
| `SENTRY_AUTH_TOKEN`             | The token that allows the upload.                                              |
| `SENTRY_ENVIRONMENT`            | `production` — it is how a production report is told apart from a preview one. |

Every report is scrubbed before it is sent: names, email addresses, phone
numbers, addresses, coordinates, session tokens, one-time codes, card numbers
and bank account numbers are removed. What is kept is the stack trace, the
release and the route. The scrubbing lives in
`apps/web/src/lib/monitoring/scrub.ts` and is applied by `beforeSend` and
`beforeSendSpan`.

### 3.5 The scheduled sweep

`vercel.json` declares one cron:

```json
"crons": [{ "path": "/api/cron/sweeps", "schedule": "0 6 * * *" }]
```

It calls the route once a day at 06:00 UTC — 09:00 in Kampala. The route checks
`Authorization: Bearer <CRON_SECRET>`, and Vercel sends that header
automatically when `CRON_SECRET` is set on the project.

The route runs six sweeps, and each one is safe to run as often as one likes —
a reminder that has already fired is not fired twice, a subscription that is
already invoiced is not invoiced again, a lease that is already expired is not
expired again:

| Sweep            | What it does                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| `reminders`      | Tells a customer about a viewing an hour beforehand and the evening before.        |
| `unpaidViewings` | Gives back the slots held by a payment that never settled.                         |
| `subscriptions`  | Notices a lapsed subscription, applies a plan change, invoices the next period.    |
| `entitlements`   | Settles the viewing passes that have run out of time, and withdraws their credits. |
| `leases`         | Marks the leases that have ended as ended, and tells the tenant.                   |
| `workflows`      | Runs the reminders and follow-ups an agency asked the platform to send.            |

One sweep failing does not stop the others: a broken lease expiry must not
stop the customers from being reminded about their viewings. Each outcome is
reported separately in the response body, and the status code is 500 only if
something failed.

**The backend needs its own secret.** The Convex functions do the real work,
and they have to know that the caller is the scheduled job rather than a
stranger. `SWEEP_SECRET` is set on the Convex deployment and on the Vercel
project, under the same name and with the same value; the website forwards it
to the backend and never to the browser. A deployment with no `SWEEP_SECRET`
cannot be swept, and the route reports 503 rather than running something
half-configured.

The old path `/api/cron/reminders` still answers, and it runs the same sweep.
It exists for one release cycle so that a deployment which still has the old
schedule configured keeps working.

**A note on plans.** The schedule is daily because the project runs on a Hobby
plan, and Vercel refuses to deploy a cron that fires more than once a day on
Hobby — the deployment fails outright with "Hobby accounts are limited to
daily cron jobs" rather than clamping the schedule. The reminders still go
out; they are just once a day rather than four times an hour. Move the
schedule back to `*/15 * * * *` when the project is moved to a plan that
allows it.

**What a daily sweep costs.** A viewing that was paid for but never settled
holds the agent's time for half an hour before the payment is given up on —
but the slot is only given back at the next sweep, which on a daily schedule
is up to a day later. On a plan that allows a tighter schedule, move the
`unpaidViewings` sweep onto it.

**Scale.** The entitlement and lease sweeps read the whole table in one pass,
which is right for the platform as it is today and will need paging when the
number of passes and leases reaches the tens of thousands. The sweep is
idempotent, so paging it later is a change to how much it reads at a time, not
to what it does.

### 3.6 Check it

```bash
curl https://webinfo-net.ug/api/health
```

It answers with the release and whether the backend is reachable. A
`degraded` answer means the site is up and the backend is not — which is the
first thing to look at.

---

## 4. The application — Expo and EAS

### 4.1 Link the project

```bash
cd apps/mobile
eas login
eas init
```

The project id goes into `apps/mobile/app.json` under `extra.eas.projectId`,
or into `eas.json`.

### 4.2 Set the environment

The application's environment is set on EAS, not in a file:

```bash
eas env:create --environment production --name EXPO_PUBLIC_CONVEX_URL --value https://<name>.convex.cloud --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_APP_URL --value https://webinfo-net.ug --visibility plaintext
```

`EXPO_PUBLIC_CONVEX_URL` is the same URL the website uses. The two must
agree, or the website and the application will be looking at different
marketplaces.

### 4.3 The artwork

The icon, the adaptive icon, the splash screen and the favicon are generated
from the brand palette rather than committed as opaque binaries:

```bash
python tools/generate-app-assets.py
```

It writes into `apps/mobile/assets`. The output is deterministic — the same
palette always produces the same bytes — so the artwork can be regenerated
and reviewed in a diff.

### 4.4 Build

```bash
cd apps/mobile
eas build --platform android --profile production
eas build --platform ios --profile production
```

The `production` profile in `eas.json` builds an Android app bundle (the
format Play Store requires) and an iOS archive, both with the version
incremented automatically.

Both builds need credentials:

| Platform | What it needs                                             |
| -------- | --------------------------------------------------------- |
| Android  | A keystore, uploaded to EAS (`eas credentials`)           |
| iOS      | An Apple Developer account and a distribution certificate |

**A note on the iOS build from Windows.** The iOS native project cannot be
generated on Windows — `expo prebuild` refuses, because the project has to be
written on macOS or Linux. This does not block the build: EAS generates the
iOS project on its own Linux builder. What it does mean is that the iOS
project cannot be generated or compiled locally on a Windows machine.

### 4.5 Check the manifest before the build

The Android permissions are decided at build time, and it is worth looking at
them before a build is signed and uploaded:

```bash
cd apps/mobile
npx expo prebuild --platform android --clean
Select-String -Path android/app/src/main/AndroidManifest.xml -Pattern 'uses-permission'
```

The permissions that should be there: `INTERNET` and `VIBRATE`. The ones
that should appear with `tools:node="remove"` are `SYSTEM_ALERT_WINDOW`,
`READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE` — they are removed when
the manifest is merged.

### 4.6 Submit

```bash
eas submit --platform android --profile production
eas submit --platform ios --profile production
```

Then the listing itself: the copy, the screenshots and the privacy answers
are in `apps/mobile/store/`. See `android-play.md` and `ios-app-store.md`,
which end with the checklist of what has to be filled in by hand.

**The legal pages have to be live before the listing is submitted.** Both
stores check that the privacy policy address answers with the policy, and
reject the listing when it does not. The platform publishes both documents:

| Address                          | The document         |
| -------------------------------- | -------------------- |
| `https://webinfo-net.ug/privacy` | The privacy policy   |
| `https://webinfo-net.ug/terms`   | The terms of service |

The copy that the website publishes lives in `apps/web/src/content/legal.ts`,
and the store carries its own copy in `apps/mobile/store/`. A test
(`apps/web/test/legal.test.ts`) checks that the two carry the same sections
and the same date, and that every address the store listing names is a route
the website really serves — so a page that moves cannot quietly break a
submission.

---

## 5. The whole thing, in order

```bash
# 1. The backend.
npx convex env set --from-file tools/deploy/convex.production.env --prod
npx convex deploy
npx convex run properties:getPublicStats '{}'

# The demonstration data is NOT seeded here. On a fresh deployment, and only
# on a fresh one, seed it on purpose:
#   SEED_TOKEN=<token> pnpm seed:convex

# 2. The website. The environment variables must be set on the Vercel
#    project first — the build reads NEXT_PUBLIC_CONVEX_URL from them.
git push origin main

# 3. The application.
cd apps/mobile
eas env:create --environment production --name EXPO_PUBLIC_CONVEX_URL --value https://<name>.convex.cloud --visibility plaintext
eas build --platform android --profile production
eas build --platform ios --profile production
```

---

## 6. After every deployment

| Check                         | How                                      | Expected                             |
| ----------------------------- | ---------------------------------------- | ------------------------------------ |
| The site answers              | `curl https://webinfo-net.ug/api/health` | `status: ok`                         |
| The backend is reachable      | The same call                            | `backend.reachable: true`            |
| The search works              | Open the site and search                 | Results, no sign-in                  |
| The photographs open          | Open a property                          | The gallery, no sign-in              |
| The errors are being reported | sentry.io → Issues                       | New issues carry the release tag     |
| The analytics are arriving    | Vercel → Analytics                       | Page views                           |
| The reminders are firing      | The Vercel log for `/api/cron/sweeps`    | A 200 at 06:00 UTC, every sweep `ok` |

The full list, with the fifteen acceptance tests, is in
[the production checklist](production-checklist.md).

---

## 7. When something goes wrong

- [The rollback plan](rollback.md) — how to undo a release, and how fast.
- [The monitoring guide](monitoring.md) — what is watched, and what to do.
- [The backup policy](backup-policy.md) — how the data is protected.
- [The troubleshooting guide](../development/troubleshooting.md).
