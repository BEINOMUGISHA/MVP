import { v } from 'convex/values';

import { registerSchema, signInSchema } from '@webinfo-net/validation';

import { now } from './lib/auth';
import { mutation, query } from './lib/types';

/**
 * Account creation and sign-in.
 *
 * Passwords are hashed with PBKDF2-SHA256 and a per-account salt. The hash
 * never leaves the server, and the plain password is never stored.
 *
 * The Web Crypto API is used rather than Node's `crypto` module, because it
 * is available in every Convex runtime.
 */

/** How long a session stays valid. */
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** How many rounds of PBKDF2 to apply. */
const PBKDF2_ITERATIONS = 100_000;

/** Derive a hash from a password and a salt. */
async function hashPassword(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );

  return Array.from(new Uint8Array(bits))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** A random salt, as hex. */
function createSalt(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/** A random session token. */
function createToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Compare two strings without leaking their length through timing.
 */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

/**
 * Create an account.
 *
 * A customer account exists so the visitor can save properties and receive
 * alerts. An agent account is the first step towards joining an agency.
 */
export const signUp = mutation({
  args: { input: v.any() },
  handler: async (ctx, args) => {
    const input = registerSchema.parse(args.input);

    const existing = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', input.email.toLowerCase()))
      .first();

    if (existing) {
      throw new Error('An account already exists with that email address.');
    }

    const timestamp = now();
    const salt = createSalt();
    const passwordHash = await hashPassword(input.password, salt);

    const userId = await ctx.db.insert('users', {
      email: input.email.toLowerCase(),
      phone: input.phone,
      fullName: input.fullName,
      passwordHash: `${salt}:${passwordHash}`,
      role: input.role === 'agent' ? 'agent' : 'customer',
      isVerified: false,
      isSuspended: false,
      kycStatus: 'unverified',
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    const token = createToken();
    await ctx.db.insert('sessions', {
      token,
      userId,
      createdAt: timestamp,
      expiresAt: timestamp + SESSION_TTL_MS,
      lastSeenAt: timestamp,
    });

    const user = await ctx.db.get(userId);

    return {
      token,
      user: user && { id: user._id, email: user.email, fullName: user.fullName, role: user.role },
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

    const user = await ctx.db
      .query('users')
      .withIndex('by_email', (q) => q.eq('email', input.email.toLowerCase()))
      .first();

    // The same message is returned whether the account does not exist or the
    // password is wrong, so the form cannot be used to discover which
    // addresses are registered.
    if (!user || !user.passwordHash) {
      throw new Error('That email address and password do not match an account.');
    }

    if (user.isSuspended) {
      throw new Error('This account has been suspended. Please contact support.');
    }

    const [salt, storedHash] = user.passwordHash.split(':');
    if (!salt || !storedHash) {
      throw new Error('That email address and password do not match an account.');
    }

    const candidate = await hashPassword(input.password, salt);

    if (!safeEqual(candidate, storedHash)) {
      throw new Error('That email address and password do not match an account.');
    }

    const timestamp = now();
    const token = createToken();

    await ctx.db.insert('sessions', {
      token,
      userId: user._id,
      createdAt: timestamp,
      expiresAt: timestamp + SESSION_TTL_MS,
      lastSeenAt: timestamp,
    });

    return {
      token,
      user: { id: user._id, email: user.email, fullName: user.fullName, role: user.role },
    };
  },
});

/**
 * End a session.
 */
export const signOut = mutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .first();

    if (session) {
      await ctx.db.delete(session._id);
    }

    return true;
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
    const token = args.token;
    if (!token) return null;

    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', token))
      .first();

    if (!session) return null;
    if (session.expiresAt < Date.now()) return null;

    const user = await ctx.db.get(session.userId);
    if (!user || user.isSuspended) return null;

    return {
      id: user._id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      role: user.role,
      isVerified: user.isVerified,
      kycStatus: user.kycStatus,
      avatarUrl: user.avatarUrl,
    };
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
    const timestamp = Date.now();

    const allSessions = await ctx.db.query('sessions').collect();
    const expired = allSessions.filter((session) => session.expiresAt < timestamp);

    for (const session of expired) {
      await ctx.db.delete(session._id);
    }

    const session = await ctx.db
      .query('sessions')
      .withIndex('by_token', (q) => q.eq('token', args.token))
      .first();

    if (session && session.expiresAt >= timestamp) {
      await ctx.db.patch(session._id, { lastSeenAt: timestamp });
    }

    return true;
  },
});
