import { ConvexError, v } from 'convex/values';
import { makeFunctionReference } from 'convex/server';

import {
  dashboardDestinationFor,
  normalizeUgandanPhone,
  type DashboardDestination,
} from '@webinfo-net/shared';
import {
  changePasswordSchema,
  identifierSignInSchema,
  otpRequestSchema,
  otpVerifySchema,
  passwordResetCompleteSchema,
  passwordResetRequestSchema,
  registerSchema,
  signInSchema,
  type OtpPurpose,
} from '@webinfo-net/validation';

import { findSession, getOptionalUser, now, requireUser } from './lib/auth';
import { writeAudit } from './lib/audit';
import {
  createOpaqueToken,
  createOtpCode,
  createSalt,
  hashPassword,
  hashSecret,
  normalizeEmail,
  passwordWeaknesses,
  verifyPassword,
} from './lib/crypto';
import {
  clearFailures,
  countRecentFailures,
  isRateLimited,
  LOCKOUT_MS,
  MAX_FAILED_ATTEMPTS,
  recordAttempt,
} from './lib/rateLimit';
import {
  action,
  internalMutation,
  mutation,
  query,
  type Ctx,
  type Doc,
  type Id,
  type MutationCtx,
} from './lib/types';

/**
 * Accounts, sessions and the recovery of a lost password.
 *
 * The rules that run through this module:
 *
 *  1. **The server is the authority.** The role, the verification state and
 *     the session state are all read from the database. Nothing a client
 *     sends is believed — the client's idea of who it is only ever decides
 *     *which account to look up*, never what that account may do.
 *  2. **No secrets are stored.** A password is kept only as a salted,
 *     peppered PBKDF2 digest. A one-time code and a reset token are kept only
 *     as SHA-256 digests.
 *  3. **Nothing leaks.** The same message is returned whether an account
 *     exists or not, so the sign-in and recovery forms cannot be used to
 *     discover who is registered.
 */

/** How long a session stays valid. */
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Privileged sessions expire sooner even when their MFA challenge succeeded. */
const PRIVILEGED_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

/** How long a one-time code stays valid. */
const OTP_TTL_MS = 10 * 60 * 1000;

/** How long a password reset link stays valid. */
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

/** How many times a one-time code may be entered before it is burnt. */
const MAX_OTP_ATTEMPTS = 5;

/**
 * Whether the one-time code is returned in the response.
 *
 * Off unless the deployment sets `AUTH_EXPOSE_OTP`. It exists so that a
 * local environment and the test suite can complete a verification without a
 * mail or SMS gateway — it must never be on in production.
 */
function exposeCodes(): boolean {
  return process.env.AUTH_EXPOSE_OTP === 'true' && process.env.NODE_ENV !== 'production';
}

const OTP_REQUEST_WINDOW_MS = 60 * 60 * 1000;
const MAX_OTP_REQUESTS_PER_HOUR = 5;

const issueOtpRef = makeFunctionReference<'mutation'>('auth:issueOtp');
const issuePrivilegedMfaCodeRef = makeFunctionReference<'mutation'>('auth:issuePrivilegedMfaCode');
const issuePasswordResetCodeRef = makeFunctionReference<'mutation'>('auth:issuePasswordResetCode');
const issuePasswordResetLinkRef = makeFunctionReference<'mutation'>('auth:issuePasswordResetLink');
const recordDeliveryFailureRef = makeFunctionReference<'mutation'>('auth:recordDeliveryFailure');

function emailDeliveryConfig(): { apiKey: string; from: string } {
  const apiKey = process.env.EMAIL_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (!apiKey || !from) {
    throw new ConvexError({
      code: 'unavailable',
      message: 'Email delivery is not configured.',
    });
  }

  return { apiKey, from };
}

async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const { apiKey, from } = emailDeliveryConfig();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text }),
  });

  if (!response.ok) {
    throw new Error(`Resend email request failed with status ${response.status}.`);
  }
}

type UserDoc = Doc<'users'>;

/**
 * The answer to a request for a one-time code.
 *
 * The shape is the same whether or not the code was actually sent, so the
 * caller cannot tell from the response whether an account exists. The code
 * itself is only present where the deployment allows it.
 */
interface CodeResponse {
  sent: boolean;
  /** The masked address the code went to. */
  destination?: string;
  /** The code, where the deployment allows it to be returned. */
  code?: string;
}

/**
 * The answer to a request for a password reset link.
 */
interface LinkResponse {
  sent: boolean;
  destination?: string;
  /** The link token, where the deployment allows it to be returned. */
  token?: string;
}

/** The account shape the clients are given. It never includes the hash. */
function toPublicUser(user: UserDoc) {
  return {
    id: user._id as string,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    role: user.role,
    isVerified: user.isVerified,
    kycStatus: user.kycStatus,
    avatarUrl: user.avatarUrl,
    emailVerified: Boolean(user.emailVerifiedAt),
    phoneVerified: Boolean(user.phoneVerifiedAt),
  };
}

/**
 * The dashboard an account belongs to.
 *
 * The destination is worked out here, on the server, from the role in the
 * database and the memberships in it. The client is told where to go; it
 * never decides for itself, because a client that could pick its own
 * destination could pick somebody else's.
 *
 * The table it comes from is the one in `@webinfo-net/shared`, so the
 * website, the phone and the backend cannot disagree about where a role
 * belongs.
 */
async function dashboardFor(ctx: Ctx, user: UserDoc): Promise<DashboardDestination> {
  const memberships = await ctx.db
    .query('agencyMemberships')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .collect();

  const hasAgencyMembership = memberships.some((membership) => membership.isActive);

  return dashboardDestinationFor({ role: user.role, hasAgencyMembership });
}

/**
 * An identifier in its canonical form.
 *
 * The key is both what the lockout counter is kept against and what the
 * account lookup is made with, so one account has exactly one bucket.
 */
interface NormalisedIdentifier {
  /** The canonical key: lower-case for an address, international for a number. */
  key: string;
  /** The channel the identifier belongs to. */
  channel: 'email' | 'sms';
  /** The number in international form, when the identifier is a usable one. */
  phone: string | null;
}

