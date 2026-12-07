/**
 * Agency management schemas.
 *
 * These cover the parts of an agency's own administration — its profile, its
 * branding, its verification, its commission rules and its team — as opposed
 * to the account-level schemas in `user.ts`.
 *
 * Every schema here is partial-by-default where an update is concerned: a
 * field the client did not send is left alone rather than blanked.
 */
import { z } from 'zod';

import { AGENCY_ROLES, DISTRICTS } from '@webinfo-net/shared';

import {
  emailSchema,
  idSchema,
  longTextSchema,
  percentageSchema,
  shortTextSchema,
  ugandanPhoneSchema,
} from './common.js';

/**
 * The colours an agency may brand itself with.
 *
 * Hex only, and only six digits, because these end up in a `style` attribute
 * and in the generated PDF headers. A shorter or named colour would either be
 * dropped or would let arbitrary text into an attribute.
 */
const hexColourSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Enter a colour as six hex digits, e.g. #1F6F5C');

/** The roles an agency owner may hand out inside the agency. */
export const ASSIGNABLE_AGENCY_ROLES = [
  'agency-owner',
  'agency-admin',
  'agency-manager',
  'agent',
  'property-manager',
] as const;

export type AssignableAgencyRole = (typeof ASSIGNABLE_AGENCY_ROLES)[number];

/**
 * Update the agency's public profile.
 *
 * The name is not editable here — changing an agency's name changes its
 * identity, and that goes through the platform so the slug can be reissued.
 */
export const updateAgencyProfileSchema = z.object({
  description: z.string().trim().max(2000, 'Description is too long').optional(),
  contactEmail: emailSchema.optional(),
  contactPhone: ugandanPhoneSchema.optional(),
  address: z.string().trim().max(300).optional(),
  district: z.enum(DISTRICTS).optional(),
  websiteUrl: z.union([z.url('Enter a valid URL'), z.literal('')]).optional(),
  yearEstablished: z
    .number()
    .int()
    .min(1900, 'Enter a valid year')
    .max(new Date().getUTCFullYear(), 'The year cannot be in the future')
    .optional(),
  registrationNumber: z.string().trim().max(60).optional(),
});

export type UpdateAgencyProfileInput = z.infer<typeof updateAgencyProfileSchema>;

/**
 * Update the agency's logo and branding colours.
 *
 * The logo is a URL rather than an upload because the upload itself goes
 * through the media pipeline, which hands back the URL that is set here.
 */
export const updateAgencyBrandingSchema = z.object({
  logoUrl: z.union([z.url('Enter a valid URL'), z.literal('')]).optional(),
  coverImageUrl: z.union([z.url('Enter a valid URL'), z.literal('')]).optional(),
  primaryColour: hexColourSchema.optional(),
  secondaryColour: hexColourSchema.optional(),
  tagline: z.string().trim().max(120, 'Tagline is too long').optional(),
});

export type UpdateAgencyBrandingInput = z.infer<typeof updateAgencyBrandingSchema>;

/**
 * The documents an agency submits to be verified.
 *
 * A verification request is only accepted once every document is present,
 * because a request that is missing its registration certificate would only
 * bounce later.
 */
export const verificationRequestSchema = z.object({
  registrationNumber: z
    .string()
    .trim()
    .min(2, 'Registration number is required')
    .max(60, 'Registration number is too long'),
  registrationDocumentUrl: z.string().min(1, 'Upload your registration certificate'),
  taxDocumentUrl: z.string().min(1, 'Upload your tax certificate'),
  idDocumentUrl: z.string().min(1, 'Upload a director’s identity document'),
  notes: longTextSchema.optional(),
});

export type VerificationRequestInput = z.infer<typeof verificationRequestSchema>;

/**
 * The commission rules an agency operates under.
 *
 * The agent rate is the share of the agency rate that goes to the agent, so
 * the two are kept as one pair: an agency rate of 5% and an agent rate of 3%
 * means the agent takes 3% of the deal and the agency keeps the rest of its
 * 5%.
 *
 * Every field but the two rates may be left out, and a field left out is left
 * as it stands rather than reset — the backend keeps the agency's current
 * setting for it.
 */
export const commissionSettingsSchema = z
  .object({
    /** The headline rate the agency charges, from 0 to 100. */
    agencyRate: percentageSchema,
    /** The share of the agency rate that goes to the agent, from 0 to 100. */
    agentRate: percentageSchema,
    /** Whether the agent rate applies to sales. */
    appliesToSale: z.boolean().optional(),
    /** Whether the agent rate applies to rent. */
    appliesToRent: z.boolean().optional(),
    /** Whether the agent rate applies to leases. */
    appliesToLease: z.boolean().optional(),
    /** How long a commission stays payable before it lapses, in days. */
    payoutDays: z.number().int().min(0).max(365).optional(),
    /** Whether the agency is charged a referral cut. */
    referralEnabled: z.boolean().optional(),
    /** The referral cut, as a percentage of the agency rate. */
    referralRate: percentageSchema.optional(),
  })
  .refine((settings) => settings.agentRate <= settings.agencyRate, {
    message: "The agent's share cannot be more than the agency's rate",
    path: ['agentRate'],
  })
  .refine(
    (settings) =>
      settings.referralEnabled === undefined ||
      settings.referralRate === undefined ||
      settings.referralRate > 0,
    {
      message: 'Enter a referral rate greater than zero',
      path: ['referralRate'],
    },
  );

