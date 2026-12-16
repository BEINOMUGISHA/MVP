# Environment

Every variable the platform reads, what it is for, and whether it is safe to
put in a browser bundle.

The authoritative list — with the reasoning behind each one — is the root
[`.env.example`](../.env.example). This document says which are required, which
are optional, which are safe to expose, and which ones the example file is
still missing.

---

## The rule that matters

> Anything prefixed with `NEXT_PUBLIC_` or `EXPO_PUBLIC_` is shipped to the
> client bundle and must only ever contain public values.

A `NEXT_PUBLIC_` variable is readable by anyone who opens the developer tools.
The deployment URL, the public map key and the Sentry DSN are public by
design. A secret behind that prefix is a secret that has been published.

The backend variables — everything with no prefix, plus every
`NEXT_PUBLIC_`-looking name that the backend reads — live in the Convex
deployment's environment, not in the repository:

```
npx convex env set NAME value
npx convex env set NAME value --prod
```

The repository's `.env.local` files are gitignored (`.env.*` is ignored, with
`!.env.example` and `!.env.*.example` kept), so a secret put there is never
committed — but it is still on the developer's disk, and the root `.env.local`
is what the Convex CLI reads when it pushes.

---

## Convex — the backend

| Variable                | Required            | Safe to expose | What it is                                                                                                              |
| ----------------------- | ------------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `CONVEX_DEPLOYMENT`     | yes                 | no             | The deployment name, e.g. `dev-elephant-42`. The CLI writes it for you.                                                 |
| `CONVEX_DEPLOYMENT_KEY` | yes                 | **no**         | The admin key. Grants full control of the deployment.                                                                   |
| `SEED_TOKEN`            | for seeding         | **no**         | Closes the seed mutation to callers who know it. Set it on the deployment with `npx convex env set SEED_TOKEN <value>`. |
| `AUTH_PEPPER`           | strongly advised    | **no**         | A second secret mixed into every password hash. Without it the hashes depend on the database alone.                     |
| `AUTH_EXPOSE_OTP`       | no                  | no             | Whether one-time codes are returned in the response. Off outside development.                                           |
| `CRON_SECRET`           | for cron routes     | **no**         | The bearer token the scheduled routes require.                                                                          |
| `NODE_ENV`              | set by the platform | no             | Standard. The Convex runtime is UTC.                                                                                    |

## Convex — the clients

| Variable                 | Required | Safe to expose | What it is                                                     |
| ------------------------ | -------- | -------------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_CONVEX_URL` | yes      | **yes**        | The public deployment URL. The whole point of it being public. |
| `EXPO_PUBLIC_CONVEX_URL` | yes      | **yes**        | The same URL for the mobile app.                               |

## Web application

| Variable                             | Required | Safe to expose | What it is                                                                                               |
| ------------------------------------ | -------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                | yes      | **yes**        | The public site URL, used for canonical links and Open Graph metadata.                                   |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`    | yes      | **yes**        | The browser's map key. Restricted by HTTP referrer in Google Cloud.                                      |
| `NEXT_PUBLIC_FLUTTERWAVE_PUBLIC_KEY` | no       | **yes**        | Flutterwave's public key. It identifies the account and cannot move money.                               |
| `GOOGLE_MAPS_SERVER_KEY`             | yes      | **no**         | The server's map key. It has quota that the browser key does not, and it is metered against the account. |
| `NEXT_PUBLIC_SENTRY_DSN`             | no       | **yes**        | Where the browser reports errors to. A DSN is a public identifier, not a key.                            |
| `SENTRY_DSN`                         | no       | **no**         | The server's DSN, for errors that only the server sees.                                                  |
| `SENTRY_ENVIRONMENT`                 | no       | no             | `development`, `preview` or `production`.                                                                |
| `SENTRY_RELEASE`                     | no       | no             | The release the error belongs to.                                                                        |
| `NEXT_PUBLIC_SENTRY_ENVIRONMENT`     | no       | **yes**        | The same, for the browser.                                                                               |
| `NEXT_PUBLIC_SENTRY_RELEASE`         | no       | **yes**        | The same, for the browser.                                                                               |
| `VERCEL_GIT_COMMIT_SHA`              | no       | no             | Written by the deployment; used to label a release.                                                      |

## Mobile application

| Variable                             | Required | Safe to expose | What it is                                                                 |
| ------------------------------------ | -------- | -------------- | -------------------------------------------------------------------------- |
| `EXPO_PUBLIC_APP_NAME`               | yes      | **yes**        | The name the app is installed under.                                       |
| `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`    | yes      | **yes**        | The phone's map key. Restricted to the app's package and bundle id.        |
| `EXPO_PUBLIC_FLUTTERWAVE_PUBLIC_KEY` | no       | **yes**        | Flutterwave's public key. It identifies the account and cannot move money. |

## Google Maps Platform

Two keys, because there are two jobs. The browser key is restricted to the
sites the app runs on, so a copy of it is worth nothing to anyone else. The
server key is not restricted and is metered against the account, so it never
leaves the server.

