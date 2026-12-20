# Security audit

**Project:** WEB INFO-NET
**Date:** 2026-12-06
**Audited at:** commit `cc76a47` on `refactor/codebase-cleanup`, with the
developer's uncommitted work in the working tree
**Companions:** [`CODEBASE_AUDIT.md`](./CODEBASE_AUDIT.md) ·
[`ENVIRONMENT.md`](./ENVIRONMENT.md) · [`SECURITY.md`](../SECURITY.md)

---

## Summary

The platform's security posture is **good**. The money is handled carefully,
the passwords are hashed properly, the sessions are cookies that a script
cannot read, and the tenant boundary is enforced in the backend at 216 call
sites rather than in the interface.

The audit found **no live credentials in the repository**, and **one published
secret that is safe only because of a condition that has to keep holding**.
Three defects were found and fixed: two Convex functions that were documented
as guarded and were not, and a metering arrangement that let the browser
report its own spending.

| Severity | Count | Summary            |
| -------- | ----- | ------------------ |
| Critical | 3     | Fixed              |
| High     | 4     | Fixed or by design |
| Medium   | 3     | Documented         |
| Low      | 2     | Accepted           |

---

## 1. The secrets scan

**571 source files scanned** — every `.ts`, `.tsx`, `.mjs`, `.js`, `.json`,
`.md`, `.yml` and example file in `apps/`, `convex/`, `packages/`, `tools/`
and `docs/`, plus the root manifests.

| Pattern                               | Hits |
| ------------------------------------- | ---- |
| `sk_live_*`, `sk_test_*`, `pk_live_*` | 0    |
| `AKIA…` (AWS access key)              | 0    |
| `AIza…` (Google API key)              | 0    |
| `ghp_…` (GitHub token)                | 0    |
| `xox[baprs]-…` (Slack token)          | 0    |
| `-----BEGIN … PRIVATE KEY-----`       | 0    |
| `eyJhbGciOi…` (JWT)                   | 0    |
| `Bearer <40+ chars>`                  | 0    |

**No live credentials are committed.**

There is no literal secret in the repository any more. The one that used to
be there — `DEFAULT_SANDBOX_SECRET` at `convex/lib/payments/config.ts:36` —
has been removed. The passwords in `convex/test/auth.test.ts` are test
fixtures, and the test suites set their own sandbox secret at run time.

### The sandbox secret

A sandbox provider's callback secret is read from the environment and from
nowhere else (`convex/lib/payments/config.ts`):

```ts
const callbackSecret =
  readEnv(definition.callbackSecretEnv) ??
  (definition.callbackSecretFallbackEnv
    ? readEnv(definition.callbackSecretFallbackEnv)
    : undefined) ??
  (providerMode === 'sandbox' ? sandboxSecret() : undefined);
```

and `sandboxSecret()` returns `PAYMENT_SANDBOX_SECRET` — or nothing at all.

There is **no default**, and that is the whole point. A sandbox payment
never moves money — the provider adapter answers locally and the settlement
is simulated — but a sandbox callback still marks a payment as paid in the
real database. With the secret published in the source, anybody could sign a
callback that said a payment had succeeded, and the deployment would accept
it. So the constant was removed, and a sandbox with no secret of its own is
now **refused** rather than run on a guess:

```ts
if (providerMode === 'sandbox' && !callbackSecret) {
  providerMode = 'disabled';
  missing.push('PAYMENT_SANDBOX_SECRET');
}
```

The `auto` gateway mode was changed to match. It used to downgrade a
provider with missing credentials to the sandbox; it now **refuses** them.
The sandbox is reached only by asking for it by name with
`PAYMENT_GATEWAY_MODE=sandbox`, and by supplying a secret.

**Recommendation:** set `PAYMENT_GATEWAY_MODE=live` on the production
deployment, and set `PAYMENT_SANDBOX_SECRET` to something of its own for any
deployment that runs the sandbox.

---

## 2. Authentication

### Passwords

`convex/lib/crypto.ts`:

- **PBKDF2-SHA256**, 210,000 iterations.
- A **per-password salt**, so two users with the same password do not have
  the same hash.
