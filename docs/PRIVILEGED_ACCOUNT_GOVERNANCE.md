# Privileged account governance

## Roles and appointment

- Public self-registration must remain limited to the self-service roles in `packages/validation/src/user.ts`.
- Platform and agency staff roles are granted through authorized server-side governance flows, never by client profile edits.
- Agency owners/admins may manage only their own agency's memberships and only roles permitted by the assignment policy.
- Platform administrators must not appoint a super administrator unless an explicit governance policy and protected workflow permit it.
- Legacy `platform-admin` accounts are now read-only at the platform permission layer; inventory and migrate them deliberately.

## Required operating controls

- Platform staff and agency owners/admins/managers must complete the application's password-verified email OTP challenge before a privileged session is minted. Privileged sessions expire after 12 hours; existing unverified sessions are rejected after role promotion. Keep email delivery credentials configured and monitored in production.
- Record appointment, role change, suspension, revocation, and recovery with actor, target, time, outcome, and reason/approval reference. Never log secrets.
- Revoke active sessions on suspension or privilege removal.
- Protect the final active super-administrator account from accidental removal.
- Use a separate, monitored break-glass process; alert on use and review promptly.
- Require independent approval for exceptionally sensitive platform changes where supported; the initiator must not approve their own exceptional financial adjustment.

## Review cadence

Review privileged accounts and grants at least quarterly and after staff departure, incident, or ownership change. Remove unused access, test revocation, and retain appointment history. Confirm provider secrets, MFA, alerts, and recovery contacts in the deployment rather than inferring them from application source.

## Current evidence gap

Platform user mutations reject demotion or suspension of an active super administrator when no other active super administrator remains. Email OTP MFA is implemented for platform staff and agency governance roles, with password-bound short-lived challenges and `mfaVerified` sessions. TOTP/passkeys are not implemented. This review did not inspect production email delivery, account limits, alerts, dual approval, or actual revocation operation; those still require deployment verification.