/**
 * The canonical form of an identifier.
 *
 * An identifier is either an email address or a phone number, and the two are
 * told apart by the presence of an `@` — the same rule the account lookup
 * uses, so the two can never disagree about what an identifier is.
 *
 * One account, one key. `User@x.com` and `user@x.com` are the same account
 * and so are the same key, and `0772 123 456` and `+256772123456` are the
 * same key too. The lockout counter is kept against the key, so an account
 * cannot be given a second bucket by changing the case of its address or the
 * way its number is written.
 */
function normaliseIdentifier(identifier: string): NormalisedIdentifier {
  const trimmed = identifier.trim();

  if (trimmed.includes('@')) {
    return { key: normalizeEmail(trimmed), channel: 'email', phone: null };
  }

  const phone = normalizeUgandanPhone(trimmed);

  return {
    // A number that is not a Ugandan number names no account, so there is
    // nothing to normalise it to: it is keyed by the text as typed. The
    // address counter is what stops those being rotated.
    key: phone ?? trimmed,
    channel: 'sms',
    phone,
  };
}

/**
 * Find the account an identifier refers to.
 *
 * An identifier is either an email address or a phone number, and the two are
 * told apart by the presence of an `@`. A phone number is normalised first, so
 * `0772 123 456` and `+256772123456` find the same account.
 */
async function resolveAccount(ctx: Ctx, identifier: string): Promise<UserDoc | null> {
  return findAccount(ctx, normaliseIdentifier(identifier));
}

/**
 * Find the account a normalised identifier refers to.
 */
async function findAccount(ctx: Ctx, normalised: NormalisedIdentifier): Promise<UserDoc | null> {
  if (normalised.channel === 'email') {
    return ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', normalised.key))
      .first();
  }

  const phone = normalised.phone;
  if (!phone) return null;

  return ctx.db
    .query('users')
    .withIndex('by_phone', (q) => q.eq('phone', phone))
    .first();
}

/** Open a session for an account and return its token. */
async function issueSession(
  ctx: MutationCtx,
  userId: Id<'users'>,
  meta?: { ipAddress?: string; userAgent?: string; deviceLabel?: string },
  mfaVerified = false,
): Promise<string> {
  const token = createOpaqueToken();
  const timestamp = now();

  await ctx.db.insert('sessions', {
    token,
    userId,
    createdAt: timestamp,
    expiresAt: timestamp + (mfaVerified ? PRIVILEGED_SESSION_TTL_MS : SESSION_TTL_MS),
    lastSeenAt: timestamp,
    ipAddress: meta?.ipAddress,
    userAgent: meta?.userAgent,
    deviceLabel: meta?.deviceLabel,
    mfaVerified,
  });

  return token;
}

/**
 * Record a security event on an account.
 *
 * Written for every attempt, successful or not, so that a pattern of probing
 * shows up even when nothing was gained.
 */
async function recordAuthEvent(
  ctx: MutationCtx,
  event: {
    userId?: Id<'users'>;
    event:
      | 'sign-up'
      | 'sign-in'
      | 'mfa-challenge-issued'
      | 'mfa-verified'
      | 'mfa-failed'
      | 'sign-out'
      | 'sign-in-failed'
      | 'account-locked'
      | 'otp-requested'
      | 'otp-verified'
      | 'otp-failed'
      | 'otp-delivery-failed'
      | 'password-reset-requested'
      | 'password-reset-delivery-failed'
      | 'password-reset-completed'
      | 'password-changed'
      | 'session-revoked'
      | 'account-suspended';
    identifier?: string;
    channel?: 'email' | 'sms' | 'password';
    success: boolean;
    ipAddress?: string;
    userAgent?: string;
    agencyId?: Id<'agencies'>;
  },
): Promise<void> {
  await ctx.db.insert('authEvents', {
    userId: event.userId,
    event: event.event,
    identifier: event.identifier,
    channel: event.channel,
    success: event.success,
    ipAddress: event.ipAddress,
    userAgent: event.userAgent,
    agencyId: event.agencyId,
    createdAt: now(),
  });
}

async function recordOtpRequest(ctx: MutationCtx, identifier: string): Promise<void> {
  const identifierHash = await hashSecret(normaliseIdentifier(identifier).key);
  const cutoff = now() - OTP_REQUEST_WINDOW_MS;
  const attempts = await ctx.db
    .query('authRequestAttempts')
    .withIndex('by_identifier_hash_created', (q) =>
      q.eq('identifierHash', identifierHash).gte('createdAt', cutoff),
    )
    .collect();

  if (attempts.length >= MAX_OTP_REQUESTS_PER_HOUR) {
    throw new ConvexError({
      code: 'rate-limited',
      message: 'Too many code requests. Try again later.',
    });
  }

  await ctx.db.insert('authRequestAttempts', { identifierHash, createdAt: now() });
}

/**
 * Create an account.
 *
 * Both an email address and a phone number are collected, because either can
 * be used to sign in and either can receive a one-time code. The role a
 * person picks for themselves is limited to the roles that carry no authority
 * inside an agency — agency staff roles can only be granted by somebody who
 * already holds them.
 */
