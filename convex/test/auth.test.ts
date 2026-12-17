/**
 * Authentication: registration, sign-in, one-time codes, password recovery
 * and sessions.
 *
 * The tests here prove the properties the security architecture depends on:
 * a password is never stored in the clear, a one-time code cannot be reused,
 * a lost password can be recovered without opening the account to anyone, and
 * a session can be ended from the account it belongs to.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

// The one-time codes are readable from the mutation's response so that a
// verification can be completed without a mail or SMS gateway. This is the
// same switch a local environment uses, and it is off in production.
process.env.AUTH_EXPOSE_OTP = 'true';

import {
  changePassword,
  currentUser,
  issuePrivilegedMfaCode,
  listSessions,
  requestOtp,
  requestPasswordReset,
  requestPasswordResetLink,
  resetPassword,
  resetPasswordWithToken,
  revokeAllSessions,
  revokeSession,
  signIn,
  signInWithIdentifier,
  signOut,
  signUp,
  verifyOtp,
  verifyPrivilegedMfa,
} from '../auth.js';

import { invoke } from './harness.js';
import { createTestStore, createTestContext } from './harness.js';
import type { ConvexTestStore, TestContext } from './harness.js';
import { registerInternalFunctions } from './fixtures.js';

/** A valid registration. */
function registration(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    fullName: 'Rita Kato',
    email: 'rita.kato@example.test',
    phone: '0772123456',
    password: 'Sunrise-Kilimanjaro-77',
    role: 'buyer',
    acceptedTerms: true,
    ...overrides,
  };
}

let store: ConvexTestStore;
let ctx: TestContext;

beforeEach(() => {
  store = createTestStore();
  registerInternalFunctions(store);
  ctx = createTestContext(store);
});

/* -------------------------------------------------------------------------- */
/* Registration                                                                 */
/* -------------------------------------------------------------------------- */

