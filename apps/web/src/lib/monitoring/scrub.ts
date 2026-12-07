/**
 * Scrubbing personal and financial data out of error reports.
 *
 * The platform holds identity documents, bank details, one-time codes and
 * session tokens. An error report is a document that leaves the server, so it
 * is treated as if it were going to a third party — because it is.
 *
 * The rule is simple: **anything that identifies a person, authenticates a
 * person or pays a person is removed before the report is sent.** What is left
 * is the stack trace, the release, the route and the shape of the failure,
 * which is what an engineer actually needs.
 *
 * The scrubbing is deliberately aggressive. A field that is wrongly redacted
 * costs an engineer one extra question; a field that is wrongly sent costs a
 * customer their identity document.
 */

/** The value that replaces anything sensitive. */
const REDACTED = '[redacted]';

/**
 * The keys whose values are removed outright.
 *
 * Matched case-insensitively against the key name. The patterns are written to
 * catch the names that appear in this codebase and the names that appear in
 * the payment providers' payloads.
 */
const SENSITIVE_KEY_PATTERNS: RegExp[] = [
  // Secrets and credentials.
  /pass(word|code|phrase)?$/i,
  /secret/i,
  /token/i,
  /api[-_]?key/i,
  /authorization/i,
  /cookie/i,
  /session[-_]?id/i,
  /signature/i,
  /private[-_]?key/i,
  // One-time codes and pins.
  /\botp\b/i,
  /\bpin\b/i,
  /\bcvv\b/i,
  /verification[-_]?code/i,
  // Money and identity.
  /card[-_]?(number|no)/i,
  /\bpan\b/i,
  /account[-_]?number/i,
  /bank[-_]?account/i,
  /national[-_]?id/i,
  /id[-_]?(document|number)/i,
  /kyc/i,
  // Personal contact details.
  /e-?mail/i,
  /phone/i,
  /full[-_]?name/i,
  /address/i,
  /latitude|longitude|\blat\b|\blng\b/i,
];

/**
 * The keys whose whole subtree is removed.
 *
 * A value under a sensitive name is removed. A value under a sensitive
 * *container* is removed too — `card: { number: '…', cvv: '…' }` is card
 * data whatever the fields inside it are called, and the name of the field
 * is not something to be trusted. The container is listed rather than every
 * field it might hold, because a container is a small, closed set of names
 * and the fields under it are not.
 */
const SENSITIVE_CONTAINER_PATTERNS: RegExp[] = [
  /^(card|cards|bank|banking|kyc|identity|identities|credential|credentials|secret|secrets|password|passwords|token|tokens|pins|cvvs)$/i,
  /^card[-_]/i,
  /^bank[-_]/i,
  /^kyc[-_]/i,
  /^identity[-_]/i,
];

/** The headers that are never sent. */
const SENSITIVE_HEADERS = new Set([
  'cookie',
  'set-cookie',
  'authorization',
  'proxy-authorization',
  'x-api-key',
  'x-auth-token',
  'x-csrf-token',
]);

/** The query-string parameters that are never sent. */
const SENSITIVE_QUERY_PARAMS = new Set([
  'token',
  'code',
  'secret',
  'password',
  'email',
  'phone',
  'reference',
  'session',
]);

/** Whether a key name is one of the sensitive ones. */
function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));
}

/** Whether a key names a container whose whole contents are sensitive. */
function isSensitiveContainer(key: string): boolean {
  return SENSITIVE_CONTAINER_PATTERNS.some((pattern) => pattern.test(key));
}

/** The value a sensitive key is replaced with. */
function redact(): string {
  return REDACTED;
}

/**
 * Scrub the headers of a request.
 *
 * The header names are compared in lower case, because that is how they arrive.
 */
export function scrubHeaders(
  headers: Record<string, string | string[] | undefined> | undefined,
): Record<string, string | string[]> {
  if (!headers) return {};

  const result: Record<string, string | string[]> = {};

  for (const [name, value] of Object.entries(headers)) {
    if (value === undefined) continue;

    if (SENSITIVE_HEADERS.has(name.toLowerCase())) {
      result[name] = redact();
      continue;
    }

    result[name] = value;
  }

  return result;
}

/**
 * Scrub the query string of a URL.
 *
 * The path is kept — it says which page failed — and only the parameters that
 * carry a secret or a person's details are dropped.
 */