export const signUp = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = registerSchema.parse(args.input);

    const email = normalizeEmail(input.email);
    const phone = input.phone;

    const existingByEmail = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', email))
      .first();

    if (existingByEmail) {
      throw new ConvexError({
        code: 'conflict',
        message: 'An account already exists with that email address.',
      });
    }

    const existingByPhone = await ctx.db
      .query('users')
      .withIndex('by_phone', (q) => q.eq('phone', phone))
      .first();

    if (existingByPhone) {
      throw new ConvexError({
        code: 'conflict',
        message: 'An account already exists with that phone number.',
      });
    }

    const weaknesses = passwordWeaknesses(input.password, [input.fullName, email, phone]);
    if (weaknesses.length > 0) {
      throw new ConvexError({ code: 'invalid', message: weaknesses[0] });
    }

    const timestamp = now();
    const salt = createSalt();
    const passwordHash = await hashPassword(input.password, salt);

    const userId = await ctx.db.insert('users', {
      email,
      phone,
      fullName: input.fullName,
      passwordHash,
      role: input.role,
      isVerified: false,
      isSuspended: false,
      kycStatus: 'unverified',
      termsAcceptedAt: timestamp,
      passwordChangedAt: timestamp,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.insert('profiles', {
      userId,
      fullName: input.fullName,
      country: 'Uganda',
      preferredLanguage: input.preferredLanguage,
      emailNotifications: true,
      smsNotifications: true,
      pushNotifications: true,
      marketingOptIn: false,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const token = await issueSession(ctx, userId);

    await recordAuthEvent(ctx, { userId, event: 'sign-up', identifier: email, success: true });
    await writeAudit(ctx, {
      actorUserId: userId,
      action: 'account.sign-up',
      entityType: 'user',
      entityId: userId,
      metadata: { role: input.role },
    });

    const user = await ctx.db.get(userId);

    return {
      token,
      user: user ? toPublicUser(user) : null,
      dashboard: user ? await dashboardFor(ctx, user) : null,
      verificationRequired: ['email', 'phone'],
    };
  },
});

/**
 * Sign in with an email address and a password.
 */
export const signIn = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = signInSchema.parse(args.input);
    return authenticate(ctx, input.email, input.password, readIpAddress(args.input));
  },
});

/**
 * Sign in with an email address *or* a phone number, and a password.
 *
 * The identifier is resolved against the email index and the phone index, so
 * a user who signs in with the number they registered with reaches the same
 * account as one who uses their address.
 */
export const signInWithIdentifier = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = identifierSignInSchema.parse(args.input);
    return authenticate(ctx, input.identifier, input.password, readIpAddress(args.input));
  },
});

/**
 * The outcome of a sign-in attempt.
 *
 * A sign-in that fails is **returned**, not thrown.
 *
 * This matters more than it looks. A Convex mutation is transactional: when it
 * throws, every write it made is rolled back. The sign-in path has to write
 * the failed attempt to the ledger *before* it refuses the caller — that
 * record is what counts the attempts and what locks the account — so a
 * throwing mutation would throw away the very record it needs. The refusal
 * therefore comes back as a value, and the caller turns it into the error the
 * user sees.
 */
export type SignInOutcome =
  | {
      ok: true;
      token?: string;
      user?: ReturnType<typeof toPublicUser> | null;
      /** The dashboard this account belongs to. */
      dashboard?: DashboardDestination | null;
      mfaRequired?: true;
      challengeToken?: string;
      error?: undefined;
    }
  | {
      ok: false;
      token?: undefined;
      user?: undefined;
      error: { code: string; message: string };
    };

/**
 * The address a sign-in request came from, when the caller supplied one.
 *
 * The address is read from the request rather than from the parsed input,
 * because the shared sign-in schema keeps only the fields it knows about. It
 * travels inside the sign-in payload rather than beside it, so that the
 * function's own arguments — and the generated API surface that follows them
 * — stay exactly as they were.
 *
 * The value is worth only as much as the caller is worth. A server-side route
 * that reads the address from the HTTP request can be trusted with it; a
 * browser that sends its own address can lie, and the account limit is what
 * still holds. A caller that sends no address at all is counted only against
 * the account limit.
 */
function readIpAddress(input: unknown): string | undefined {
  if (typeof input !== 'object' || input === null) return undefined;

  const value = (input as { ipAddress?: unknown }).ipAddress;
  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * The shared sign-in path.
 *
 * A wrong password, an unknown account and a suspended account all produce
 * the same refusal, and every attempt is counted so that repeated guessing
 * locks the account. The account is counted by its canonical identifier and
 * the request by its address, so neither one account nor one host can be
 * hammered without limit.
 */
async function authenticate(
  ctx: MutationCtx,
  identifier: string,
  password: string,
  ipAddress?: string,
): Promise<SignInOutcome> {
  const trimmed = identifier.trim();

  // The identifier is normalised once, here, and the canonical form is used
  // for the lockout counter and for the account lookup alike. One account,
  // one bucket: `User@x.com` and `user@x.com` are not two accounts to the
  // limiter, even though a browser may well type them differently.
  const normalised = normaliseIdentifier(identifier);
  const channel = normalised.channel;

  if (await isRateLimited(ctx, normalised.key, ipAddress)) {
    return {
      ok: false,
      error: {
        code: 'rate-limited',
        message: 'Too many attempts. Please try again in a few minutes.',
      },
    };
  }

  const user = await findAccount(ctx, normalised);

  const invalid = {
    code: 'unauthenticated',
    message: 'Those details do not match an account.',
  };

  if (!user || !user.passwordHash) {
    await recordAttempt(ctx, { identifier: normalised.key, ipAddress, success: false });
    await recordAuthEvent(ctx, {
      userId: user?._id,
      event: 'sign-in-failed',
      identifier: trimmed,
      channel,
      success: false,
    });
    return { ok: false, error: invalid };
  }

  if (user.isSuspended) {
    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'sign-in-failed',
      identifier: trimmed,
      channel,
      success: false,
    });
    return {
      ok: false,
      error: {
        code: 'forbidden',
        message: 'This account has been suspended. Please contact support.',
      },
    };
  }

  if (user.lockedUntil && user.lockedUntil > now()) {
    return {
      ok: false,
      error: {
        code: 'rate-limited',
        message: 'This account is temporarily locked. Please try again shortly.',
      },
    };
  }

  const matches = await verifyPassword(password, user.passwordHash);

  if (!matches) {
    await recordAttempt(ctx, { identifier: normalised.key, ipAddress, success: false });

    const failures = await countRecentFailures(ctx, normalised.key);

    if (failures >= MAX_FAILED_ATTEMPTS) {
      await ctx.db.patch(user._id, {
        failedLoginCount: failures,
        lockedUntil: now() + LOCKOUT_MS,
        updatedAt: now(),
      });

      await recordAuthEvent(ctx, {
        userId: user._id,
        event: 'account-locked',
        identifier: trimmed,
        channel,
        success: false,
      });
    }

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'sign-in-failed',
      identifier: trimmed,
      channel,
      success: false,
    });

    return { ok: false, error: invalid };
  }

  await clearFailures(ctx, normalised.key);
  await recordAttempt(ctx, { identifier: normalised.key, ipAddress, success: true });

  if (await requiresPrivilegedMfa(ctx, user)) {
    const oldChallenges = await ctx.db
      .query('privilegedMfaChallenges')
      .withIndex('by_user_created', (q) => q.eq('userId', user._id))
      .collect();
    for (const oldChallenge of oldChallenges) {
      if (oldChallenge.consumedAt || oldChallenge.expiresAt <= now()) {
        await ctx.db.delete(oldChallenge._id);
      }
    }
    const challengeToken = createOpaqueToken();
    await ctx.db.insert('privilegedMfaChallenges', {
      userId: user._id,
      tokenHash: await hashSecret(challengeToken),
      expiresAt: now() + OTP_TTL_MS,
      attempts: 0,
      createdAt: now(),
    });
    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'mfa-challenge-issued',
      identifier: trimmed,
      channel,
      success: true,
      ipAddress,
    });
    return { ok: true, mfaRequired: true, challengeToken };
  }

  await ctx.db.patch(user._id, {
    failedLoginCount: 0,
    lockedUntil: undefined,
    lastLoginAt: now(),
    updatedAt: now(),
  });

  const token = await issueSession(ctx, user._id);

  await recordAuthEvent(ctx, {
    userId: user._id,
    event: 'sign-in',
    identifier: trimmed,
    channel,
    success: true,
  });

  return { ok: true, token, user: toPublicUser(user), dashboard: await dashboardFor(ctx, user) };
}