describe('creating an account', () => {
  test('stores the account and opens a session', async () => {
    const result = await invoke(signUp, ctx, { input: registration() });

    assert.ok(result.token);
    assert.equal(result.user?.email, 'rita.kato@example.test');
    // The number is normalised to the international form.
    assert.equal(result.user?.phone, '+256772123456');
    assert.equal(result.user?.role, 'buyer');

    const users = store.all('users');
    assert.equal(users.length, 1);
  });

  test('never stores the password in the clear', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const user = store.all('users')[0]!;

    assert.ok(user.passwordHash);
    assert.equal(String(user.passwordHash).includes('Sunrise-Kilimanjaro-77'), false);
    // The digest records the algorithm and the round count, so the settings
    // can be raised later without invalidating the passwords already on file.
    assert.match(String(user.passwordHash), /^pbkdf2-sha256\$\d+\$[0-9a-f]+\$[0-9a-f]+$/);
  });

  test('never returns the password hash', async () => {
    const result = await invoke(signUp, ctx, { input: registration() });

    assert.equal(JSON.stringify(result).includes('passwordHash'), false);
    assert.equal(JSON.stringify(result).includes('Sunrise-Kilimanjaro-77'), false);
  });

  test('creates the profile alongside the account', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const profiles = store.all('profiles');
    assert.equal(profiles.length, 1);
    assert.equal(profiles[0]?.fullName, 'Rita Kato');
  });

  test('saves the selected interface language on the profile', async () => {
    await invoke(signUp, ctx, {
      input: registration({ role: 'buyer', preferredLanguage: 'nyn' }),
    });

    assert.equal(store.all('profiles')[0]?.preferredLanguage, 'nyn');
  });

  test('refuses an email address that is already registered', async () => {
    await invoke(signUp, ctx, { input: registration() });

    await assert.rejects(
      () =>
        invoke(signUp, ctx, {
          input: registration({ email: 'RITA.KATO@example.test', phone: '0772999999' }),
        }),
      /already exists with that email/i,
    );
  });

  test('refuses a phone number that is already registered', async () => {
    await invoke(signUp, ctx, { input: registration() });

    await assert.rejects(
      () =>
        invoke(signUp, ctx, {
          input: registration({ email: 'someone.else@example.test' }),
        }),
      /already exists with that phone/i,
    );
  });

  test('refuses a password that is too common', async () => {
    await assert.rejects(
      () => invoke(signUp, ctx, { input: registration({ password: 'Password1' }) }),
      /too common/i,
    );
  });

  test('refuses a password that contains the person’s own name', async () => {
    await assert.rejects(
      () => invoke(signUp, ctx, { input: registration({ password: 'Rita-Kato-99' }) }),
      /must not contain your name/i,
    );
  });

  test('refuses a password that does not meet the rules', async () => {
    await assert.rejects(
      () => invoke(signUp, ctx, { input: registration({ password: 'short' }) }),
      /at least 8 characters/i,
    );
  });

  test('will not let anybody make themselves agency staff', async () => {
    await assert.rejects(
      () => invoke(signUp, ctx, { input: registration({ role: 'agency-owner' }) }),
      /invalid|expected/i,
    );
  });

  test('will not let anybody make themselves platform staff', async () => {
    await assert.rejects(
      () => invoke(signUp, ctx, { input: registration({ role: 'platform-super-admin' }) }),
      /invalid|expected/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* Signing in                                                                   */
/* -------------------------------------------------------------------------- */

describe('signing in', () => {
  test('signs in with the email address', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const result = await invoke(signIn, ctx, {
      input: { email: 'RITA.KATO@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    assert.ok(result.token);
  });

  test('signs in with the phone number', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const result = await invoke(signInWithIdentifier, ctx, {
      input: { identifier: '0772 123 456', password: 'Sunrise-Kilimanjaro-77' },
    });

    assert.ok(result.token);
    assert.equal(result.user?.email, 'rita.kato@example.test');
  });

  test('signs in with the phone number in international form', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const result = await invoke(signInWithIdentifier, ctx, {
      input: { identifier: '+256772123456', password: 'Sunrise-Kilimanjaro-77' },
    });

    assert.ok(result.token);
  });

  test('refuses a wrong password', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const outcome = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Wrong-Password-99' },
    });

    assert.equal(outcome.ok, false);
    assert.match(outcome.error?.message ?? '', /do not match an account/i);
  });

  test('says the same thing whether or not the account exists', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const unknown = await invoke(signIn, ctx, {
      input: { email: 'nobody@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    const wrongPassword = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Wrong-Password-99' },
    });

    // The same refusal for both, so the form cannot be used to find out who
    // is registered.
    assert.equal(unknown.error?.message, wrongPassword.error?.message);
    assert.ok((unknown.error?.message ?? '').length > 0);
  });

  test('locks the account after too many wrong guesses', async () => {
    await invoke(signUp, ctx, { input: registration() });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const outcome = await invoke(signIn, ctx, {
        input: { email: 'rita.kato@example.test', password: 'Wrong-Password-99' },
      });

      assert.equal(outcome.ok, false);
    }

    // The sixth attempt is refused outright, even with the right password,
    // because the account is now locked.
    const locked = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    assert.equal(locked.ok, false);
    assert.match(locked.error?.message ?? '', /too many attempts|locked/i);
  });

  test('refuses a suspended account', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const user = store.all('users')[0]!;
    store.patch(user._id, { isSuspended: true });

    const outcome = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    assert.equal(outcome.ok, false);
    assert.match(outcome.error?.message ?? '', /suspended/i);
  });

  test('records the sign-in as a security event', async () => {
    await invoke(signUp, ctx, { input: registration() });

    await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    const events = store.all('authEvents');
    assert.ok(events.some((event) => event.event === 'sign-in' && event.success === true));
  });
});

