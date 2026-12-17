# Access control architecture

## Trust flow

1. Client sends an opaque session credential; client role state is not trusted.
2. Convex/server code resolves the user and checks account/session status.
3. For agency resources, the handler loads the target resource and derives its agency ID from stored data.
4. `requireAgencyAccess` checks active membership in that agency and the named permission. Role permissions are evaluated by `packages/business-logic/src/permissions.ts`; membership extra grants and explicit denials are considered there.
5. Ownership, assignment, tenancy, workflow status, and sensitive-field redaction are checked at the resource operation as needed.
6. Platform-wide read and decision operations use distinct platform reader/decider gates.
7. Mutations validate inputs and relationships, perform the authorized change, and record sensitive events where implemented.

## Invariants

- A platform role alone does not grant agency membership.
- An agency membership only authorizes actions in its own agency and within its permission set.
- Never accept a caller-supplied role, owner, agency, payment status, or trusted permission as authority.
- Resolve agency and owner boundaries from persisted resources, not UI arguments.
- Public listing/search APIs must return only intentionally public fields.
- Payment success is provider/reconciliation-authoritative; viewing grants remain bound to their property and designated window.
- Frontend route guards and hidden controls improve usability but are not authorization controls.

## Review checklist for new endpoints

- Is the function public, internal, or an action with nested reads/writes?
- Is authentication required and session revocation observed?
- Is the target resource loaded before checking authority?
- Is tenant/agency/owner scope derived from persisted data?
- Is permission narrow and explicit? Are role changes separately governed?
- Are related IDs verified to belong together?
- Are returned fields minimized/redacted?
- Are mutation status transitions, duplicate requests, and audit needs handled?
- Is there a negative test for anonymous, wrong role, wrong agency, and altered ID?