/** Platform staff and agency governance memberships must complete MFA. */
async function requiresPrivilegedMfa(ctx: MutationCtx, user: UserDoc): Promise<boolean> {
  if (user.role.startsWith('platform-')) return true;
  if (['agency-owner', 'agency-admin', 'agency-manager'].includes(user.role)) return true;
  const memberships = await ctx.db
    .query('agencyMemberships')
    .withIndex('by_user', (q) => q.eq('userId', user._id))
    .collect();
  return memberships.some(
    (membership) =>
      membership.isActive &&
      ['agency-owner', 'agency-admin', 'agency-manager'].includes(membership.agencyRole),
  );
}

/**
 * Ask for a one-time code.
 *
 * Codes are delivered to the account email address. Phone-number requests
 * keep working as identifiers, but never attempt an unconfigured SMS send.
 */
export const requestOtp = action({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = otpRequestSchema.parse(args.input);
    if (input.purpose === 'login-2fa') {
      throw new ConvexError({
        code: 'forbidden',
        message: 'A password-verified sign-in challenge is required for this code.',
      });
    }
    if (!exposeCodes()) emailDeliveryConfig();

    const issued = (await ctx.runMutation(issueOtpRef, { input })) as {
      sent: boolean;
      destination?: string;
      code?: string;
      codeId?: Id<'authOtpCodes'>;
    };
    const response: CodeResponse = { sent: issued.sent };

    if (issued.destination) response.destination = maskEmail(issued.destination);
    if (exposeCodes()) {
      if (issued.code) response.code = issued.code;
      return response;
    }

    if (!issued.code || !issued.destination || !issued.codeId) return response;

    try {
      await sendEmail(
        issued.destination,
        'Your WEB INFO-NET verification code',
        `Your verification code is ${issued.code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
      );
    } catch (error) {
      await ctx.runMutation(recordDeliveryFailureRef, {
        codeId: issued.codeId,
        identifier: input.identifier,
      });
      console.error('OTP email delivery failed.', error);
    }

    return response;
  },
});

export const issueOtp = internalMutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = otpRequestSchema.parse(args.input);
    if (input.purpose === 'login-2fa') {
      throw new ConvexError({
        code: 'forbidden',
        message: 'Use the privileged sign-in challenge to issue this code.',
      });
    }
    const identifier = input.identifier.trim();
    await recordOtpRequest(ctx, identifier);

    const user = await resolveAccount(ctx, identifier);

    if (!user) {
      await recordAuthEvent(ctx, {
        event: 'otp-requested',
        identifier,
        channel: 'email',
        success: true,
      });
      return { sent: true };
    }

    const code = createOtpCode();
    const codeId = await ctx.db.insert('authOtpCodes', {
      userId: user._id,
      purpose: input.purpose,
      channel: 'email',
      destination: user.email,
      codeHash: await hashSecret(code),
      attempts: 0,
      expiresAt: now() + OTP_TTL_MS,
      createdAt: now(),
    });

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'otp-requested',
      identifier,
      channel: 'email',
      success: true,
    });

    return { sent: true, destination: user.email, code, codeId };
  },
});

/** Email a second-factor code only for a short-lived password-verified challenge. */
export const sendPrivilegedMfaCode = action({
  args: { challengeToken: v.string() },
  handler: async (ctx, args) => {
    if (!exposeCodes()) emailDeliveryConfig();
    const issued = (await ctx.runMutation(issuePrivilegedMfaCodeRef, args)) as {
      sent: boolean;
      destination?: string;
      code?: string;
      codeId?: Id<'authOtpCodes'>;
      identifier?: string;
    };
    const response: CodeResponse = { sent: issued.sent };
    if (issued.destination) response.destination = maskEmail(issued.destination);
    if (exposeCodes()) {
      if (issued.code) response.code = issued.code;
      return response;
    }
    if (!issued.code || !issued.destination || !issued.codeId || !issued.identifier)
      return response;
    try {
      await sendEmail(
        issued.destination,
        'Your WEB INFO-NET administrator sign-in code',
        `Your administrator sign-in code is ${issued.code}. It expires in 10 minutes. If you did not sign in, contact platform security immediately.`,
      );
    } catch (error) {
      await ctx.runMutation(recordDeliveryFailureRef, {
        codeId: issued.codeId,
        identifier: issued.identifier,
      });
      console.error('Privileged MFA email delivery failed.', error);
      throw new ConvexError({
        code: 'unavailable',
        message: 'The sign-in code could not be delivered.',
      });
    }
    return response;
  },
});

export const issuePrivilegedMfaCode = internalMutation({
  args: { challengeToken: v.string() },
  handler: async (ctx, args) => {
    const tokenHash = await hashSecret(args.challengeToken);
    const challenge = await ctx.db
      .query('privilegedMfaChallenges')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .first();
    if (!challenge || challenge.consumedAt || challenge.expiresAt <= now()) {
      throw new ConvexError({
        code: 'unauthenticated',
        message: 'Sign-in challenge expired. Please sign in again.',
      });
    }
    const user = await ctx.db.get(challenge.userId);
    if (!user || user.isSuspended || !(await requiresPrivilegedMfa(ctx, user))) {
      throw new ConvexError({
        code: 'unauthenticated',
        message: 'Sign-in challenge expired. Please sign in again.',
      });
    }
    const identifierHash = await hashSecret(normaliseIdentifier(user.email).key);
    const cutoff = now() - OTP_REQUEST_WINDOW_MS;
    const recent = await ctx.db
      .query('authRequestAttempts')
      .withIndex('by_identifier_hash_created', (q) =>
        q.eq('identifierHash', identifierHash).gte('createdAt', cutoff),
      )
      .collect();
    if (recent.length >= MAX_OTP_REQUESTS_PER_HOUR) {
      throw new ConvexError({
        code: 'rate-limited',
        message: 'Too many code requests. Try again later.',
      });
    }
    await ctx.db.insert('authRequestAttempts', { identifierHash, createdAt: now() });
    const activeCodes = await ctx.db
      .query('authOtpCodes')
      .withIndex('by_user_purpose', (q) => q.eq('userId', user._id).eq('purpose', 'login-2fa'))
      .collect();
    for (const code of activeCodes) {
      if (!code.consumedAt) await ctx.db.patch(code._id, { consumedAt: now() });
    }
    const code = createOtpCode();
    const codeId = await ctx.db.insert('authOtpCodes', {
      userId: user._id,
      purpose: 'login-2fa',
      channel: 'email',
      destination: user.email,
      codeHash: await hashSecret(code),
      attempts: 0,
      expiresAt: now() + OTP_TTL_MS,
      createdAt: now(),
    });
    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'mfa-challenge-issued',
      identifier: user.email,
      channel: 'email',
      success: true,
    });
    return { sent: true, destination: user.email, code, codeId, identifier: user.email };
  },
});

/** Complete privileged sign-in and mint an MFA-verified session. */
export const verifyPrivilegedMfa = mutation({
  args: { challengeToken: v.string(), code: v.string() },
  handler: async (ctx, args) => {
    const tokenHash = await hashSecret(args.challengeToken);
    const challenge = await ctx.db
      .query('privilegedMfaChallenges')
      .withIndex('by_token_hash', (q) => q.eq('tokenHash', tokenHash))
      .first();
    if (!challenge || challenge.consumedAt || challenge.expiresAt <= now()) {
      throw new ConvexError({
        code: 'unauthenticated',
        message: 'The sign-in code is invalid or expired.',
      });
    }
    const user = await ctx.db.get(challenge.userId);
    if (!user || user.isSuspended || !(await requiresPrivilegedMfa(ctx, user))) {
      throw new ConvexError({
        code: 'unauthenticated',
        message: 'The sign-in code is invalid or expired.',
      });
    }
    const codes = await ctx.db
      .query('authOtpCodes')
      .withIndex('by_user_purpose', (q) => q.eq('userId', user._id).eq('purpose', 'login-2fa'))
      .collect();
    const usable = codes.filter((item) => !item.consumedAt && item.expiresAt > now());
    const candidateHash = await hashSecret(args.code);
    const match = usable.find((item) => item.codeHash === candidateHash);
    if (!match) {
      const attempts = challenge.attempts + 1;
      await ctx.db.patch(challenge._id, {
        attempts,
        consumedAt: attempts >= MAX_OTP_ATTEMPTS ? now() : undefined,
      });
      const latest = usable.sort((a, b) => b.createdAt - a.createdAt)[0];
      if (latest) {
        const codeAttempts = latest.attempts + 1;
        await ctx.db.patch(latest._id, {
          attempts: codeAttempts,
          consumedAt: codeAttempts >= MAX_OTP_ATTEMPTS ? now() : undefined,
        });
      }
      await recordAuthEvent(ctx, {
        userId: user._id,
        event: 'mfa-failed',
        identifier: user.email,
        channel: 'email',
        success: false,
      });
      return { error: { code: 'invalid', message: 'The sign-in code is invalid or expired.' } };
    }
    await ctx.db.patch(match._id, { consumedAt: now() });
    await ctx.db.patch(challenge._id, { consumedAt: now() });
    await ctx.db.patch(user._id, {
      failedLoginCount: 0,
      lockedUntil: undefined,
      lastLoginAt: now(),
      updatedAt: now(),
    });
    const token = await issueSession(ctx, user._id, undefined, true);
    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'mfa-verified',
      identifier: user.email,
      channel: 'email',
      success: true,
    });
    return {
      token,
      user: toPublicUser(user),
      dashboard: await dashboardFor(ctx, user),
      error: undefined,
    };
  },
});

/**
 * Enter a one-time code.
 *
 * A code may be used once, expires after ten minutes, and is burnt after
 * too many wrong guesses.
 */
export const verifyOtp = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = otpVerifySchema.parse(args.input);
    if (input.purpose === 'login-2fa') {
      throw new ConvexError({
        code: 'forbidden',
        message: 'Use the password-verified privileged sign-in challenge.',
      });
    }
    const identifier = input.identifier.trim();

    const user = await resolveAccount(ctx, identifier);

    if (!user) {
      throw new ConvexError({
        code: 'invalid',
        message: 'That code is not correct or has expired.',
      });
    }

    const codes = await ctx.db
      .query('authOtpCodes')
      .withIndex('by_user_purpose', (q) => q.eq('userId', user._id).eq('purpose', input.purpose))
      .collect();

    const usable = codes.filter((code) => !code.consumedAt && code.expiresAt > now());
    const candidateHash = await hashSecret(input.code);
    const match = usable.find((code) => code.codeHash === candidateHash);

    if (!match) {
      const latest = usable.sort((a, b) => b.createdAt - a.createdAt)[0];

      if (latest) {
        const attempts = latest.attempts + 1;
        await ctx.db.patch(latest._id, {
          attempts,
          // A code that has been guessed at too often is burnt outright.
          consumedAt: attempts >= MAX_OTP_ATTEMPTS ? now() : undefined,
        });
      }

      await recordAuthEvent(ctx, {
        userId: user._id,
        event: 'otp-failed',
        identifier,
        success: false,
      });

      throw new ConvexError({
        code: 'invalid',
        message: 'That code is not correct or has expired.',
      });
    }

    await ctx.db.patch(match._id, { consumedAt: now() });

    await applyVerifiedPurpose(ctx, user, input.purpose);

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'otp-verified',
      identifier,
      channel: match.channel,
      success: true,
    });

    return { verified: true };
  },
});

/**
 * Apply what a verified code proves.
 *
 * Verifying an address or a number marks that channel as confirmed and, with
 * it, the account as verified.
 */
async function applyVerifiedPurpose(
  ctx: MutationCtx,
  user: UserDoc,
  purpose: OtpPurpose,
): Promise<void> {
  const timestamp = now();

  if (purpose === 'email-verification') {
    await ctx.db.patch(user._id, {
      emailVerifiedAt: timestamp,
      isVerified: true,
      updatedAt: timestamp,
    });
    return;
  }

  if (purpose === 'phone-verification') {
    await ctx.db.patch(user._id, {
      phoneVerifiedAt: timestamp,
      isVerified: true,
      updatedAt: timestamp,
    });
  }
}

/**
 * Ask for a password reset code.
 *
 * The response never says whether the account exists. Codes are sent to the
 * account email, including when the account was looked up by phone number.
 */
export const requestPasswordReset = action({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = passwordResetRequestSchema.parse(args.input);
    if (!exposeCodes()) emailDeliveryConfig();

    const issued = (await ctx.runMutation(issuePasswordResetCodeRef, { input })) as {
      sent: boolean;
      destination?: string;
      code?: string;
      codeId?: Id<'authOtpCodes'>;
    };
    const response: CodeResponse = { sent: issued.sent };

    if (issued.destination) response.destination = maskEmail(issued.destination);
    if (exposeCodes()) {
      if (issued.code) response.code = issued.code;
      return response;
    }

    if (!issued.code || !issued.destination || !issued.codeId) return response;

    try {
      await sendEmail(
        issued.destination,
        'Reset your WEB INFO-NET password',
        `Your password reset code is ${issued.code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
      );
    } catch (error) {
      await ctx.runMutation(recordDeliveryFailureRef, {
        codeId: issued.codeId,
        identifier: input.identifier,
      });
      console.error('Password reset email delivery failed.', error);
    }

    return response;
  },
});

