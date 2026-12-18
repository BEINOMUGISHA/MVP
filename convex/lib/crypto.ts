/**
 * Cryptographic primitives for the backend.
 *
 * Everything here runs inside the Convex runtime, so it is built on the Web
 * Crypto API rather than on Node's `crypto` module — that keeps it portable
 * across every Convex runtime and lets the test suite drive the real code
 * path rather than a stand-in.
 *
 * The rules the rest of the backend relies on:
 *
 *  - a password is never stored, only a salted, peppered PBKDF2 digest;
 *  - a one-time code is never stored, only a SHA-256 digest of it;
 *  - two secrets are compared without leaking their contents through timing.
 */

/**
 * How many rounds of PBKDF2 are applied.
 *
 * The value is recorded inside every stored hash, so it can be raised later
 * without invalidating the passwords that are already on file — the next
 * successful sign-in simply re-hashes with the stronger setting.
 */
const PBKDF2_ITERATIONS = 210_000;

/** The digest length, in bits. */
const PBKDF2_BITS = 256;

/** How many bytes of salt each password gets. */
const SALT_BYTES = 16;

/** How many bytes of entropy a session or reset token gets. */
const TOKEN_BYTES = 32;

/** How many digits a one-time code has. */
const OTP_DIGITS = 6;

/** The identifier that marks a stored value as a PBKDF2 digest. */
const ALGORITHM = 'pbkdf2-sha256';

/** Alphabet used for the customer-facing viewing access code. */
const VIEWING_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * The secret pepper, read from the environment.
 *
 * A pepper is a server-side secret mixed into every digest. It means that a
 * stolen copy of the database is not enough to mount an offline attack: the
 * attacker also needs the value that lives in the deployment's environment.
 *
 * The pepper is optional — a deployment without one still gets salted PBKDF2 —
 * but a production deployment should always set it.
 */
function pepper(): string {
  return process.env.AUTH_PEPPER ?? '';
}

/** A random salt, as hex. */
export function createSalt(): string {
  return randomHex(SALT_BYTES);
}

/** A random opaque token, as hex. */
export function createOpaqueToken(): string {
  return randomHex(TOKEN_BYTES);
}

/** A readable code from an alphabet whose length divides 256. */
export function createRandomCode(alphabet: string, length: number): string {
  if (alphabet.length < 2 || alphabet.length > 256 || 256 % alphabet.length !== 0) {
    throw new Error('The code alphabet length must divide 256.');
  }
  if (!Number.isInteger(length) || length < 1) {
    throw new Error('The code length must be a positive integer.');
  }

  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => alphabet.charAt(byte % alphabet.length)).join('');
}

/** Create a readable viewing code only once a viewing payment has settled. */
export function createViewingAccessCode(): string {
  return `VW-${createRandomCode(VIEWING_CODE_ALPHABET, 4)}-${createRandomCode(VIEWING_CODE_ALPHABET, 4)}`;
}

/** A numeric one-time code of the given length. */
export function createOtpCode(digits = OTP_DIGITS): string {
  if (!Number.isInteger(digits) || digits < 1 || digits > 32) {
    throw new Error('The one-time code length must be between 1 and 32 digits.');
  }

  const values = new Uint8Array(digits);
  let written = 0;

  // Reject the six values above 249 so each decimal digit has the same chance.
  while (written < digits) {
    const bytes = crypto.getRandomValues(new Uint8Array((digits - written) * 2));
    for (const byte of bytes) {
      if (byte >= 250) continue;
      values[written] = byte % 10;
      written += 1;
      if (written === digits) break;
    }
  }

  return Array.from(values).join('');
}

/** Random bytes, as hex. */
function randomHex(byteCount: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteCount));
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Derive a PBKDF2 digest from a password and a salt.
 */
async function deriveBits(password: string, salt: string, iterations: number): Promise<string> {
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
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    PBKDF2_BITS,
  );

  return Array.from(new Uint8Array(bits))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hash a password for storage.
 *
 * The result carries everything needed to verify it later — the algorithm,
 * the round count, the salt and the digest — in one string, so the stored
 * value can be checked without the backend having to guess which settings
 * were in force when it was written.
 */
export async function hashPassword(password: string, salt: string): Promise<string> {
  const digest = await deriveBits(`${password}${pepper()}`, salt, PBKDF2_ITERATIONS);
  return `${ALGORITHM}$${PBKDF2_ITERATIONS}$${salt}$${digest}`;
}

/**
 * Check a password against a stored digest.
 *
 * Returns false rather than throwing for a malformed digest, because a
 * corrupt record must not be able to crash the sign-in path — and must not
 * be treated as a match either.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 4) return false;

  const algorithm = parts[0];
  const iterationsRaw = parts[1];
  const salt = parts[2];
  const expected = parts[3];

  if (algorithm !== ALGORITHM) return false;
  if (!iterationsRaw || !salt || !expected) return false;

  const iterations = Number.parseInt(iterationsRaw, 10);
  if (!Number.isInteger(iterations) || iterations < 1) return false;

  const candidate = await deriveBits(`${password}${pepper()}`, salt, iterations);
  return safeEqual(candidate, expected);
}

/**
 * Hash a high-entropy secret — a one-time code or a reset token.
 *
 * SHA-256 is enough here, and deliberately not PBKDF2: these values are
 * random rather than chosen, so there is no dictionary to slow an attacker
 * down. They are still stored as digests, so reading the table does not hand
 * over a code that is still valid.
 */
export async function hashSecret(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Compare two strings without leaking their contents through timing.
 *
 * The length check is unavoidable — a digest of a different length cannot
 * match — but the comparison itself takes the same time for every candidate
 * of the same length.
 */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;

  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }

  return difference === 0;
}

/** Lower-case and trim an email address so lookups are case-insensitive. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * The passwords people reach for when asked to choose one.
 *
 * The shared schema already enforces length and character classes; this list
 * catches the passwords that satisfy those rules but are still worthless.
 */
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'qwerty123',
  'letmein123',
  'welcome123',
  'admin123',
  'iloveyou',
  'abc12345',
  '12345678',
  'qwertyui',
  'password12',
]);

/**
 * Reduce a value to its letters and digits, in lower case.
 *
 * Used to spot a password that is built from the person's own details: the
 * name "Rita Kato" and the password "rita-kato-99" are the same words with
 * different punctuation between them.
 */
function fold(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * The reasons a password may be rejected, beyond the shared schema's rules.
 *
 * Returned as a list rather than a single error so the caller can show every
 * problem at once.
 */
export function passwordWeaknesses(password: string, personal: string[] = []): string[] {
  const issues: string[] = [];

  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    issues.push('This password is too common. Choose something less predictable.');
  }

  const folded = fold(password);

  for (const value of personal) {
    // An email address contributes its local part too — "rita.kato" is the
    // part a person thinks of as their name.
    const candidates = [fold(value)];
    const at = value.indexOf('@');
    if (at > 0) candidates.push(fold(value.slice(0, at)));

    for (const candidate of candidates) {
      // A password that contains the person's own name, email address or phone
      // number is easy to guess from information the attacker already has.
      if (candidate.length >= 4 && folded.includes(candidate)) {
        issues.push('This password must not contain your name, email address or phone number.');
        return issues;
      }
    }
  }

  return issues;
}
