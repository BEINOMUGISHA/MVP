import { ConvexError, v } from 'convex/values';

import { updateProfileSchema } from '@webinfo-net/validation';

import { now, requireUser } from './lib/auth';
import { writeAudit } from './lib/audit';
import { mutation, query } from './lib/types';

/**
 * The signed-in account and its public profile.
 *
 * The account holds the credentials and the authorisation state; the profile
 * holds what is safe to show to another person. They are separate documents,
 * so editing a profile can never touch a credential — and the password hash
 * is stripped from every response.
 */

/**
 * The signed-in user's own account.
 */
export const me = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const { passwordHash: _passwordHash, ...safeUser } = user;

    const profile = await ctx.db
      .query('profiles')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();

    return { account: safeUser, profile: profile ?? null };
  },
});

/**
 * The agencies the signed-in user belongs to.
 */
export const myAgencies = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const memberships = await ctx.db
      .query('agencyMemberships')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .collect();

    const agencies = await Promise.all(
      memberships
        .filter((membership) => membership.isActive)
        .map((membership) => ctx.db.get(membership.agencyId)),
    );

    return agencies.filter((agency) => agency !== null);
  },
});

/**
 * Update the signed-in user's profile.
 *
 * The account and the profile are updated together, so a change of name or
 * number is reflected in both. The fields the account owns — the email
 * address, the role and the verification state — cannot be changed here.
 */