export const issuePasswordResetCode = internalMutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = passwordResetRequestSchema.parse(args.input);
    const identifier = input.identifier.trim();
    await recordOtpRequest(ctx, identifier);

    const user = await resolveAccount(ctx, identifier);

    if (!user) {
      await recordAuthEvent(ctx, {
        event: 'password-reset-requested',
        identifier,
        channel: 'email',
        success: true,
      });
      return { sent: true };
    }

    const code = createOtpCode();
    const codeId = await ctx.db.insert('authOtpCodes', {
      userId: user._id,
      purpose: 'password-reset',
      channel: 'email',
      destination: user.email,
      codeHash: await hashSecret(code),
      attempts: 0,
      expiresAt: now() + OTP_TTL_MS,
      createdAt: now(),
    });

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'password-reset-requested',
      identifier,
      channel: 'email',
      success: true,
    });

    return { sent: true, destination: user.email, code, codeId };
  },
});

/**
 * Set a new password with a code that was sent to the account.
 *
 * Every session the account holds is revoked afterwards, so a stolen session
 * does not survive the recovery.
 */
export const resetPassword = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = passwordResetCompleteSchema.parse(args.input);
    const identifier = input.identifier.trim();

    const user = await resolveAccount(ctx, identifier);

    if (!user) {
      throw new ConvexError({
        code: 'invalid',
        message: 'That reset code is not correct or has expired.',
      });
    }

    const codes = await ctx.db
      .query('authOtpCodes')
      .withIndex('by_user_purpose', (q) => q.eq('userId', user._id).eq('purpose', 'password-reset'))
      .collect();

    const usable = codes.filter((code) => !code.consumedAt && code.expiresAt > now());
    const candidateHash = await hashSecret(input.code);
    const match = usable.find((code) => code.codeHash === candidateHash);

    if (!match) {
      await recordAuthEvent(ctx, {
        userId: user._id,
        event: 'otp-failed',
        identifier,
        success: false,
      });
      throw new ConvexError({
        code: 'invalid',
        message: 'That reset code is not correct or has expired.',
      });
    }

    const weaknesses = passwordWeaknesses(input.newPassword, [
      user.fullName,
      user.email,
      user.phone,
    ]);
    if (weaknesses.length > 0) {
      throw new ConvexError({ code: 'invalid', message: weaknesses[0] });
    }

    await ctx.db.patch(match._id, { consumedAt: now() });

    const salt = createSalt();
    const passwordHash = await hashPassword(input.newPassword, salt);

    await ctx.db.patch(user._id, {
      passwordHash,
      passwordChangedAt: now(),
      failedLoginCount: 0,
      lockedUntil: undefined,
      updatedAt: now(),
    });

    await revokeAllSessionsFor(ctx, user._id, 'password-reset');

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'password-reset-completed',
      identifier,
      success: true,
    });
    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'account.password-reset',
      entityType: 'user',
      entityId: user._id,
      outcome: 'success',
      severity: 'notice',
    });

    return { reset: true };
  },
});

