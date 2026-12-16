/**
 * The deployment environment.
 *
 * The Convex runtime exposes the environment variables set on a deployment
 * through `process.env`, but the backend is compiled without the Node type
 * definitions — the runtime is a V8 isolate, not Node. The small part of the
 * surface that is actually used is declared here so the code can read it
 * without pulling the whole Node library into the build.
 *
 * The environment variables the backend reads:
 *
 *  - `AUTH_PEPPER` — the server-side secret mixed into every password
 *    digest. Without it the platform still works, but a stolen database would
 *    be enough to attack offline. A production deployment must set it.
 *  - `AUTH_EXPOSE_OTP` — set to `true` only in local and test environments.
 *    It makes a one-time code readable from the mutation's response, so a
 *    verification can be completed without a mail or SMS gateway. It must
 *    never be set on a production deployment.
 *  - `PAYMENT_GATEWAY_MODE` — how the payment gateway behaves: `auto`,
 *    `live`, `sandbox` or `disabled`. A provider without its credentials is
 *    refused under `auto` and `live`; the sandbox is reached only by asking
 *    for it by name.
 *  - `PAYMENT_SANDBOX_SECRET` — the secret the sandbox signs its callbacks
 *    with. It has no default, because a secret in the source is a published
 *    secret; a sandbox without one is refused.
 *  - `MTN_MOMO_*`, `AIRTEL_MONEY_*`, `BANK_PAYMENT_*`, `CARD_GATEWAY_*` —
 *    the provider credentials and settings. All of them are secrets and none
 *    of them is ever written to the database.
 *  - `FLUTTERWAVE_SECRET_KEY` — the secret that authorises the calls that
 *    create, verify and refund a Flutterwave payment. It is a secret and it
 *    never leaves the server.
 *  - `FLUTTERWAVE_WEBHOOK_SECRET` — the secret hash Flutterwave sends back in
 *    the `verif-hash` header of every notification. A notification that does
 *    not carry it is refused, so this is what stops anyone who knows a
 *    payment reference from settling a payment for themselves.
 *  - `FLUTTERWAVE_REDIRECT_URL` — where the payer is sent once they have paid.
 *  - `FLUTTERWAVE_BASE_URL` — Flutterwave's API endpoint. It defaults to
 *    `https://api.flutterwave.com/v3`.
 *  - `GOOGLE_MAPS_SERVER_KEY` — the server-side Google Maps Platform key. It
 *    is a secret: it is used to work out the route to a viewing, and only
 *    after the backend has decided that the caller is entitled to the exact
 *    address of the listing. The browser key is public and is read by the web
 *    application instead.
 *  - `AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL` — which model the assistants
 *    use, and where to find it. `AI_API_KEY` is the secret that authorises
 *    the call; it is read inside the action that makes the call and is never
 *    written to the database or returned to a client.
 */
declare const process: {
  env: Record<string, string | undefined>;
};