describe('privileged multi-factor sign-in', () => {
  async function createPrivilegedChallenge(role = 'platform-support-admin') {
    const account = await invoke(signUp, ctx, { input: registration() });
    assert.ok(account.user);
    store.patch(account.user.id as never, { role });
    const outcome = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });
    assert.equal(outcome.ok, true);
    assert.equal(outcome.mfaRequired, true);
    assert.ok(outcome.challengeToken);
    assert.equal(outcome.token, undefined);
    return { account, challengeToken: outcome.challengeToken! };
  }

  test('password acceptance alone does not create a platform session', async () => {
    const { account, challengeToken } = await createPrivilegedChallenge();
    assert.ok(challengeToken);
    const sessions = store.all('sessions');
    assert.equal(sessions.length, 1, 'only the earlier self-registration session exists');
    assert.equal(sessions[0]?.mfaVerified, false);
    assert.equal(await invoke(currentUser, ctx, { token: account.token }), null);
  });

  test('agency governance accounts also require MFA', async () => {
    const { challengeToken } = await createPrivilegedChallenge('agency-owner');
    assert.ok(challengeToken);
    assert.equal(store.all('sessions').length, 1);
  });

  test('only a code for the password-verified challenge creates an MFA session', async () => {
    const { challengeToken } = await createPrivilegedChallenge();
    const issued = await invoke(issuePrivilegedMfaCode, ctx, { challengeToken });
    const verified = await invoke(verifyPrivilegedMfa, ctx, {
      challengeToken,
      code: issued.code,
    });

    assert.ok(verified.token);
    const session = store.all('sessions').find((item) => item.token === verified.token);
    assert.equal(session?.mfaVerified, true);
    assert.ok(session);
    assert.equal(Number(session.expiresAt) - Number(session.createdAt), 12 * 60 * 60 * 1000);
    const account = await invoke(currentUser, ctx, { token: verified.token });
    assert.equal(account?.role, 'platform-support-admin');
    await assert.rejects(
      () => invoke(verifyPrivilegedMfa, ctx, { challengeToken, code: issued.code }),
      /expired/i,
    );
  });

  test('wrong codes persist an attempt and do not create a session', async () => {
    const { challengeToken } = await createPrivilegedChallenge();
    await invoke(issuePrivilegedMfaCode, ctx, { challengeToken });
    const result = await invoke(verifyPrivilegedMfa, ctx, { challengeToken, code: '000000' });

    assert.ok(result.error);
    assert.equal(store.all('privilegedMfaChallenges')[0]?.attempts, 1);
    assert.equal(store.all('sessions').length, 1);
  });

  test('generic OTP endpoints cannot be used as a privileged login bypass', async () => {
    await assert.rejects(
      () =>
        invoke(requestOtp, ctx, {
          input: { identifier: 'rita.kato@example.test', purpose: 'login-2fa' },
        }),
      /password-verified/i,
    );
    await assert.rejects(
      () =>
        invoke(verifyOtp, ctx, {
          input: { identifier: 'rita.kato@example.test', code: '123456', purpose: 'login-2fa' },
        }),
      /password-verified/i,
    );
  });
});

/* -------------------------------------------------------------------------- */
/* One-time codes                                                               */
/* -------------------------------------------------------------------------- */

describe('verifying an account', () => {
  test('sends a code to the email address and accepts it', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestOtp, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        purpose: 'email-verification',
        channel: 'email',
      },
    });

    assert.ok(request.code);

    const result = await invoke(verifyOtp, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        code: request.code!,
        purpose: 'email-verification',
      },
    });

    assert.equal(result.verified, true);

    const user = store.all('users')[0]!;
    assert.ok(user.emailVerifiedAt);
    assert.equal(user.isVerified, true);
  });

  test('sends a phone-number request to the account email and accepts it', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestOtp, ctx, {
      input: {
        identifier: '0772123456',
        purpose: 'phone-verification',
        channel: 'sms',
      },
    });

    assert.match(request.destination ?? '', /@/);

    await invoke(verifyOtp, ctx, {
      input: {
        identifier: '0772123456',
        code: request.code!,
        purpose: 'phone-verification',
      },
    });

    const user = store.all('users')[0]!;
    assert.ok(user.phoneVerifiedAt);
  });

  test('never stores the code in the clear', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestOtp, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        purpose: 'email-verification',
        channel: 'email',
      },
    });

    const stored = store.all('authOtpCodes');

    assert.equal(stored.length, 1);
    assert.equal(String(stored[0]?.codeHash).includes(request.code!), false);
    assert.ok(stored[0]?.codeHash);
  });

  test('refuses a wrong code', async () => {
    await invoke(signUp, ctx, { input: registration() });

    await invoke(requestOtp, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        purpose: 'email-verification',
        channel: 'email',
      },
    });

    await assert.rejects(
      () =>
        invoke(verifyOtp, ctx, {
          input: {
            identifier: 'rita.kato@example.test',
            code: '000000',
            purpose: 'email-verification',
          },
        }),
      /not correct or has expired/i,
    );
  });

  test('will not accept the same code twice', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestOtp, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        purpose: 'email-verification',
        channel: 'email',
      },
    });

    await invoke(verifyOtp, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        code: request.code!,
        purpose: 'email-verification',
      },
    });

    await assert.rejects(
      () =>
        invoke(verifyOtp, ctx, {
          input: {
            identifier: 'rita.kato@example.test',
            code: request.code!,
            purpose: 'email-verification',
          },
        }),
      /not correct or has expired/i,
    );
  });

  test('says the same thing whether or not the account exists', async () => {
    const request = await invoke(requestOtp, ctx, {
      input: {
        identifier: 'nobody@example.test',
        purpose: 'email-verification',
        channel: 'email',
      },
    });

    assert.equal(request.sent, true);
  });

  test('limits code requests for an identifier, including unknown accounts', async () => {
    const input = {
      input: {
        identifier: 'nobody@example.test',
        purpose: 'email-verification',
        channel: 'email',
      },
    };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await invoke(requestOtp, ctx, input);
    }

    await assert.rejects(() => invoke(requestOtp, ctx, input), /too many code requests/i);
  });

  test('sends through Resend without exposing the code in production', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const previousNodeEnv = process.env.NODE_ENV;
    const previousApiKey = process.env.EMAIL_API_KEY;
    const previousFrom = process.env.EMAIL_FROM;
    const originalFetch = globalThis.fetch;
    const requestBodies: Record<string, unknown>[] = [];
    process.env.NODE_ENV = 'production';
    process.env.EMAIL_API_KEY = 'test-api-key';
    process.env.EMAIL_FROM = 'notifications@example.test';
    globalThis.fetch = async (_input, init) => {
      requestBodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(null, { status: 200 });
    };

    try {
      const request = await invoke(requestOtp, ctx, {
        input: {
          identifier: 'rita.kato@example.test',
          purpose: 'email-verification',
          channel: 'email',
        },
      });

      assert.equal(request.code, undefined);
      assert.deepEqual(requestBodies[0]?.to, ['rita.kato@example.test']);
      assert.match(String(requestBodies[0]?.text), /verification code is \d{6}/);
    } finally {
      globalThis.fetch = originalFetch;
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousApiKey === undefined) delete process.env.EMAIL_API_KEY;
      else process.env.EMAIL_API_KEY = previousApiKey;
      if (previousFrom === undefined) delete process.env.EMAIL_FROM;
      else process.env.EMAIL_FROM = previousFrom;
    }
  });
});

