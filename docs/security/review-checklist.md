# Security review checklist

Use this when reviewing a pull request that touches the backend, an
authentication flow, or anything holding personal data.

---

## Authentication

- [ ] Every mutation calls `requireUser(ctx)` before touching data.
- [ ] No query returns a `passwordHash` or any other credential field.
- [ ] The `users.me` query strips `passwordHash` before returning.
- [ ] Account suspension is checked, not only authentication.
- [ ] Failed sign-in attempts are rate-limited.

---

## Authorisation

- [ ] Every mutation checks a permission — not merely "is signed in".
- [ ] `requireAgencyAccess` is called with the agency id taken from the
      **resource**, never from the request body.
- [ ] Cross-agency reads are impossible: no query returns rows filtered by an
      agency id that came from the client.
- [ ] `platform-admin` is the only role that bypasses the agency check, and
      each bypass is deliberate and commented.
- [ ] An inactive agency membership grants nothing.

---

## Input validation

- [ ] Every argument is parsed by a shared Zod schema.
- [ ] Strings and arrays have a `max()`.
- [ ] Numbers have a `min()` and a `max()`.
- [ ] Enum fields use a closed `v.union` of literals.
- [ ] Page sizes are capped.
- [ ] No user input reaches a raw query without validation.

---

## Secrets

- [ ] No credential, token or key is committed.
- [ ] Secrets use an environment variable **without** a `NEXT_PUBLIC_` or
      `EXPO_PUBLIC_` prefix.
- [ ] Public variables hold public values only.
- [ ] `.env.example` files contain placeholders.
- [ ] No secret is logged, including in a debug statement.

---

## Data exposure

- [ ] National ID numbers appear only in a single-record view, never in a list.
- [ ] Phone numbers are only returned to the owner and the managing agency.
- [ ] Payment references are visible only within the agency.
- [ ] Audit rows are not returned by any public query.

---

## Query performance

- [ ] Agency-scoped queries use an index starting with `agencyId`.
- [ ] Every query paginates.
- [ ] No `.collect()` on a table that grows with the business.
- [ ] A new filter has a matching index.

---

## Dependencies

- [ ] A new dependency is justified and its peer ranges are compatible.
- [ ] The version is pinned exactly.
- [ ] `pnpm audit` reports nothing high or critical.

---

## Verification

```bash
pnpm typecheck
pnpm lint
pnpm build
```

Then run the checklist above against the diff:

```bash
git diff main...HEAD
```

If any box cannot be ticked, either fix it or write down, in the pull request
description, why it does not apply.
