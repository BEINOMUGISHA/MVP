# Security and role governance audit

**Scope:** repository inspection on 17 December 2026. This is a code and existing-test review, not a live penetration test.

## Sources inspected

- `convex/schema.ts` platform role and agency membership validators.
- `packages/business-logic/src/permissions.ts` permission rules.
- `packages/validation/src/user.ts` self-service role schema.
- `convex/lib/authorization.ts` and `convex/platform/lib.ts` authorization boundaries.
- Existing security reports in `docs/SECURITY_AUDIT.md`, `docs/security/audit-report.md`, and `docs/security/architecture.md`.
- Existing security tests including `qa-role-matrix`, `tenantIsolation`, `accessControl`, `platformAdmin`, payment and authentication suites.

## Discovered roles

The account schema accepts 13 roles: `platform-super-admin`, `platform-support-admin`, legacy `platform-admin`, `agency-owner`, `agency-admin`, `agency-manager`, `property-manager`, `agent`, `landlord`, `tenant`, `buyer`, `property-seeker`, and legacy `customer`. Agency authority is separately attached to memberships and has five roles: owner, admin, manager, property manager, and agent. The same account can hold different membership roles in different agencies. No distinct security-officer or compliance-officer role was found in the schema; security/compliance work must not be presumed from a role title.

Self-service role selection is restricted by `SELF_SERVICE_ROLES` in validation. Platform staff and agency staff authority is not a self-service registration choice. The `platform-admin` legacy role remains accepted for compatibility but has now been narrowed to platform reads; privileged decisions and user management require the super-admin role. Existing legacy accounts should be inventoried and migrated to an explicitly governed role.

## Current access model and limits of evidence

Agency operations combine a live membership, agency ID derived from the target resource, a permission check, and where applicable ownership or assignment checks. Platform reader and decider checks are separate. The audit reports document field redaction, server-side sessions, hashed credentials, rate-limited sign-in, and audited sensitive operations. Existing tests exercise representative role gates, tenant isolation, platform administration, authentication, payments, and workflows.

Frontend navigation and dashboard routes are not the authority boundary. The backend checks are the control. Exact route and feature lists are distributed across web and mobile code; this repository review does not establish that every rendered control has a one-to-one backend test. The role-level summary is in `ROLE_PERMISSION_MATRIX.md`.

| Role                    | Intended responsibility                     | Data boundary                                                                     | Main governance risk / follow-up                                                          |
| ----------------------- | ------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| platform-super-admin    | Platform governance                         | Platform operations; sensitive access is expected to be purpose-bound and audited | Verify production email OTP delivery and break-glass controls; prevent last-admin removal |
| platform-support-admin  | Delegated platform support                  | Narrow platform reader/support operations                                         | Ensure no financial, security-decision, or unrestricted private-record access             |
| platform-admin (legacy) | Compatibility platform reads                | No platform decisions or user management after this change                        | Inventory legacy accounts and migrate to narrower roles before deprecation                |
| agency-owner            | Own agency governance                       | Active membership in that agency                                                  | Keep staff appointments and delegation within agency and assignable roles                 |
| agency-admin            | Delegated agency governance                 | Active membership in that agency                                                  | Must not grant platform roles or exceed own delegation                                    |
| agency-manager          | Agency operational management               | Own agency and permitted resources                                                | Validate assigned-resource rules for each workflow                                        |
| property-manager        | Property operations                         | Own agency and delegated/assigned property scope                                  | Avoid broadening from property work to financial or team governance                       |
| agent                   | Assigned sales/letting work                 | Own agency and assigned resources                                                 | Validate assignment and customer scope on each endpoint                                   |
| landlord                | Own/delegated property and tenancy activity | Owned properties or explicit delegation                                           | Verify every financial/document read against ownership/delegation                         |
| tenant                  | Own tenancy activity                        | Own tenancy and related records                                                   | Verify IDOR protection across lease, payment, receipt, and document IDs                   |
| buyer                   | Marketplace and viewing activity            | Public listing and own interactions/passes                                        | A viewing entitlement must remain bound to the paid property/window                       |
| property-seeker         | Marketplace search activity                 | Public listing and own interactions                                               | Do not expose private listing or owner data through search responses                      |
| customer (legacy)       | General customer workflows                  | Own account and public marketplace data                                           | Confirm old accounts retain only intended least privilege                                 |

## Findings and risk register

1. **Strong backend model is present.** Permission evaluation is distinct from membership scoping; tenant isolation tests explicitly exercise cross-agency attempts.
2. **Legacy platform-admin role is retained.** It is now read-only at the platform permission layer. Inventory and migration are still required before removal; verify live accounts and workflows before deprecation.
3. **Platform list data is minimized by role.** Support readers can search account and verification queues but receive no contact details, identity numbers, linked-account identifiers, or sign-in diagnostics; super administrators retain the detailed results.
4. **MFA is now enforced in the app for platform staff and agency governance roles.** The second factor is an email OTP, so reliable production email delivery and account recovery need operational verification; TOTP/passkeys are not implemented.
5. **Deployment controls are not provable from source.** Production secret configuration, provider settings, backups, alerts, and restore drills require deployment evidence.
6. **Cross-platform assurance is incomplete from this inspection.** Web and mobile share backend boundaries, but equivalent device-level route/workflow coverage is not established by the files reviewed.
7. **Rate limiting and abuse protection remain deployment concerns.** Prior audit identifies the general public API as lacking an edge request limit; per-operation controls do not replace perimeter limits.
8. **Existing reports contain historical counts and verdicts.** They describe prior audited revisions, and should not be read as a fresh full penetration test or guarantee about the current deployment.

## Required next actions

- Inventory live accounts with `platform-admin`; migrate each to the narrowest suitable current role under approved governance.
- Obtain deployment evidence for privileged MFA, request throttling, secret rotation, backup/restore, monitoring, and payment callback configuration.
- Expand endpoint-to-permission coverage and web/mobile workflow tests, prioritizing files and financial data.
- Review every new Convex public function against the authorization checklist in `docs/security/review-checklist.md`.
