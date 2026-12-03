# Integrations

How to add a third-party service without breaking the boundaries.

---

## Principles

1. **Secrets never reach the client.** A secret key lives in a server-side
   environment variable and is only used inside a Convex action or a Next.js
   route handler.
2. **Public configuration is explicit.** Anything prefixed `NEXT_PUBLIC_` or
   `EXPO_PUBLIC_` is compiled into the bundle and must be public.
3. **External calls happen in Convex actions**, never in a query. A query must
   return fast and must not depend on a third party's uptime.
4. **The provider is behind an interface.** Domain code depends on the
   interface, not on the vendor's SDK, so a provider can be swapped.

---

## Storage — property photos and documents

**Where it fits.** The `properties.imageUrls` and `propertyDocuments.fileUrl`
fields hold URLs. The platform stores the URL, never the bytes.

**Flow.**

```
1. Client requests an upload URL     → Convex action
2. Client uploads directly to storage → the browser or app
3. Client saves the returned URL      → Convex mutation
```

Uploading directly avoids routing file bytes through a serverless function,
which is slow and expensive for photos.

**Rules.**

- Validate the MIME type, the file size and the magic bytes server-side before
  trusting a URL.
- Serve uploads from a separate domain so a malicious file cannot reach the
  app's origin.
- Set `Content-Disposition` and a restrictive `Content-Security-Policy` on the
  bucket.

---

## Payments — Flutterwave, Paystack or MTN MoMo

**Where it fits.** `payments` stores the amount, the period it settles and an
opaque gateway reference. No card data ever touches this platform.

**Flow.**

```
1. Client asks for a payment session   → Convex action
2. Convex calls the gateway            → with the secret key
3. Client completes payment on-device  → gateway UI
4. Gateway calls back                  → Convex HTTP action, signature verified
5. Convex records the payment          → status: 'completed'
```

**Rules.**

- Verify the webhook signature before trusting a callback. A callback is
  untrusted input, exactly like a request from the client.
- Make the callback idempotent: a gateway may retry. Check for an existing
  payment for the same lease and period first.
- Treat the client-side "payment succeeded" callback as a hint, never as
  proof. The server-side webhook is the proof.

---

## Email — Resend, Postmark or SendGrid

**Where it fits.** Transactional messages only: verification, enquiry alerts,
rent receipts and reminders.

**Rules.**

- Send from a Convex action, never from a query.
- Never include a secret or a full national ID number in an email.
- Keep the from-address on a domain you control, with SPF and DKIM set.

---

## SMS — a Ugandan SMS gateway

**Where it fits.** Rent reminders and time-sensitive alerts, where a Ugandan
user is more likely to read an SMS than an email.

**Rules.**

- Send from a Convex action, scheduled or triggered by a mutation.
- Rate-limit per phone number to avoid a mis-fired loop costing money.
- Keep the message short and include an opt-out where the law requires it.

---

## Maps — Google Maps, Mapbox or OpenStreetMap

**Where it fits.** `properties.latitude` and `properties.longitude` are
stored as coordinates. The map is rendered by the client.

**Rules.**

- The API key is public by design, but it must be **restricted** to the
  project's bundle IDs and referrers.
- Prefer OpenStreetMap tiles for the first release — no key, no tracking, and
  it works in markets where Google Maps services are restricted.

---

## Checklist for a new integration

- [ ] Server-side secret in a non-prefixed environment variable.
- [ ] Public values, if any, in a `NEXT_PUBLIC_` or `EXPO_PUBLIC_` variable.
- [ ] Called from a Convex **action**, not a query.
- [ ] Provider-specific calls isolated behind an interface in
      `packages/business-logic` or a dedicated package.
- [ ] Webhook signatures verified.
- [ ] Idempotent where the provider can retry.
- [ ] Errors surfaced as a typed `ConvexError`, never a raw provider error.
- [ ] Documented in this file and in [../../SECURITY.md](../../SECURITY.md).
