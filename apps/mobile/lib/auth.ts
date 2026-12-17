import {
  identifierSignInSchema,
  passwordResetCompleteSchema,
  otpRequestSchema,
  otpVerifySchema,
  passwordResetRequestSchema,
  registerSchema,
} from '@webinfo-net/validation';
import type { AppLocale, DashboardDestination, SessionUser } from '@webinfo-net/shared';

import { clearSession, convexAction, convexMutation, convexQuery, persistSession } from './session';

export { mobileRouteFor, type MobileRoute } from './destination';

/**
 * Signing in and signing up on the phone.
 *
 * The rules are the shared ones — the same schemas the website and the
 * backend use — so a password the website accepts is a password the phone
 * accepts, and the message a visitor gets is the same message.
 */

/** The outcome of a sign-in attempt. */
export interface SignInResult {
  ok: boolean;
  /** Why the attempt was refused. Empty when it succeeded. */
  error?: string;
  /** The account, when the attempt succeeded. */
  user?: SessionUser | null;
  /** The dashboard the account belongs to. */
  dashboard?: DashboardDestination | null;
  /** Whether the account still has to verify an email address or a number. */
  verificationRequired?: string[];
  mfaRequired?: boolean;
  mfaChallengeToken?: string;
  mfaDestination?: string;
}

/** The outcome of a sign-up attempt. */
export interface SignUpResult extends SignInResult {
  token?: string;
}

/**
 * Sign in with an email address or a phone number, and a password.
 *
 * A failed attempt is **returned**, not thrown: the backend answers a wrong
 * password with a result rather than an error, so that the answer is the same
 * whether the account exists or not.
 */
export async function signIn(identifier: string, password: string): Promise<SignInResult> {
  const input = identifierSignInSchema.safeParse({ identifier, password });

  if (!input.success) {
    return { ok: false, error: input.error.issues[0]?.message ?? 'Check the details you entered.' };
  }

  try {
    const result = await convexMutation<{
      ok: boolean;
      error?: string;
      token?: string;
      user?: SessionUser | null;
      dashboard?: DashboardDestination | null;
      verificationRequired?: string[];
      mfaRequired?: boolean;
      challengeToken?: string;
    }>('auth:signInWithIdentifier', { input: input.data });

    if (!result.ok) {
      return { ok: false, error: result.error ?? 'Those details were not accepted.' };
    }

    if (result.mfaRequired && result.challengeToken) {
      const delivery = await convexAction<{ sent: boolean; destination?: string }>(
        'auth:sendPrivilegedMfaCode',
        { challengeToken: result.challengeToken },
      );
      return {
        ok: true,
        mfaRequired: true,
        mfaChallengeToken: result.challengeToken,
        mfaDestination: delivery.destination,
      };
    }

    if (result.token) await persistSession(result.token);

    return {
      ok: true,
      user: result.user ?? null,
      dashboard: result.dashboard ?? null,
      verificationRequired: result.verificationRequired,
    };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
}

/** Complete a password-verified privileged login with its email code. */
export async function verifyPrivilegedMfa(
  challengeToken: string,
  code: string,
): Promise<SignInResult> {
  try {
    const result = await convexMutation<{
      token?: string;
      user?: SessionUser | null;
      dashboard?: DashboardDestination | null;
      error?: { message: string };
    }>('auth:verifyPrivilegedMfa', { challengeToken, code });
    if (!result.token)
      return { ok: false, error: result.error?.message ?? 'The code was not accepted.' };
    await persistSession(result.token);
    return { ok: true, user: result.user ?? null, dashboard: result.dashboard ?? null };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
}

/**
 * Create an account.
 *
 * The password rules are enforced on the server as well as here, and the
 * server's message wins: it knows more about the account than the form does.
 */
export async function signUp(input: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role?: 'customer' | 'buyer' | 'property-seeker' | 'tenant' | 'landlord' | 'agent';
  preferredLanguage?: AppLocale;
  acceptedTerms: true;
}): Promise<SignUpResult> {
  const parsed = registerSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Check the details you entered.',
    };
  }

  try {
    const result = await convexMutation<{
      token: string;
      user?: SessionUser | null;
      dashboard?: DashboardDestination | null;
      verificationRequired?: string[];
    }>('auth:signUp', { input: parsed.data });

    await persistSession(result.token);

    return {
      ok: true,
      token: result.token,
      user: result.user ?? null,
      dashboard: result.dashboard ?? null,
      verificationRequired: result.verificationRequired,
    };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
}