The phone draws its own map, so it carries its own copy of the browser key as
`EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, restricted in Google Cloud to the app's
Android package name and iOS bundle id.

A key does nothing until the APIs it needs are switched on for its project,
and until billing is on for that project. The ones this codebase calls are
**Maps JavaScript API** (with the Geometry library), **Maps SDK for Android**,
**Maps SDK for iOS** and **Routes API**.

The legacy **Directions API** is closed. Google answers it with
`REQUEST_DENIED` for any project that has not migrated, so nothing in this
codebase calls it. The Routes API is what replaced it, and the server route
starts working the moment it is enabled for the project. Until then the
website still draws the route in the browser, because the Maps JavaScript API
can compute one without any other API being switched on.

The phone draws the map with the native SDK, which reads its key out of the
Android manifest and the iOS `Info.plist`. The `react-native-maps` config
plugin writes both at build time from `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` — see
`apps/mobile/app.config.ts`. A build without that key draws a grey grid that
says the map is not authorised.

## Payments

The mode is decided in one place, `convex/lib/payments/config.ts`:

| `PAYMENT_GATEWAY_MODE` | What happens                                                       |
| ---------------------- | ------------------------------------------------------------------ |
| `auto` (the default)   | A provider with credentials runs live; one without is **refused**. |
| `live`                 | A provider without credentials is **refused**, never downgraded.   |
| `sandbox`              | Everything is simulated. No money moves.                           |
| `disabled`             | Everything is refused; no provider can be used.                    |

**"No credentials" cannot quietly mean "pretend".** Under `auto`, a provider
whose credentials are missing is refused rather than downgraded to a
simulation. The sandbox is still available, but only when a deployment asks
for it by name with `PAYMENT_GATEWAY_MODE=sandbox` — and even then it needs a
secret of its own, because a callback that signs a payment as paid is worth
forging. A deployment taking real money sets `live` and supplies each
provider's credentials.

### The providers

Every one of these is a secret except the ones marked public.

| Variable                       | Public? | Used for                                                              |
| ------------------------------ | ------- | --------------------------------------------------------------------- |
| `MTN_MOMO_API_KEY`             | no      | Calling MTN Mobile Money                                              |
| `MTN_MOMO_API_SECRET`          | no      | Calling MTN Mobile Money                                              |
| `MTN_MOMO_SUBSCRIPTION_ID`     | no      | The MTN collection subscription                                       |
| `MTN_MOMO_CALLBACK_SECRET`     | no      | Verifying MTN's callbacks                                             |
| `MTN_MOMO_BASE_URL`            | yes     | MTN's API host                                                        |
| `MTN_MOMO_TARGET_ENVIRONMENT`  | yes     | Which MTN environment to call                                         |
| `AIRTEL_MONEY_CLIENT_ID`       | no      | Calling Airtel Money                                                  |
| `AIRTEL_MONEY_CLIENT_SECRET`   | no      | Calling Airtel Money — and verifying callbacks, which fall back to it |
| `AIRTEL_MONEY_CALLBACK_SECRET` | no      | Verifying Airtel's callbacks                                          |
| `AIRTEL_MONEY_BASE_URL`        | yes     | Airtel's API host                                                     |
| `AIRTEL_MONEY_ENVIRONMENT`     | yes     | Which Airtel environment to call                                      |
| `BANK_PAYMENT_CALLBACK_SECRET` | no      | Verifying bank-transfer callbacks                                     |
| `BANK_PAYMENT_BANK_NAME`       | yes     | Shown on the instructions                                             |
| `BANK_PAYMENT_ACCOUNT_NAME`    | yes     | Shown on the instructions                                             |
| `BANK_PAYMENT_ACCOUNT_NUMBER`  | yes     | Shown on the instructions                                             |
| `BANK_PAYMENT_SWIFT`           | yes     | Shown on the instructions                                             |
| `CARD_GATEWAY_SECRET_KEY`      | no      | Calling the card gateway                                              |
| `CARD_GATEWAY_CALLBACK_SECRET` | no      | Verifying the card gateway's callbacks                                |
| `CARD_GATEWAY_BASE_URL`        | yes     | The card gateway's host                                               |
| `PAYMENT_CARD_RETURN_URL`      | no      | Where the card gateway sends the customer back to                     |
| `FLUTTERWAVE_SECRET_KEY`       | no      | Creating, verifying and refunding a Flutterwave payment               |
| `FLUTTERWAVE_WEBHOOK_SECRET`   | no      | Verifying Flutterwave's notifications                                 |
| `FLUTTERWAVE_REDIRECT_URL`     | yes     | Where the payer is sent once they have paid                           |
| `FLUTTERWAVE_BASE_URL`         | yes     | Flutterwave's API host                                                |
| `FLUTTERWAVE_PUBLIC_KEY`       | **yes** | Flutterwave's public key. Public by design: it cannot move money      |
| `FLUTTERWAVE_ENCRYPTION_KEY`   | **yes** | Encrypting card details on the inline checkout                        |
| `PAYMENT_SANDBOX_SECRET`       | **no**  | What the sandbox signs its callbacks with                             |

> **`PAYMENT_SANDBOX_SECRET` has no default, and that is the point.** A
> constant written in the source is a published secret, and a published secret
> lets anybody sign a callback that says a payment succeeded. There used to be
> one — `webinfo-net-sandbox-secret` — and it has been removed. A deployment
> that runs the sandbox now sets its own, and a sandbox with no secret of its
> own is refused rather than run on a guess. Generate one with
> `openssl rand -hex 32`.

### Flutterwave

Flutterwave is an aggregator: one provider behind it reaches mobile money,
cards, bank transfers and USSD, and it settles them all through one hosted
checkout page that the payer is sent to. The secret key stays on the server;
the customer never types a card number into anything of ours.

Two things have to be true before a payment settles:

1. **The secret hash must match.** Flutterwave sends it back in the
   `verif-hash` header of every notification, and the platform refuses any
   notification that does not carry it. Generate your own value, put it in the
   Flutterwave dashboard under Settings → Webhooks, and set the same value as
   `FLUTTERWAVE_WEBHOOK_SECRET` on the deployment.

2. **The webhook must reach the platform.** The URL to put in the dashboard
   is the provider-agnostic callback route on the website:

   ```
   https://<your-site>/api/payments/callback/flutterwave
   ```

Flutterwave's amounts are in the major unit, while the platform carries them
in the smallest one. The adapter converts between the two, and it is the
difference between a viewing fee of 150,000 and one of 1,500 — so it is worth
knowing that the conversion is in `convex/lib/payments/flutterwave.ts`.

> **The keys you were given are test keys.** A key that ends in `_TEST` talks
> to the real API but moves no money. Generate live keys when you are ready
> to take real payments, and set them in the same place.
> [`SECURITY_AUDIT.md`](./SECURITY_AUDIT.md).

## Storage, email and the model

| Variable                    | Required          | Public? | What it is                                                                  |
| --------------------------- | ----------------- | ------- | --------------------------------------------------------------------------- |
| `STORAGE_BUCKET`            | for uploads       | yes     | The bucket the photographs go in                                            |
| `STORAGE_ACCESS_KEY_ID`     | for uploads       | **no**  | The key that writes to it                                                   |
| `STORAGE_SECRET_ACCESS_KEY` | for uploads       | **no**  | The key that writes to it                                                   |
| `EMAIL_API_KEY`             | for email         | **no**  | The mail provider's key                                                     |
| `EMAIL_FROM`                | for email         | yes     | The address the mail comes from                                             |
| `AI_PROVIDER`               | for the assistant | yes     | `anthropic`, `openai-compatible`, `local` or `none`                         |
| `AI_BASE_URL`               | for the assistant | yes     | Where the model is called                                                   |
| `AI_MODEL`                  | for the assistant | yes     | Which model is called                                                       |
| `AI_API_KEY`                | for the assistant | **no**  | The model's key. It is read on the server and never travels in an argument. |

## The tests

| Variable                   | Required              | What it is                                                           |
| -------------------------- | --------------------- | -------------------------------------------------------------------- |
| `E2E_BASE_URL`             | for the browser tests | The site the browser suite runs against.                             |
| `PLAYWRIGHT_CHROMIUM_PATH` | sometimes             | Where the Chromium build is, when the default location is not right. |

---

## What the example file is missing

These are read by the code and are **not** in the root `.env.example`. Each
one should be added to it, with the same style as the rest.

| Variable                                                                                 | Why it matters                                                                                                                        |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `AUTH_PEPPER`                                                                            | The password hash has a second secret mixed into it. A deployment that does not set one has hashes that depend on the database alone. |
| `AUTH_EXPOSE_OTP`                                                                        | Whether one-time codes are handed back in the response. It must be off outside development.                                           |
| `CRON_SECRET`                                                                            | The scheduled routes need a bearer token; without one they refuse to run at all.                                                      |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`                                     | The server's error reporting.                                                                                                         |
| `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT`, `NEXT_PUBLIC_SENTRY_RELEASE` | The browser's error reporting.                                                                                                        |
| `E2E_BASE_URL`                                                                           | The browser suite's target.                                                                                                           |
| `PLAYWRIGHT_CHROMIUM_PATH`                                                               | Where the browser binary is, when the default is not right.                                                                           |
| `VERCEL_GIT_COMMIT_SHA`                                                                  | Labels a release with the commit it came from.                                                                                        |

---

## Adding a variable

Three places, and all three:

1. **`.env.example`** at the repository root, in the right section, with the
   same comment style — what it is, and whether it is a secret.
2. **The code that reads it.** `convex/env.d.ts` documents the backend's
   variables; `apps/web` reads them through `process.env` with the
   `NEXT_PUBLIC_` prefix where they may be exposed.
3. **This document.**

A variable that is read in code but not in `.env.example` is a variable
somebody will get wrong on their first day.
