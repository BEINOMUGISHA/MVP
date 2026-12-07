/**
 * The account shape the clients are given.
 *
 * The website keeps the session in an httpOnly cookie and the phone keeps it
 * in the device's secure store, but both ask the platform for the same
 * account, and both describe it with this shape.
 */
export interface SessionUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: string;
  isVerified: boolean;
  kycStatus: string;
  avatarUrl?: string;
}