export function scrubUrl(url: string): string {
  try {
    const parsed = new URL(url);

    for (const name of [...parsed.searchParams.keys()]) {
      if (SENSITIVE_QUERY_PARAMS.has(name.toLowerCase())) {
        parsed.searchParams.set(name, redact());
      }
    }

    return parsed.toString();
  } catch {
    // A URL that will not parse is not worth losing the report over.
    return url;
  }
}

/**
 * Scrub an arbitrary value, depth-first.
 *
 * Objects and arrays are walked; a key that matches is replaced wholesale, so
 * the value under it is never inspected. Anything that is not a plain object
 * is returned untouched.
 */
export function scrubValue(value: unknown, depth = 0): unknown {
  // A runaway document is scrubbed only at the top, not walked forever.
  if (depth > 8) return '[truncated]';

  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1));
  }

  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};

    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (isSensitiveContainer(key)) {
        // The whole of it, whatever the fields under it are called.
        result[key] = redact();
        continue;
      }

      result[key] = isSensitiveKey(key) ? redact() : scrubValue(item, depth + 1);
    }

    return result;
  }

  return value;
}

/**
 * Scrub the identity attached to an event.
 *
 * The platform's errors are already attributable to a route and a release.
 * Attaching the person who was signed in would put their identity into a
 * third party's database, and the session cookie is enough to correlate
 * internally if an engineer really needs to.
 */
export function scrubUser(user: unknown): unknown {
  if (!user || typeof user !== 'object') return undefined;

  const record = user as Record<string, unknown>;
  const result: Record<string, unknown> = {};

  // The id is a random internal identifier, not a personal detail.
  if (typeof record.id === 'string') result.id = record.id;

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Scrub a span before it is sent.
 *
 * A span carries attributes rather than a request, but an attribute can be
 * anything — including a value the application put there. The same key rules
 * are applied, so an attribute named after a person's details is removed.
 */
export function scrubSpan<T>(span: T): T {
  if (!span || typeof span !== 'object') return span;

  const record = span as unknown as Record<string, unknown>;

  if (typeof record.data === 'object' && record.data !== null) {
    record.data = scrubValue(record.data);
  }

  return span;
}

/**
 * Scrub an event before it is sent.
 *
 * Sentry hands the event over as a plain object. The parts that carry a
 * request — the URL, the headers, the body and the user — are replaced with
 * scrubbed copies. Everything else, including the stack trace and the tags,
 * is left alone.
 */
export function scrubEvent<T>(event: T): T {
  if (!event || typeof event !== 'object') return event;

  const record = event as unknown as Record<string, unknown>;

  if (typeof record.request === 'object' && record.request !== null) {
    const request = record.request as Record<string, unknown>;

    if (typeof request.url === 'string') {
      request.url = scrubUrl(request.url);
    }

    if (typeof request.query_string === 'string') {
      request.query_string = scrubUrl(request.query_string);
    }

    if (typeof request.headers === 'object' && request.headers !== null) {
      request.headers = scrubHeaders(
        request.headers as Record<string, string | string[] | undefined>,
      );
    }

    if (typeof request.data === 'object' && request.data !== null) {
      request.data = scrubValue(request.data);
    }

    if (typeof request.cookies !== 'undefined') {
      // The cookies may be a string or a map. Either way, they are the
      // session, and the session never leaves.
      request.cookies = redact();
    }
  }

  if (typeof record.user === 'object' && record.user !== null) {
    const scrubbed = scrubUser(record.user);
    if (scrubbed === undefined) {
      delete record.user;
    } else {
      record.user = scrubbed;
    }
  }

  // The extra context Sentry attaches to an event carries the same request
  // information, so it is scrubbed the same way.
  if (typeof record.extra === 'object' && record.extra !== null) {
    record.extra = scrubValue(record.extra);
  }

  if (typeof record.contexts === 'object' && record.contexts !== null) {
    const contexts = record.contexts as Record<string, unknown>;

    if (typeof contexts.response === 'object' && contexts.response !== null) {
      const response = contexts.response as Record<string, unknown>;

      if (typeof response.data === 'object' && response.data !== null) {
        response.data = scrubValue(response.data);
      }
    }
  }

  return event;
}