/**
 * The signed-in account and the dashboard it belongs to.
 *
 * The backend answers with the account inside an envelope — the profile, the
 * memberships and the sessions travel with it — so the account is taken out
 * of the envelope here. Reading the envelope as though it were the account
 * is what made the phone show a blank name and hide the agency menu.
 */
export async function getAccountState(): Promise<{
  user: SessionUser;
  dashboard: DashboardDestination | null;
} | null> {
  const result = await convexQuery<{
    account: SessionUser;
    dashboard?: DashboardDestination | null;
  }>('auth:myAccount');

  if (!result?.account) return null;

  return { user: result.account, dashboard: result.dashboard ?? null };
}

/** The signed-in account, or null when nobody is signed in. */
export async function getAccount(): Promise<SessionUser | null> {
  const state = await getAccountState();

  return state?.user ?? null;
}

/** End this session. */
export async function signOut(): Promise<void> {
  try {
    await convexMutation('auth:signOut');
  } catch {
    // The session is ended on the device either way.
  }

  await clearSession();
}

/** Ask for a one-time code. */
export async function requestOtp(input: {
  identifier: string;
  purpose: 'sign-in' | 'sign-up' | 'verify-email' | 'verify-phone' | 'reset-password' | 'login-2fa';
  channel?: 'email' | 'sms';
}): Promise<{ ok: boolean; error?: string; destination?: string }> {
  const parsed = otpRequestSchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Check the details you entered.',
    };
  }

  try {
    const result = await convexAction<{ sent: boolean; destination?: string }>('auth:requestOtp', {
      input: parsed.data,
    });

    return { ok: result.sent, destination: result.destination };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
}

/** Enter a one-time code. */
export async function verifyOtp(input: {
  identifier: string;
  code: string;
  purpose: 'sign-in' | 'sign-up' | 'verify-email' | 'verify-phone' | 'reset-password' | 'login-2fa';
}): Promise<SignInResult> {
  const parsed = otpVerifySchema.safeParse(input);

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Check the details you entered.',
    };
  }

  try {
    const result = await convexMutation<{
      ok: boolean;
      error?: string;
      token?: string;
      user?: SessionUser | null;
      verificationRequired?: string[];
    }>('auth:verifyOtp', { input: parsed.data });

    if (!result.ok) {
      return { ok: false, error: result.error ?? 'That code was not accepted.' };
    }

    if (result.token) await persistSession(result.token);

    return {
      ok: true,
      user: result.user ?? null,
      verificationRequired: result.verificationRequired,
    };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
}

/**
 * Ask for a password reset code.
 *
 * The answer never says whether the account exists, and neither does the
 * phone: telling a stranger that an address is registered is a way of
 * enumerating the platform's users.
 */
export async function requestPasswordReset(
  identifier: string,
): Promise<{ ok: boolean; error?: string; destination?: string }> {
  const parsed = passwordResetRequestSchema.safeParse({ identifier });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Check the details you entered.',
    };
  }

  try {
    const result = await convexAction<{ sent: boolean; destination?: string }>(
      'auth:requestPasswordReset',
      { input: parsed.data },
    );
    return { ok: result.sent, destination: result.destination };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
}

/** Set a new password with the code sent to the account email. */
export async function resetPassword(
  identifier: string,
  code: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  const parsed = passwordResetCompleteSchema.safeParse({ identifier, code, newPassword });

  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? 'Check the details you entered.',
    };
  }

  try {
    await convexMutation('auth:resetPassword', { input: parsed.data });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: messageOf(error) };
  }
}

/** The message an error carries, in a form a person can read. */
function messageOf(error: unknown): string {
  if (error instanceof Error && error.message) {
    if (/network|fetch failed|request failed|timed? ?out/i.test(error.message)) {
      return 'We could not reach WEB INFO-NET. Check your connection and try again.';
    }
    return error.message;
  }

  return 'Something went wrong. Try again in a moment.';
}