/* -------------------------------------------------------------------------- */
/* Password recovery                                                            */
/* -------------------------------------------------------------------------- */

describe('recovering a lost password', () => {
  test('sets a new password with a code', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestPasswordReset, ctx, {
      input: { identifier: 'rita.kato@example.test' },
    });

    assert.ok(request.code);

    await invoke(resetPassword, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        code: request.code!,
        newPassword: 'Evening-Rwenzori-42',
      },
    });

    const result = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Evening-Rwenzori-42' },
    });

    assert.ok(result.token);
  });

  test('the old password stops working', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestPasswordReset, ctx, {
      input: { identifier: 'rita.kato@example.test' },
    });

    await invoke(resetPassword, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        code: request.code!,
        newPassword: 'Evening-Rwenzori-42',
      },
    });

    const outcome = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    assert.equal(outcome.ok, false);
    assert.match(outcome.error?.message ?? '', /do not match an account/i);
  });

  test('ends every session when the password is recovered', async () => {
    const signedIn = await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestPasswordReset, ctx, {
      input: { identifier: 'rita.kato@example.test' },
    });

    await invoke(resetPassword, ctx, {
      input: {
        identifier: 'rita.kato@example.test',
        code: request.code!,
        newPassword: 'Evening-Rwenzori-42',
      },
    });

    // The session opened at registration is no longer valid.
    const user = await invoke(currentUser, ctx, { token: signedIn.token });
    assert.equal(user, null);
  });

  test('sets a new password with a link token', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestPasswordResetLink, ctx, {
      input: { identifier: 'rita.kato@example.test' },
    });

    assert.ok(request.token);

    // The token itself is never stored.
    const stored = store.all('passwordResetTokens');
    assert.equal(String(stored[0]?.tokenHash).includes(request.token!), false);

    await invoke(resetPasswordWithToken, ctx, {
      token: request.token!,
      newPassword: 'Evening-Rwenzori-42',
    });

    const result = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Evening-Rwenzori-42' },
    });

    assert.ok(result.token);
  });

  test('will not accept the same link token twice', async () => {
    await invoke(signUp, ctx, { input: registration() });

    const request = await invoke(requestPasswordResetLink, ctx, {
      input: { identifier: 'rita.kato@example.test' },
    });

    await invoke(resetPasswordWithToken, ctx, {
      token: request.token!,
      newPassword: 'Evening-Rwenzori-42',
    });

    await assert.rejects(
      () =>
        invoke(resetPasswordWithToken, ctx, {
          token: request.token!,
          newPassword: 'Another-Password-88',
        }),
      /not valid or has expired/i,
    );
  });

  test('says the same thing whether or not the account exists', async () => {
    const request = await invoke(requestPasswordReset, ctx, {
      input: { identifier: 'nobody@example.test' },
    });

    assert.equal(request.sent, true);
  });
});

