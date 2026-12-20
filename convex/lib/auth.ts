/**
 * The authentication and authorisation surface.
 *
 * The implementation is split across two modules:
 *
 *  - `session.ts` resolves *who* is calling, from a session token or from the
 *    platform's own identity;
 *  - `authorization.ts` decides *what* they may do, from the membership that
 *    is on file for the agency that owns the data.
 *
 * This module re-exports both so that a backend file has one import to
 * remember, and so that the split stays an implementation detail.
 */
export {
  findSession,
  getOptionalUser,
  now,
  requireAgency,
  requireUser,
  resolveIdentityUser,
  resolveSessionUser,
  setTestClock,
  asMutationCtx,
  asQueryCtx,
  type AgencyDoc,
  type SessionDoc,
  type UserDoc,
} from './session.js';

export {
  buildAccessContext,
  canSeeSensitiveData,
  findMembership,
  getMembership,
  hasAgencyPermission,
  isAssignedToProperty,
  listMemberships,
  redactCustomer,
  redactLandlord,
  redactTenant,
  requireAgencyAccess,
  requireAgencyWriteAccess,
  requireAgencyMembership,
  requireAgencyRole,
  requirePlatformPermission,
  requirePropertyAccess,
  requireRole,
  type AgencyRole,
  type ManagedProperty,
  type MembershipDoc,
} from './authorization.js';