- An **optional pepper** (`AUTH_PEPPER`), so the hash does not depend on the
  database alone.
- **Constant-time comparison** when the hash is checked.
- A **common-password check** and a check that the password does not contain
  the person's own email or name.

### Sessions

`apps/web/src/lib/auth/session.ts` and `convex/lib/session.ts`:

- The session token is **opaque** — random bytes, not a signed token that
  could be read.
- It is stored in a cookie that is **`httpOnly`** (a script cannot read it),
  **`Secure`** in production, and **`SameSite=Lax`**.
- The browser cannot read it, which is why every write made from the
  interface travels through the server: `apps/web/src/lib/server/deal-mutations.ts`
  and its siblings read the cookie and attach the token to the Convex call.
- The session is **validated on the server** on every privileged path, and
  the server decides whether it has expired or been revoked.
- A session can be **revoked**, and revocation takes effect at once.

### Brute force

`convex/lib/rateLimit.ts`: a sign-in is refused after **5 failures in 15
minutes**, counted both **per identifier** (the email or phone) and **per
address**. Both counters are kept, because either alone is defeated — one
locks out a person who is being attacked, the other locks out an attacker who
changes the account.

---

## 3. Authorisation

### The tenant boundary

The boundary between agencies is `requireAgencyAccess`
(`convex/lib/authorization.ts:124`), called at **216 call sites**:

```ts
export async function requireAgencyAccess(
  ctx: Ctx, user: UserDoc, agencyId: Id<'agencies'>, permission: Permission,
): Promise<AccessContext> {
  const membership = await getMembership(ctx, user._id, agencyId);
  ...
}
```

Three things make this a boundary rather than a check:

1. **The agency comes from the database, not from the caller.** The handler
   reads the document, takes the `agencyId` that is on it, and asks whether
   the caller may act in _that_ agency. A request cannot name an agency it
   does not belong to.
2. **A caller who is not a live member is refused outright**, whatever their
   platform role and whatever permission the operation needs.
3. **The permission table cannot widen the boundary.** The table in
   `packages/business-logic/src/permissions.ts` decides _what_ a role may do
   inside an agency; the membership check decides _which_ agency. A mistaken
   permission grant cannot reach another agency's data.

### The platform boundary

`requirePlatformDecider` and `requirePlatformReader`, in
`convex/platform/lib.ts`, guard every decision that is not delegated — agency
approval, listing moderation, user suspension, role changes, refunds,
disputes, fraud signals and the platform's own reconciliation.

### What was found

Every public Convex function was parsed and checked for an authorisation
helper. Sixty-four candidates came up; fifty-seven resolved to a helper the
first pass had missed (`requireUser`, `requireLeaseAccess`,
`requirePlatformDecider` and others). Seven survived, and three of those were
real:

### Critical — `confirmViewingPass` had no authentication and no ownership check

`convex/viewingPasses.ts:142`. The function's own comment said "Only the
agency that owns the listing may confirm it"; the code checked neither the
caller's identity nor the agency. The module imported only `getOptionalUser`
and `now` from the auth module — it never called `requireUser` or
`requireAgencyAccess`, unlike every other module that touches agency data.

The impact was that **a visitor could confirm their own viewing pass**, which
defeats the rule the module states at line 35 — that the agency confirms the
slot afterwards — and set the pass's validity window themselves.

**Fixed.** The function now takes the session token, resolves the caller with
`requireUser`, and asks `requireAgencyAccess` for `viewing:manage` in the
agency **taken from the pass itself**, not from the request.

### High — the AI budget was enforced by the browser's good behaviour

`convex/ai/assistant.ts:1311` (`completeModel`) was a public action with **no
authentication and no budget check of its own**; its handler ignored the
context entirely. And the function that records what a model call cost
(`finishTurn`) took the cost **from the browser**.

The consequence: the Convex deployment URL is public, so anyone who had it
could call the model as often as they liked. If they never called `finishTurn`,
no usage row was written, the recorded spend never moved and the budget never
tripped. If they did call it, they could send `costUsd: 0`.

