# CIA security controls and evidence

**Assessment basis:** source and existing documentation/tests, 17 December 2026. This document distinguishes implemented code controls from operational controls that require deployment evidence.

## Confidentiality

- Opaque, revocable server-side sessions and secure cookie settings are documented in `docs/SECURITY_AUDIT.md`.
- Backend authorization resolves the caller from the session/database, checks active agency membership and permission, and scopes agency-owned resources by their stored agency ID.
- Sensitive fields are redacted in backend reads; private documents and financial records require their applicable ownership/delegation checks.
- Platform support readers receive minimized user and agent/landlord verification list records: contact details, identity numbers, linked-account identifiers, and sign-in diagnostics are returned only to super administrators. Search still runs against server-side values, which are removed before the response.
- Self-service registration does not grant platform or agency governance roles.
- Password sign-in for platform staff and agency owners/admins/managers now issues a short-lived, single-use email code challenge instead of a session. The challenge and code are stored as hashes, the code is rate-limited and attempt-limited, and the privileged session is minted only after successful verification. Privileged sessions expire after 12 hours. Existing privileged sessions without `mfaVerified` are rejected, including when a user is newly promoted.
- Existing `tenantIsolation`, `accessControl`, and role-matrix tests provide evidence for tested paths, not every endpoint or live deployment.

## Integrity

- Validators in `packages/validation` and Convex schema validate input shape; handlers must still validate business relationships and caller authority.
- Payment callback signature/digest and idempotency protections are covered by existing payment tests and described in prior security reviews.
- Property/agency workflows use authorization and status transitions; platform decisions have dedicated decider checks.
- Audit records and privileged actions are represented in the implemented platform review. Immutability against privileged database operators is not established; protect backups and production operator access separately.

## Availability

- Existing tests cover key auth, property, viewing, payments, tenancy, subscription, and platform workflows.
- Operational controls (edge rate limiting for the general public API, monitoring/alerting, measured capacity, backup restore exercise, and third-party outage drills) require production configuration and evidence. A code review cannot establish that those controls are active.
- Recovery and backup procedures are documented in operations documentation; an actual restore drill must be recorded before relying on it.

## Classification and handling

| Class        | Examples                                                                          | Required handling                                                                     |
| ------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Public       | Published listings, public marketplace content                                    | Publish only after listing workflow; minimize personal details                        |
| Internal     | Operational queues, non-sensitive configuration                                   | Authenticated staff and least privilege                                               |
| Confidential | Identity/contact details, tenancy, agency records, private documents              | Ownership/membership checks, field redaction, audited sensitive access                |
| Restricted   | Password digests, session/reset tokens, payment secrets, privileged security data | Server-only, hashed where applicable, secret manager/environment, never log or return |

## Residual risks

Deployment email delivery, privileged session policy, edge request limits, secret rotation, storage encryption configuration, monitoring, and backup restoration need environment-level verification. The implemented second factor is email OTP; stronger TOTP/passkey factors and account recovery procedures remain future hardening. No claim of complete CIA assurance or penetration testing is made here.