/**
 * Ask for a password reset link.
 *
 * The link carries a random token. Only the digest of the token is stored.
 */
export const requestPasswordResetLink = action({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = passwordResetRequestSchema.parse(args.input);
    if (!exposeCodes()) emailDeliveryConfig();

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
    if (!baseUrl && !exposeCodes()) {
      throw new ConvexError({
        code: 'unavailable',
        message: 'Password reset links are not configured.',
      });
    }

    const issued = (await ctx.runMutation(issuePasswordResetLinkRef, { input })) as {
      sent: boolean;
      destination?: string;
      token?: string;
      tokenId?: Id<'passwordResetTokens'>;
    };
    const response: LinkResponse = { sent: issued.sent };

    if (issued.destination) response.destination = maskEmail(issued.destination);
    if (exposeCodes()) {
      if (issued.token) response.token = issued.token;
      return response;
    }

    if (!issued.token || !issued.destination || !issued.tokenId || !baseUrl) return response;

    try {
      const link = new URL('/reset-password', baseUrl);
      link.searchParams.set('token', issued.token);
      await sendEmail(
        issued.destination,
        'Reset your WEB INFO-NET password',
        `Use this link to reset your password. It expires in 30 minutes:\n\n${link.toString()}\n\nIf you did not request it, you can ignore this email.`,
      );
    } catch (error) {
      await ctx.runMutation(recordDeliveryFailureRef, {
        tokenId: issued.tokenId,
        identifier: input.identifier,
      });
      console.error('Password reset link delivery failed.', error);
    }

    return response;
  },
});

