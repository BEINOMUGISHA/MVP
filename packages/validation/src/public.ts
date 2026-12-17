/**
 * Schemas for the public website's own forms.
 *
 * The public site is deliberately low-friction: a visitor can browse with no
 * account, so the enquiry and contact forms ask for the minimum needed to
 * reply. These schemas are shared by the web forms and the Convex mutations,
 * so the two can never disagree about what a valid submission looks like.
 */
import { z } from 'zod';
import { APP_LOCALES } from '@webinfo-net/shared';

import {
  emailSchema,
  fullNameSchema,
  idSchema,
  longTextSchema,
  passwordSchema,
  shortTextSchema,
  ugandanPhoneSchema,
} from './common.js';
import { SELF_SERVICE_ROLES } from './user.js';

/** The kinds of message the public site can send. */
export const CONTACT_MESSAGE_KINDS = [
  'contact',
  'support',
  'agency-application',
  'general',
] as const;

export type ContactMessageKind = (typeof CONTACT_MESSAGE_KINDS)[number];

/**
 * A message sent through the contact or support form.
 *
 * A phone number is optional but, when given, must be a valid Ugandan number —
 * that is how the support team reaches most people on the platform.
 */
export const contactMessageSchema = z.object({
  kind: z.enum(CONTACT_MESSAGE_KINDS).default('contact'),
  name: fullNameSchema,
  email: emailSchema,
  phone: ugandanPhoneSchema.optional(),
  subject: shortTextSchema.optional(),
  message: z.string().trim().min(10, 'Tell us a little more, at least 10 characters').max(5000),
  /** Free-form context, e.g. the listing the visitor was looking at. */
  context: longTextSchema.optional(),
});

export type ContactMessageInput = z.infer<typeof contactMessageSchema>;

/**
 * An enquiry about a listing, sent without an account.
 *
 * Anonymous enquiries are the norm on a public marketplace: the visitor wants
 * to know the price and arrange a viewing, not create an account first.
 */
export const publicInquirySchema = z.object({
  propertyId: idSchema,
  name: fullNameSchema,
  email: emailSchema,
  phone: ugandanPhoneSchema.optional(),
  message: z
    .string()
    .trim()
    .min(10, 'Tell the agent a little more, at least 10 characters')
    .max(2000),
  contactPreference: z.enum(['phone', 'email', 'whatsapp']).default('phone'),
});

export type PublicInquiryInput = z.infer<typeof publicInquirySchema>;

/**
 * Sign in with an email address and a password.
 */
export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password'),
});

export type SignInInput = z.infer<typeof signInSchema>;

/**
 * Create an account.
 *
 * A customer account exists so a visitor can save properties and get alerts.
 * An agent account is the first step towards joining an agency.
 *
 * The role a person picks for themselves is limited to the roles that carry
 * no authority inside an agency. Agency staff roles — owner, admin, manager —
 * are deliberately absent: nobody may make themselves one of those.
 */
export const registerSchema = z.object({
  fullName: fullNameSchema,
  email: emailSchema,
  phone: ugandanPhoneSchema,
  password: passwordSchema,
  role: z.enum(SELF_SERVICE_ROLES).default('customer'),
  preferredLanguage: z.enum(APP_LOCALES).default('en'),
  acceptedTerms: z.literal(true, { error: 'You must accept the terms to continue' }),
});

export type RegisterInput = z.infer<typeof registerSchema>;

/**
 * Ask for a password reset link.
 */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/**
 * Whether a `YYYY-MM-DD` date has already passed.
 *
 * A viewing cannot be arranged for yesterday, so the check has to happen on
 * the server as well as in the date picker — otherwise a hand-edited request
 * can book a slot that has already gone.
 */
function isInThePast(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) return true;

  const now = new Date();
  const startOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());

  return date.getTime() < startOfToday;
}

/**
 * Book a viewing on a listing.
 *
 * The visitor chooses a slot and leaves contact details; the agency confirms
 * the exact time.
 */
export const bookViewingSchema = z.object({
  propertyId: idSchema,
  name: fullNameSchema,
  email: emailSchema,
  phone: ugandanPhoneSchema,
  /** Preferred date, as `YYYY-MM-DD`. */
  preferredDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a date')
    .refine((value) => !isInThePast(value), 'Choose a date that is not in the past'),
  /** Preferred time of day. */
  preferredSlot: z.enum(['morning', 'afternoon', 'evening']),
  notes: z.string().trim().max(1000).optional(),
});

export type BookViewingInput = z.infer<typeof bookViewingSchema>;

/**
 * The bodies the public web app posts.
 *
 * The forms post a wrapper around the input — `{ propertyId, input }` for a
 * listing, `{ input }` for everything else — and these schemas describe
 * exactly those shapes. They are checked by the web app's API routes before
 * anything else happens, so a malformed submission is rejected as the
 * client's mistake rather than as an outage.
 */
export const publicInquiryRequestSchema = z.object({
  propertyId: idSchema,
  input: publicInquirySchema.omit({ propertyId: true }),
});

export type PublicInquiryRequest = z.infer<typeof publicInquiryRequestSchema>;

export const bookViewingRequestSchema = z.object({
  input: bookViewingSchema,
});

export type BookViewingRequest = z.infer<typeof bookViewingRequestSchema>;

export const contactMessageRequestSchema = z.object({
  input: contactMessageSchema,
});

export type ContactMessageRequest = z.infer<typeof contactMessageRequestSchema>;

export const signInRequestSchema = z.object({
  input: signInSchema,
});

export type SignInRequest = z.infer<typeof signInRequestSchema>;

export const registerRequestSchema = z.object({
  input: registerSchema,
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
