/**
 * The address a request came from.
 *
 * The hosting platform writes the caller's address into the request before it
 * reaches the application, so this is the server's own reading of where the
 * request came from — not the caller's claim about it.
 *
 * The value is worth only as much as the caller is worth, and it is used that
 * way: it is one of two counters behind a public form, and the other counter
 * is keyed by the identity the form names. A caller that sends its own
 * address can lie and weaken the address counter, but it cannot weaken the
 * identity one.
 *
 * The value is checked before it is used. A header can hold anything at all,
 * and an address is stored in the database and used as an index key, so only
 * something that could be an address is kept.
 */

/** The characters an IPv4 or IPv6 address is made of. */
const ADDRESS_PATTERN = /^[0-9a-fA-F:.]{3,45}$/;

/**
 * The address the request came from, or `undefined` when there is not one.
 *
 * `x-real-ip` is preferred because a platform that sets it sets it to one
 * address. `x-forwarded-for` is the fallback, and it may hold a chain, of
 * which the first entry is the caller.
 */
export function clientAddress(request: Request): string | undefined {
  const candidates = [
    request.headers.get('x-real-ip'),
    request.headers.get('x-forwarded-for')?.split(',')[0],
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;

    const trimmed = candidate.trim();

    if (ADDRESS_PATTERN.test(trimmed)) return trimmed;
  }

  return undefined;
}