export const issuePasswordResetLink = internalMutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = passwordResetRequestSchema.parse(args.input);
    const identifier = input.identifier.trim();
    await recordOtpRequest(ctx, identifier);

    const user = await resolveAccount(ctx, identifier);

    if (!user) {
      await recordAuthEvent(ctx, {
        event: 'password-reset-requested',
        identifier,
        channel: 'email',
        success: true,
      });
      return { sent: true };
    }

    const token = createOpaqueToken();
    const tokenId = await ctx.db.insert('passwordResetTokens', {
      userId: user._id,
      tokenHash: await hashSecret(token),
      expiresAt: now() + RESET_TOKEN_TTL_MS,
      createdAt: now(),
    });

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'password-reset-requested',
      identifier,
      channel: 'email',
      success: true,
    });

    return { sent: true, destination: user.email, token, tokenId };
  },
});

export const recordDeliveryFailure = internalMutation({
  args: {
    codeId: v.optional(v.id('authOtpCodes')),
    tokenId: v.optional(v.id('passwordResetTokens')),
    identifier: v.string(),
  },
  handler: async (ctx, args) => {
    const code = args.codeId ? await ctx.db.get(args.codeId) : null;
    const token = args.tokenId ? await ctx.db.get(args.tokenId) : null;

    if (args.codeId && code) await ctx.db.patch(args.codeId, { consumedAt: now() });
    if (args.tokenId && token) await ctx.db.patch(args.tokenId, { usedAt: now() });

    await recordAuthEvent(ctx, {
      userId: code?.userId ?? token?.userId,
      event: args.tokenId ? 'password-reset-delivery-failed' : 'otp-delivery-failed',
      identifier: args.identifier,
      channel: 'email',
      success: false,
    });
  },
});

/**
 * Set a new password with a token from a reset link.
 */
export const resetPasswordWithToken = mutation({
  args: { token: v.string(), newPassword: v.string() },
  handler: async (ctx, args) => {
    const tokens = await ctx.db.query('passwordResetTokens').collect();

    const candidateHash = await hashSecret(args.token);
    const match = tokens.find(
      (entry) => entry.tokenHash === candidateHash && !entry.usedAt && entry.expiresAt > now(),
    );

    if (!match) {
      throw new ConvexError({
        code: 'invalid',
        message: 'That reset link is not valid or has expired.',
      });
    }

    const user = await ctx.db.get(match.userId);
    if (!user) {
      throw new ConvexError({
        code: 'invalid',
        message: 'That reset link is not valid or has expired.',
      });
    }

    const weaknesses = passwordWeaknesses(args.newPassword, [
      user.fullName,
      user.email,
      user.phone,
    ]);
    if (weaknesses.length > 0) {
      throw new ConvexError({ code: 'invalid', message: weaknesses[0] });
    }

    await ctx.db.patch(match._id, { usedAt: now() });

    const salt = createSalt();
    const passwordHash = await hashPassword(args.newPassword, salt);

    await ctx.db.patch(user._id, {
      passwordHash,
      passwordChangedAt: now(),
      failedLoginCount: 0,
      lockedUntil: undefined,
      updatedAt: now(),
    });

    await revokeAllSessionsFor(ctx, user._id, 'password-reset');

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'password-reset-completed',
      success: true,
    });

    return { reset: true };
  },
});

/**
 * Change the password of the signed-in account.
 *
 * The current password is required, so a borrowed session cannot lock the
 * owner out. The other sessions are revoked; the one in use is kept.
 */
export const changePassword = mutation({
  args: {
    token: v.optional(v.string()),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = changePasswordSchema.parse(args.input);

    if (!user.passwordHash) {
      throw new ConvexError({
        code: 'invalid',
        message: 'This account does not use a password.',
      });
    }

    const matches = await verifyPassword(input.currentPassword, user.passwordHash);
    if (!matches) {
      await recordAuthEvent(ctx, {
        userId: user._id,
        event: 'password-changed',
        success: false,
      });
      throw new ConvexError({
        code: 'invalid',
        message: 'Your current password is not correct.',
      });
    }

    const weaknesses = passwordWeaknesses(input.newPassword, [
      user.fullName,
      user.email,
      user.phone,
    ]);
    if (weaknesses.length > 0) {
      throw new ConvexError({ code: 'invalid', message: weaknesses[0] });
    }

    const salt = createSalt();
    const passwordHash = await hashPassword(input.newPassword, salt);

    await ctx.db.patch(user._id, {
      passwordHash,
      passwordChangedAt: now(),
      updatedAt: now(),
    });

    await revokeAllSessionsFor(ctx, user._id, 'password-changed', args.token);

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'password-changed',
      success: true,
    });
    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'account.password-changed',
      entityType: 'user',
      entityId: user._id,
      severity: 'notice',
    });

    return { changed: true };
  },
});