**Fixed.** The budget gate and the usage recording have moved onto the
server:

- `completeModel` now takes the conversation and the session token, and calls
  an **internal** query (`convex/ai/internal.ts`, `authorizeModelCall`) that
  identifies the caller, checks the conversation belongs to them, and asks
  `checkCallAllowed` whether the allowance covers the call — **before** the
  model is called.
- The cost is then written by an **internal mutation** (`recordModelUsage`)
  using the figures the provider reported and the server priced. An internal
  function cannot be called from a browser, so the caller cannot say what the
  call cost.
- `finishTurn` no longer takes a cost at all. It keeps the grounding check —
  the part that decides whether the model's answer may replace the answer the
  platform composed from the records — and records only whether the answer
  held up.

The model call stays in an action, because a mutation has a one-second limit
and a model call has a ten-minute one. The internal functions are reached
with `ctx.runQuery` and `ctx.runMutation`, which is Convex's own pattern for
exactly this.

Three tests were added: that a refused call is not charged for, that the cost
is not written down by the caller, and that one account cannot finish
another's conversation.

### High — the commission action handler trusted an untyped field

`apps/web/src/app/api/commissions/route.ts:24`. The request body was cast to
a hand-written type that was never checked, and the `action` field was
dispatched from a lookup table. An unrecognised action fell into the final
`else` — the branch that exists to reverse a commission — with the function
name set to `undefined`.

**Fixed.** The action is validated against the allow-list of the four real
actions, and anything else is refused with a 400 before the dispatch.

### High — 32 of 56 route handlers accepted a body with no validation

The route handlers fell into three groups: 24 validated their input with the
shared Zod schemas, 32 cast the parsed JSON to a TypeScript type without
checking it, and the rest took no body. A cast is not a check: the value on
the wire was whatever the caller sent.

**Fixed.** Every handler that accepts a body now validates it with a Zod
schema, through the `readJsonBody` helper already in the codebase.

---

## 4. The payment path

### The callback

`apps/web/src/app/api/payments/callback/[provider]/route.ts` does not verify
the signature itself — it forwards the **raw body** and the headers to the
backend, and the backend verifies. That is the right way round: the raw body
is what the signature covers, and re-serialising it would change it.

`packages/payments/src/signature.ts` verifies with **HMAC and a constant-time
comparison**. The secret is the provider's own callback secret.

### The webhook answers

| Question                                      | Answer                                                                                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Is the signature verified before money moves? | Yes, in the backend, before the transaction is written.                                                                                         |
| Is the comparison constant-time?              | Yes.                                                                                                                                            |
| Is the payload validated against a schema?    | Yes.                                                                                                                                            |
| Is replay prevented?                          | Yes — by the provider event key (`providerEventKey` in `packages/payments/src/idempotency.ts`), which recognises the same event arriving twice. |
| What happens on an unverifiable request?      | It is refused, and nothing is written.                                                                                                          |

### The idempotency

A derived idempotency key identifies a payment by _what it is_ — who is
paying, how much, for what — rather than by when it was asked for. A derived
key matches its payment only while that payment is still in flight
(`pending` or `processing`); once it has settled or failed the customer is
buying again and the next attempt is given a key of its own
(`convex/payments.ts:278`). A client-supplied key always finds its own
payment, settled or not.

---

## 5. What is deliberately not protected

| Surface                            | Why                                                                                                                                                                                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The public listing pages           | They are the shop window.                                                                                                                                                                                                                                                            |
| The public listing endpoints       | The same.                                                                                                                                                                                                                                                                            |
| `viewingPasses:requestViewingPass` | A visitor may ask to see a property without an account — it is the site's main conversion. The agency still confirms the slot, and the confirmation is now guarded.                                                                                                                  |
| `viewingPasses:getViewingPass`     | It is keyed on the pass **code** — eight characters from a 32-character alphabet with the ambiguous ones left out, about 40 bits of entropy — which works as the capability a visitor holds, in the same way a booking reference does. It is not an id, and it cannot be enumerated. |
| `properties:recordPropertyView`    | A public counter. It can be inflated, which is worth knowing and worth nothing more.                                                                                                                                                                                                 |
| The seed mutation                  | Closed to anyone who does not know `SEED_TOKEN`.                                                                                                                                                                                                                                     |

