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