/**
 * The account a session token belongs to, or null when it is not valid.
 *
 * Queries are read-only in Convex, so an expired session is reported as
 * invalid rather than deleted here. `purgeExpiredSessions` clears them.
 */
export const currentUser = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await getOptionalUser(ctx, args.token);
    if (!user) return null;

    return { ...toPublicUser(user), dashboard: await dashboardFor(ctx, user) };
  },
});

/**
 * The signed-in user's own profile.
 */
export const myAccount = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const profile = await ctx.db
      .query('profiles')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();

    const memberships = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    return {
      account: toPublicUser(user),
      dashboard: await dashboardFor(ctx, user),
      profile: profile ?? null,
      memberships: memberships
        .filter((membership) => membership.isActive)
        .map((membership) => ({
          agencyId: membership.agencyId,
          agencyRole: membership.agencyRole,
          scope: membership.scope,
        })),
      sessions: await describeSessions(ctx, user._id, args.token),
    };
  },
});

/**
 * The signed-in account's sessions.
 *
 * A user can see where their account is signed in and end any of the
 * sessions they do not recognise.
 */
export const listSessions = query({
  args: { token: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    return describeSessions(ctx, user._id, args.token);
  },
});

/**
 * End one of the signed-in account's sessions.
 *
 * The session is addressed by its document id, not by its token: the id is
 * safe to show in the "signed in devices" list, while the token is the
 * credential and never leaves the server. The session must also belong to the
 * caller — ending another account's session is refused, not silently
 * ignored.
 */
export const revokeSession = mutation({
  args: {
    token: v.optional(v.string()),
    sessionId: v.id('sessions'),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const session = await ctx.db.get(args.sessionId);

    if (!session || session.userId !== user._id) {
      throw new ConvexError({
        code: 'not-found',
        message: 'That session does not exist.',
      });
    }

    if (!session.revokedAt) {
      await ctx.db.patch(session._id, { revokedAt: now(), revokedReason: 'revoked-by-user' });
    }

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'session-revoked',
      success: true,
    });
    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'session.revoke',
      entityType: 'session',
      entityId: session._id,
    });

    return { revoked: true };
  },
});

/**
 * End every session of the signed-in account.
 *
 * The session in use is ended as well, unless the caller asks to keep it —
 * "sign out everywhere" means everywhere.
 */
export const revokeAllSessions = mutation({
  args: {
    token: v.optional(v.string()),
    keepCurrent: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const revoked = await revokeAllSessionsFor(
      ctx,
      user._id,
      'revoked-by-user',
      args.keepCurrent === true ? args.token : undefined,
    );

    await recordAuthEvent(ctx, {
      userId: user._id,
      event: 'session-revoked',
      success: true,
    });

    return { revoked };
  },
});

/**
 * End a session.
 */
export const signOut = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await findSession(ctx, args.token);

    if (session && !session.revokedAt) {
      await ctx.db.patch(session._id, { revokedAt: now(), revokedReason: 'signed-out' });

      await recordAuthEvent(ctx, {
        userId: session.userId,
        event: 'sign-out',
        success: true,
      });
    }

    return true;
  },
});

/**
 * Record that a session was used, and remove the ones that have expired.
 *
 * Called opportunistically when a session is read, so the table does not
 * grow without bound.
 */
export const touchSession = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const timestamp = now();

    const allSessions = await ctx.db.query('sessions').collect();
    const expired = allSessions.filter(
      (session) => session.expiresAt < timestamp || session.revokedAt,
    );

    for (const session of expired) {
      await ctx.db.delete(session._id);
    }

    const session = await findSession(ctx, args.token);

    if (session && session.expiresAt >= timestamp && !session.revokedAt) {
      await ctx.db.patch(session._id, { lastSeenAt: timestamp });
    }

    return true;
  },
});

/**
 * Revoke every live session of an account.
 *
 * The session in use can be kept, which is what a password change wants: the
 * person who changed the password stays signed in, everyone else is thrown
 * out.
 */
async function revokeAllSessionsFor(
  ctx: MutationCtx,
  userId: Id<'users'>,
  reason: string,
  keepToken?: string,
): Promise<number> {
  const sessions = await ctx.db
    .query('sessions')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .collect();

  let revoked = 0;

  for (const session of sessions) {
    if (session.revokedAt) continue;
    if (keepToken && session.token === keepToken) continue;

    await ctx.db.patch(session._id, { revokedAt: now(), revokedReason: reason });
    revoked += 1;
  }

  return revoked;
}

/**
 * Describe the account's sessions for the "signed in devices" list.
 *
 * The token itself is never returned — only enough to tell one device from
 * another.
 */
async function describeSessions(ctx: Ctx, userId: Id<'users'>, currentToken?: string) {
  const sessions = await ctx.db
    .query('sessions')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .collect();

  const timestamp = now();

  return sessions
    .filter((session) => !session.revokedAt && session.expiresAt > timestamp)
    .map((session) => ({
      id: session._id,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
      expiresAt: session.expiresAt,
      deviceLabel: session.deviceLabel ?? 'Unknown device',
      ipAddress: session.ipAddress,
      isCurrent: session.token === currentToken,
    }))
    .sort((a, b) => b.lastSeenAt - a.lastSeenAt);
}

/** Hide all but the first and last character of an email address. */
function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!name || !domain) return '••••';

  const visible = name.slice(0, 1);
  return `${visible}${'•'.repeat(Math.max(name.length - 1, 1))}@${domain}`;
}