export const updateProfile = mutation({
  args: {
    token: v.optional(v.string()),
    input: v.any(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const input = updateProfileSchema.parse(args.input);

    const timestamp = now();

    // The account fields.
    const accountPatch: Record<string, unknown> = { updatedAt: timestamp };
    if (input.fullName !== undefined) accountPatch.fullName = input.fullName;
    if (input.phone !== undefined) accountPatch.phone = input.phone;
    if (input.avatarUrl !== undefined) accountPatch.avatarUrl = input.avatarUrl;

    if (Object.keys(accountPatch).length > 1) {
      await ctx.db.patch(user._id, accountPatch);
    }

    // The profile fields.
    const existing = await ctx.db
      .query('profiles')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();

    const profilePatch: Record<string, unknown> = { updatedAt: timestamp };
    if (input.fullName !== undefined) profilePatch.fullName = input.fullName;
    if (input.avatarUrl !== undefined) profilePatch.avatarUrl = input.avatarUrl;
    if (input.bio !== undefined) profilePatch.bio = input.bio;
    if (input.dateOfBirth !== undefined) profilePatch.dateOfBirth = input.dateOfBirth;
    if (input.addressLine !== undefined) profilePatch.addressLine = input.addressLine;
    if (input.city !== undefined) profilePatch.city = input.city;
    if (input.district !== undefined) profilePatch.district = input.district;
    if (input.country !== undefined) profilePatch.country = input.country;
    if (input.emergencyContactName !== undefined) {
      profilePatch.emergencyContactName = input.emergencyContactName;
    }
    if (input.emergencyContactPhone !== undefined) {
      profilePatch.emergencyContactPhone = input.emergencyContactPhone;
    }
    if (input.preferredCurrency !== undefined) {
      profilePatch.preferredCurrency = input.preferredCurrency;
    }
    if (input.preferredLanguage !== undefined) {
      profilePatch.preferredLanguage = input.preferredLanguage;
    }
    if (input.emailNotifications !== undefined) {
      profilePatch.emailNotifications = input.emailNotifications;
    }
    if (input.smsNotifications !== undefined) {
      profilePatch.smsNotifications = input.smsNotifications;
    }
    if (input.pushNotifications !== undefined) {
      profilePatch.pushNotifications = input.pushNotifications;
    }
    if (input.marketingOptIn !== undefined) {
      profilePatch.marketingOptIn = input.marketingOptIn;
    }

    if (existing) {
      await ctx.db.patch(existing._id, profilePatch);
    } else {
      await ctx.db.insert('profiles', {
        userId: user._id,
        fullName: input.fullName ?? user.fullName,
        avatarUrl: input.avatarUrl ?? user.avatarUrl,
        bio: input.bio,
        dateOfBirth: input.dateOfBirth,
        addressLine: input.addressLine,
        city: input.city,
        district: input.district,
        country: input.country ?? 'Uganda',
        emergencyContactName: input.emergencyContactName,
        emergencyContactPhone: input.emergencyContactPhone,
        preferredCurrency: input.preferredCurrency,
        preferredLanguage: input.preferredLanguage,
        emailNotifications: input.emailNotifications ?? true,
        smsNotifications: input.smsNotifications ?? true,
        pushNotifications: input.pushNotifications ?? true,
        marketingOptIn: input.marketingOptIn ?? false,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'profile.update',
      entityType: 'profile',
      entityId: user._id,
      metadata: {
        fields: Object.keys(profilePatch).filter((key) => key !== 'updatedAt'),
      },
    });

    return { updated: true };
  },
});

/** Create a short-lived upload URL for the signed-in user's profile photo. */
export const createAvatarUploadUrl = mutation({
  args: {
    token: v.optional(v.string()),
    contentType: v.string(),
    sizeBytes: v.number(),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx, args.token);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(args.contentType)) {
      throw new ConvexError({
        code: 'validation-failed',
        message: 'Use a JPEG, PNG or WebP photo.',
      });
    }
    if (
      !Number.isSafeInteger(args.sizeBytes) ||
      args.sizeBytes < 1 ||
      args.sizeBytes > 5 * 1024 * 1024
    ) {
      throw new ConvexError({
        code: 'validation-failed',
        message: 'Profile photos must be 5 MB or smaller.',
      });
    }
    return { uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

/** Save or remove a profile photo after verifying the uploaded storage object. */
export const setAvatar = mutation({
  args: {
    token: v.optional(v.string()),
    storageId: v.union(v.id('_storage'), v.null()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    let avatarUrl: string | undefined;

    if (args.storageId) {
      const metadata = await ctx.storage.getMetadata(args.storageId);
      if (
        !metadata ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(metadata.contentType ?? '') ||
        metadata.size > 5 * 1024 * 1024
      ) {
        throw new ConvexError({
          code: 'validation-failed',
          message: 'That profile photo is not valid.',
        });
      }
      avatarUrl = (await ctx.storage.getUrl(args.storageId)) ?? undefined;
      if (!avatarUrl) {
        throw new ConvexError({
          code: 'storage-unavailable',
          message: 'That profile photo could not be saved.',
        });
      }
    }

    const previousStorageId = user.avatarStorageId;
    await ctx.db.patch(user._id, {
      avatarUrl,
      avatarStorageId: args.storageId ?? undefined,
      updatedAt: now(),
    });

    const profile = await ctx.db
      .query('profiles')
      .withIndex('by_user', (q) => q.eq('userId', user._id))
      .first();
    if (profile) await ctx.db.patch(profile._id, { avatarUrl, updatedAt: now() });

    if (previousStorageId && previousStorageId !== args.storageId) {
      await ctx.storage.delete(previousStorageId);
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      action: 'profile.avatar.update',
      entityType: 'profile',
      entityId: user._id,
      metadata: { photoSet: Boolean(args.storageId) },
    });

    return { avatarUrl: avatarUrl ?? null };
  },
});

/**
 * Register or refresh this device's Expo push destination.
 */
export const registerPushToken = mutation({
  args: {
    token: v.optional(v.string()),
    pushToken: v.string(),
    platform: v.union(v.literal('ios'), v.literal('android'), v.literal('web')),
    deviceName: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();
    const existing = await ctx.db
      .query('pushTokens')
      .withIndex('by_token', (q) => q.eq('token', args.pushToken))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        userId: user._id,
        platform: args.platform,
        deviceName: args.deviceName,
        isActive: true,
        updatedAt: timestamp,
      });
    } else {
      await ctx.db.insert('pushTokens', {
        userId: user._id,
        token: args.pushToken,
        platform: args.platform,
        deviceName: args.deviceName,
        isActive: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    return { registered: true };
  },
});

/**
 * The public profile of a member of an agency.
 *
 * Only the parts that are safe to show are returned: no email address, no
 * phone number, no identity document.
 */
export const getPublicProfile = query({
  args: {
    userId: v.id('users'),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) {
      throw new ConvexError({ code: 'not-found', message: 'That profile does not exist.' });
    }

    const profile = await ctx.db
      .query('profiles')
      .withIndex('by_user', (q) => q.eq('userId', args.userId))
      .first();

    return {
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      bio: profile?.bio,
      district: profile?.district,
      city: profile?.city,
    };
  },
});
