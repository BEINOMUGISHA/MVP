/**
 * Talking to a provider's API.
 *
 * The helpers here are deliberately small and deliberately strict. A provider
 * that is slow, that answers with an error, or that answers with something
 * that is not JSON must not be able to hang a payment or leave it in a state
 * nobody can explain.
 *
 * Every call has a timeout, and every failure becomes an error with the
 * provider's own words in it — because "the request timed out" and "the
 * provider said the subscription is suspended" need very different responses
 * from an operator.
 */

/** How long a provider has to answer, in milliseconds. */
export const PROVIDER_TIMEOUT_MS = 20_000;

/**
 * A provider answered with an error.
 */
export class ProviderError extends Error {
  /** The provider that failed. */
  readonly provider: string;

  /** The provider's own status code, when there was one. */
  readonly status: number | undefined;

  constructor(provider: string, message: string, status?: number) {
    super(message);
    this.name = 'ProviderError';
    this.provider = provider;
    this.status = status;
  }
}

/**
 * Call a provider's API and read the JSON answer.
 *
 * @throws {ProviderError} when the provider is unreachable, is slow, or
 * answers with anything other than a 2xx.
 */
export async function requestJson(
  provider: string,
  url: string,
  init: {
    method: 'GET' | 'POST';
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
  },
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), init.timeoutMs ?? PROVIDER_TIMEOUT_MS);

  let response: Response;

  try {
    response = await fetch(url, {
      method: init.method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
  } catch (error) {
    const aborted = controller.signal.aborted;
    throw new ProviderError(
      provider,
      aborted
        ? `The ${provider} API did not answer within ${init.timeoutMs ?? PROVIDER_TIMEOUT_MS}ms.`
        : `The ${provider} API could not be reached: ${describe(error)}`,
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text().catch(() => '');

  if (!response.ok) {
    throw new ProviderError(
      provider,
      `The ${provider} API answered ${response.status}: ${text.slice(0, 500)}`,
      response.status,
    );
  }

  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ProviderError(
      provider,
      `The ${provider} API answered with something that is not JSON.`,
    );
  }
}

/**
 * The basic-auth header value for a provider's API credentials.
 */
export function basicAuth(username: string, password: string): string {
  const encoded = base64(`${username}:${password}`);
  return `Basic ${encoded}`;
}

/**
 * Base64 for a string.
 *
 * Implemented here rather than taken from `Buffer` or `btoa` because the
 * backend runs in a runtime that has neither guarantee, and the encoding is
 * needed for every provider that authenticates with basic auth.
 */
export function base64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  let output = '';

  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    const triple = (first << 16) | (second << 8) | third;

    output += alphabet.charAt((triple >> 18) & 0x3f);
    output += alphabet.charAt((triple >> 12) & 0x3f);
    output += index + 1 < bytes.length ? alphabet.charAt((triple >> 6) & 0x3f) : '=';
    output += index + 2 < bytes.length ? alphabet.charAt(triple & 0x3f) : '=';
  }

  return output;
}

/** A readable description of a thrown value. */
function describe(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}