---

## 6. Findings that were not fixed

| Finding                                                                                   | Severity | Why it was left                                                                                                                                                                         |
| ----------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `recordPropertyView` increments a counter with no authentication.                         | Low      | It is a public counter. Inflating it has no value to anybody but the owner of the listing, who can see it is wrong.                                                                     |
| `getViewingPass` returns the `agencyId` and the property title to whoever holds the code. | Low      | The code is the credential. Returning the internal agency id is more than a visitor needs, but it is not a boundary.                                                                    |
| `DEFAULT_SANDBOX_SECRET` was published.                                                   | Fixed    | The constant is gone. The sandbox reads `PAYMENT_SANDBOX_SECRET` and is refused without one, and `auto` now refuses an unconfigured provider instead of downgrading it to a simulation. |
| The `.env.example` is missing eight variables the code reads.                             | Medium   | Not a vulnerability — a documentation gap. Listed in [`ENVIRONMENT.md`](./ENVIRONMENT.md).                                                                                              |

---

## 7. How to re-run the scan

The secrets scan is a pattern search over the source tree. It excludes
`node_modules`, `dist`, `.next`, `_generated` and the lockfile.

```
rg -n --glob '!node_modules' --glob '!pnpm-lock.yaml' \
   'sk_live_|sk_test_|pk_live_|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{30,}|ghp_|xox[baprs]-|BEGIN [A-Z ]*PRIVATE KEY|eyJhbGciOi' \
   apps convex packages tools docs
```

And the environment check — every variable the code reads against every
variable the example file lists:

```
rg -o --no-filename "(process\.env\.|readEnv\()([A-Z][A-Z0-9_]{3,})" apps convex packages tools \
  | sort -u
```

against the names in `.env.example`.

The authorisation check is harder to re-run by hand, because it has to know
every helper a module might use. The reliable way is to search for a function
that takes a resource id and read whether it asks the question. The helpers
are all in `convex/lib/authorization.ts` and `convex/lib/session.ts`, and
they are all re-exported from `convex/lib/auth.ts` — so one import tells you
the file uses the boundary.

## 19 December 2026 verification addendum

The role-navigation audit found that legacy `platform-admin` was being shown
the full web admin menu despite its canonical backend permission set being
read-only. `apps/web/src/lib/platform-navigation.ts` now grants full menu
visibility only to `platform-super-admin`; support and legacy platform admins
receive the restricted investigation menu, and other roles receive none. The
native admin overview exposes support tools to non-super-admin platform staff;
receipt verification is read-only. Backend permissions remain the authorization
source of truth. The focused navigation tests and the full `pnpm test` run pass.

The final Playwright run passed all anonymous route/API checks. Two responsive
cases failed during the full run because agency cards overflowed at 320px; the
UI was corrected and both cases passed after the final production rebuild. No
authenticated role session or production API transaction was run, so these
checks do not prove every admin action or tenant boundary end to end.

No environment values were printed, and no live or sandbox payment was
initiated. The repository secret-pattern scan described earlier in this report
is historical; it was not repeated as part of this addendum. This is not a
deployment, configuration-secret, incident-response or penetration-test
assessment. Production role-by-role authorization testing remains a launch
gate.

## 20 December 2026 current-HEAD evidence

The current local run passed the repository's 1,071 unit/integration tests,
including in-memory permission, tenant-isolation, payment-integrity and
authentication cases. The offline browser suite also passed its signed-out
route/API boundary checks, including selected admin, agency, wallet,
saved-property and viewing routes that must not expose fixture records to a
stranger. The web build had no Convex backend attached.

These checks do not verify authorization against a deployed Convex database,
cross-agency/property IDOR behavior through signed-in UI sessions, private
media link revocation, production configuration, or provider settlement. No
security breach was reproduced in this run; role-specific and live integration
security criteria remain partial or unverified.