export type CommissionSettingsInput = z.infer<typeof commissionSettingsSchema>;

/**
 * Change a team member's role and permissions.
 *
 * `agencyRole` and `scope` are set together because the two answer the same
 * question — what may this person see and do.
 */
export const updateTeamMemberSchema = z.object({
  agencyRole: z.enum(ASSIGNABLE_AGENCY_ROLES).optional(),
  scope: z.enum(['agency', 'assigned']).optional(),
  canManageListings: z.boolean().optional(),
  canManageTeam: z.boolean().optional(),
  isActive: z.boolean().optional(),
  title: z.string().trim().max(80).optional(),
});

export type UpdateTeamMemberInput = z.infer<typeof updateTeamMemberSchema>;

/**
 * Invite somebody into the agency.
 *
 * The role is checked against the assignable list rather than the wider
 * `AGENCY_ROLES`, because an owner cannot hand out a platform role.
 */
export const inviteTeamMemberSchema = z.object({
  email: emailSchema,
  phone: ugandanPhoneSchema,
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  agencyRole: z.enum(ASSIGNABLE_AGENCY_ROLES).default('agent'),
  scope: z.enum(['agency', 'assigned']).default('agency'),
  canManageListings: z.boolean().default(false),
  canManageTeam: z.boolean().default(false),
});

export type InviteTeamMemberInput = z.infer<typeof inviteTeamMemberSchema>;

/**
 * Assign a listing to a team member.
 *
 * Either the listing or the assignee may be given, but not both — the backend
 * needs to know which one is being changed.
 */
export const assignPropertySchema = z
  .object({
    propertyId: idSchema.optional(),
    assigneeUserId: idSchema.optional(),
    role: z.enum(['agent', 'property-manager', 'agency-manager']).default('agent'),
    isPrimary: z.boolean().default(true),
  })
  .refine((input) => Boolean(input.propertyId) !== Boolean(input.assigneeUserId), {
    message: 'Give either a property or an assignee, not both',
    path: ['propertyId'],
  });

export type AssignPropertyInput = z.infer<typeof assignPropertySchema>;

/**
 * The filters a dashboard table may be narrowed by.
 *
 * The same shape drives the property inventory, the customer records, the
 * commission ledger and the payment reports, so that one table component can
 * serve all of them.
 */
export const dashboardFilterSchema = z.object({
  /** Free-text search across the row's searchable columns. */
  search: z.string().trim().max(120).optional(),
  /** The status or category the row is in. */
  status: z.string().trim().max(40).optional(),
  /** The agent the row belongs to. */
  agentId: idSchema.optional(),
  /** The month the row falls in, as `YYYY-MM`. */
  month: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}$/, 'Enter the month as YYYY-MM')
    .optional(),
  /** The column the table is sorted by. */
  sortBy: z.string().trim().max(40).optional(),
  /** Which way the table is sorted. */
  sortDirection: z.enum(['asc', 'desc']).optional(),
});

export type DashboardFilterInput = z.infer<typeof dashboardFilterSchema>;

/**
 * A row of the payment report.
 *
 * The report is a ledger, so every amount carries the currency it was paid
 * in — a report that added dollars to shillings would be worse than no
 * report.
 */
export const paymentReportRowSchema = z.object({
  reference: shortTextSchema,
  paidAt: z.number().int().nonnegative(),
  customerName: z.string().trim().max(160),
  propertyTitle: z.string().trim().max(200),
  agentName: z.string().trim().max(160),
  amount: z.number().int().nonnegative(),
  currency: z.string().trim().length(3),
  method: z.string().trim().max(40),
  status: z.string().trim().max(40),
});

export type PaymentReportRow = z.infer<typeof paymentReportRowSchema>;

/**
 * The reason an agency is not verified.
 *
 * Used by the platform review screen, where a refusal has to tell the agency
 * what to fix.
 */
export const verificationDecisionSchema = z.object({
  verificationId: idSchema,
  decision: z.enum(['approved', 'rejected']),
  reviewNotes: z.string().trim().max(1000).optional(),
});

export type VerificationDecisionInput = z.infer<typeof verificationDecisionSchema>;

/**
 * The roles an agency member may hold.
 *
 * Re-exported from here so that a screen that only deals with agency
 * administration does not have to reach into the account-level module.
 */
export const AGENCY_ASSIGNABLE_ROLES = AGENCY_ROLES;
