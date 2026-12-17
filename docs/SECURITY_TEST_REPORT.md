# Security test report

**Run status:** `pnpm test` completed on 17 December 2026 after narrowing legacy `platform-admin` permissions, adding the super-admin continuity guard, minimizing support-reader personal data, and enforcing privileged MFA. Build succeeded; 1,048 tests passed across 213 suites, 0 failed. Business-logic, Convex, web, and mobile typechecks passed. This is repository test evidence, not a live penetration test.

## Existing security-relevant suites

- `convex/test/qa-role-matrix.test.ts` — representative operation-to-permission enforcement.
- The same suite now asserts that legacy `platform-admin` retains platform reads but cannot refund, moderate, configure, or manage users; super-admin retains decision authority.
- Platform admin tests assert support-reader account search results omit contact and sign-in details while super-admin results retain them.
- `convex/test/auth.test.ts` proves password-only privileged authentication does not mint a usable session, successful email-code verification creates an MFA-verified session, wrong codes persist attempts, generic OTP endpoints cannot issue or verify privileged login codes, and agency governance account roles require MFA.
- `convex/test/tenantIsolation.test.ts` — cross-agency access and escalation probes.
- `convex/test/accessControl.test.ts`, `auth.test.ts`, `platformAdmin.test.ts`, `platformRules.test.ts` — authorization and platform governance.
- `convex/test/paymentSignature.test.ts`, `paymentDigest.test.ts`, `payments.test.ts`, `flutterwave.test.ts`, `viewingJourney.test.ts` — payment and viewing controls.
- Additional suites cover tenants, rentals, agencies, properties, reports, sessions, and rate limits.

## Coverage gaps / evidence limits

- Existing test presence is not equivalent to every role × every permission × every endpoint.
- No fresh run was performed in this pass; historical test totals in older reports are time-bound.
- No live API, web/mobile device, production configuration, load, recovery, or penetration test was performed.
- Add endpoint inventory generated from public Convex exports and map every endpoint to required gate and negative test. Prioritize sensitive document and payment paths.
- Add web/mobile UI acceptance tests for the second-factor prompt and verify production email delivery and identity-provider MFA claims in deployment.

## Reproduction

The repository's intended full suite command is `pnpm test`. This run emitted Node module-type and experimental-module-mocking warnings, but completed successfully.
