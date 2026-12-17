/**
 * User, agent and agency schemas.
 */
import { z } from 'zod';

import { AGENCY_ROLES, APP_LOCALES, CURRENCIES, DISTRICTS } from '@webinfo-net/shared';

import {
  emailSchema,
  fullNameSchema,
  idSchema,
  optionalUrlSchema,
  passwordSchema,
  percentageSchema,
  shortTextSchema,
  ugandanPhoneSchema,
} from './common.js';

/** Register a new customer account. */
export const signUpSchema = z.object({
  email: emailSchema,
  phone: ugandanPhoneSchema,
  fullName: fullNameSchema,
  password: passwordSchema,
  acceptedTerms: z.literal(true, { error: 'You must accept the terms to continue' }),
});

export type SignUpInput = z.infer<typeof signUpSchema>;

/**
 * Update the mutable parts of a user profile.
 *
 * The account fields and the profile fields are updated together — a person
 * who changes their name expects it to change everywhere.
 */
export const updateProfileSchema = z.object({
  fullName: fullNameSchema.optional(),
  phone: ugandanPhoneSchema.optional(),
  avatarUrl: optionalUrlSchema,
  bio: z.string().trim().max(1000).optional(),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter the date as YYYY-MM-DD')
    .optional(),
  addressLine: z.string().trim().max(300).optional(),
  city: z.string().trim().max(80).optional(),
  district: z.enum(DISTRICTS).optional(),
  country: z.string().trim().min(2).max(80).optional(),
  emergencyContactName: z.string().trim().max(120).optional(),
  emergencyContactPhone: ugandanPhoneSchema.optional(),
  preferredCurrency: z.enum(CURRENCIES).optional(),
  emailNotifications: z.boolean().optional(),
  smsNotifications: z.boolean().optional(),
  pushNotifications: z.boolean().optional(),
  marketingOptIn: z.boolean().optional(),
  preferredLanguage: z.enum(APP_LOCALES).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Change a password. */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/**
 * The roles a person may pick for themselves when they register.
 *
 * Agency staff roles are deliberately absent: nobody may make themselves an
 * agency owner, an agency admin or an agency manager. Those roles are only
 * ever granted by somebody who already holds them, through an agency
 * membership.
 */
export const SELF_SERVICE_ROLES = [
  'customer',
  'buyer',
  'property-seeker',
  'tenant',
  'landlord',
  'agent',
] as const;

/**
 * Sign in with an email address or a phone number.
 *
 * The identifier is a single field so the client can offer one box for both,
 * and so the backend resolves the account the same way whichever was typed.
 */
export const identifierSignInSchema = z.object({
  /** An email address or a Ugandan phone number. */
  identifier: z.string().trim().min(3, 'Enter your email address or phone number'),
  password: z.string().min(1, 'Enter your password'),
});

export type IdentifierSignInInput = z.infer<typeof identifierSignInSchema>;

/** What a one-time code may be used for. */
export const OTP_PURPOSES = [
  'email-verification',
  'phone-verification',
  'password-reset',
  'login-2fa',
] as const;

export type OtpPurpose = (typeof OTP_PURPOSES)[number];

/** Ask for a one-time code. */
export const otpRequestSchema = z.object({
  /** An email address or a Ugandan phone number. */
  identifier: z.string().trim().min(3, 'Enter your email address or phone number'),
  purpose: z.enum(OTP_PURPOSES),
  /** How the code should be delivered. */
  channel: z.enum(['email', 'sms']).optional(),
});

export type OtpRequestInput = z.infer<typeof otpRequestSchema>;

/** Enter a one-time code. */
export const otpVerifySchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email address or phone number'),
  code: z.string().trim().min(4, 'Enter the code we sent you').max(10),
  purpose: z.enum(OTP_PURPOSES),
});

export type OtpVerifyInput = z.infer<typeof otpVerifySchema>;

/**
 * Ask for a password reset.
 *
 * The response never says whether the account exists — see the note on the
 * mutation itself.
 */
export const passwordResetRequestSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email address or phone number'),
});

export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;

/**
 * Set a new password with a code that was sent to the account.
 */
export const passwordResetCompleteSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email address or phone number'),
  code: z.string().trim().min(6, 'Enter the reset code').max(64),
  newPassword: passwordSchema,
});

export type PasswordResetCompleteInput = z.infer<typeof passwordResetCompleteSchema>;

/** Set a new password with a token from a reset link. */
export const passwordResetLinkCompleteSchema = z.object({
  token: z.string().trim().min(32, 'This reset link is invalid or has expired.').max(256),
  newPassword: passwordSchema,
});

export type PasswordResetLinkCompleteInput = z.infer<typeof passwordResetLinkCompleteSchema>;

/** Submit identity documents for KYC review. */
export const kycSubmissionSchema = z.object({
  nationalIdNumber: z
    .string()
    .trim()
    .min(4, 'National ID number is required')
    .max(32, 'National ID number is too long'),
  idDocumentUrl: z.string().min(1, 'Upload a clear scan of your ID'),
  proofOfAddressUrl: z.string().min(1, 'Upload proof of address'),
});

export type KycSubmissionInput = z.infer<typeof kycSubmissionSchema>;

/** Create an agency. */
export const createAgencySchema = z.object({
  name: shortTextSchema,
  description: z.string().trim().max(2000).optional(),
  contactEmail: emailSchema,
  contactPhone: ugandanPhoneSchema,
  address: z.string().trim().max(300).optional(),
  district: z.enum(DISTRICTS).optional(),
  commissionRate: percentageSchema.default(5),
  logoUrl: optionalUrlSchema,
});

export type CreateAgencyInput = z.infer<typeof createAgencySchema>;

/** Update an agency. */
export const updateAgencySchema = createAgencySchema.partial().extend({
  isActive: z.boolean().optional(),
});

export type UpdateAgencyInput = z.infer<typeof updateAgencySchema>;

/** Invite an agent into an agency. */
export const inviteAgentSchema = z.object({
  agencyId: idSchema,
  email: emailSchema,
  phone: ugandanPhoneSchema,
  fullName: fullNameSchema,
  title: z.string().trim().max(80).optional(),
  canManageListings: z.boolean().default(false),
  canManageTeam: z.boolean().default(false),
});

export type InviteAgentInput = z.infer<typeof inviteAgentSchema>;

/** Change an agent's role or permissions inside an agency. */
export const updateAgentPermissionsSchema = z.object({
  agentProfileId: idSchema,
  roles: z.array(z.enum(AGENCY_ROLES)).min(1),
  canManageListings: z.boolean().optional(),
  canManageTeam: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateAgentPermissionsInput = z.infer<typeof updateAgentPermissionsSchema>;