/* -------------------------------------------------------------------------- */
/* Sessions                                                                     */
/* -------------------------------------------------------------------------- */

describe('managing sessions', () => {
  test('lists the signed-in devices', async () => {
    const signedIn = await invoke(signUp, ctx, { input: registration() });

    const sessions = await invoke(listSessions, ctx, { token: signedIn.token });

    assert.equal(sessions.length, 1);
    assert.equal(sessions[0]?.isCurrent, true);
  });

  test('never returns the session token itself', async () => {
    const signedIn = await invoke(signUp, ctx, { input: registration() });

    const sessions = await invoke(listSessions, ctx, { token: signedIn.token });

    assert.equal(JSON.stringify(sessions).includes(signedIn.token), false);
  });

  test('ends one session', async () => {
    const first = await invoke(signUp, ctx, { input: registration() });
    await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    const sessions = await invoke(listSessions, ctx, { token: first.token });
    const other = sessions.find((session) => !session.isCurrent)!;

    await invoke(revokeSession, ctx, {
      token: first.token,
      sessionId: other.id,
    });

    const remaining = await invoke(listSessions, ctx, { token: first.token });
    assert.equal(remaining.length, 1);
  });

  test('will not end a session belonging to somebody else', async () => {
    // Both accounts live in the same store, so their session ids are
    // distinct and the ownership check is genuinely exercised.
    const mine = await invoke(signUp, ctx, { input: registration({ email: 'a@example.test' }) });

    const theirs = await invoke(signUp, ctx, {
      input: registration({ email: 'b@example.test', phone: '0772999999' }),
    });

    const theirSessions = await invoke(listSessions, ctx, { token: theirs.token });
    const theirSessionId = theirSessions[0]!.id;

    await assert.rejects(
      () =>
        invoke(revokeSession, ctx, {
          token: mine.token,
          sessionId: theirSessionId,
        }),
      /does not exist/i,
    );
  });

  test('ends every session at once', async () => {
    const first = await invoke(signUp, ctx, { input: registration() });
    await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    await invoke(revokeAllSessions, ctx, { token: first.token });

    // Signing out everywhere includes the session in use, so the token no
    // longer works.
    await assert.rejects(() => invoke(listSessions, ctx, { token: first.token }), /sign in/i);
  });

  test('can keep the session in use while ending the others', async () => {
    const first = await invoke(signUp, ctx, { input: registration() });
    await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    await invoke(revokeAllSessions, ctx, { token: first.token, keepCurrent: true });

    const sessions = await invoke(listSessions, ctx, { token: first.token });
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0]?.isCurrent, true);
  });

  test('signing out ends the session', async () => {
    const signedIn = await invoke(signUp, ctx, { input: registration() });

    await invoke(signOut, ctx, { token: signedIn.token });

    const user = await invoke(currentUser, ctx, { token: signedIn.token });
    assert.equal(user, null);
  });

  test('changing the password ends the other sessions but keeps this one', async () => {
    const first = await invoke(signUp, ctx, { input: registration() });
    const second = await invoke(signIn, ctx, {
      input: { email: 'rita.kato@example.test', password: 'Sunrise-Kilimanjaro-77' },
    });

    await invoke(changePassword, ctx, {
      token: first.token,
      input: {
        currentPassword: 'Sunrise-Kilimanjaro-77',
        newPassword: 'Evening-Rwenzori-42',
      },
    });

    // The session in use survives.
    const stillHere = await invoke(currentUser, ctx, { token: first.token });
    assert.ok(stillHere);

    // The other one does not.
    const gone = await invoke(currentUser, ctx, { token: second.token });
    assert.equal(gone, null);
  });

  test('changing the password needs the current one', async () => {
    const signedIn = await invoke(signUp, ctx, { input: registration() });

    await assert.rejects(
      () =>
        invoke(changePassword, ctx, {
          token: signedIn.token,
          input: {
            currentPassword: 'Wrong-Password-99',
            newPassword: 'Evening-Rwenzori-42',
          },
        }),
      /current password is not correct/i,
    );
  });

  test('refuses an unknown token', async () => {
    const user = await invoke(currentUser, ctx, { token: 'not-a-real-token' });

    assert.equal(user, null);
  });
});
