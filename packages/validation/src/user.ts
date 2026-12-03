/**
 * User, agent and agency schemas.
 */
import { z } from 'zod';

import { AGENCY_ROLES, DISTRICTS } from '@webinfo-net/shared';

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

/** Update the mutable parts of a user profile. */
export const updateProfileSchema = z.object({
  fullName: fullNameSchema.optional(),
  phone: ugandanPhoneSchema.optional(),
  avatarUrl: optionalUrlSchema,
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Change a password. */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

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
