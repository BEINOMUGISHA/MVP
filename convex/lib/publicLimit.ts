/**
 * Throttling for the public forms.
 *
 * Three places let a stranger write to the database without an account: the
 * contact form, the enquiry form and the view counter. They are open on
 * purpose — a person who wants to ask about a property should not have to
 * register first, and a person browsing should not be stopped at the first
 * screen. An open door still needs a lock, though: without one, a script can
 * fill the support inbox, bury an agent in enquiries, or inflate a listing's
 * view count until the number means nothing.
 *
 * Two counters are kept, and they are kept apart on purpose:
 *
 *  - the **identity** counter is keyed by the person the form names — the
 *    email address, in its canonical form. It holds one person to a sensible
 *    number of messages.
 *  - the **address** counter is keyed by the address the request came from.
 *    It holds one host to a sensible number of messages however many names
 *    it uses.
 *
 * Neither counter sees the other's attack on its own, which is why both are
 * needed: the identity counter cannot see an attacker who names a different
 * address every time, and the address counter cannot see an attacker who
 * moves to a different host every time.
 *
 * The address is worth only as much as the caller is worth. A server-side
 * route that reads the address from the HTTP request can be trusted with it;
 * a browser that sends its own address can lie, and the identity counter is
 * what still holds. A caller that sends no address at all is counted only
 * against the identity counter.
 *
 * The counters are kept apart from the sign-in limiter's own table on
 * purpose. The fraud scan reads the sign-in table and counts a burst of
 * failures; a contact form is not a failed sign-in, and counting it as one
 * would raise a security signal against a visitor who simply asked a
 * question.
 */
import { ConvexError } from 'convex/values';

import type { MutationCtx } from './types.js';

/** The writes that are open to anybody. */
export type PublicWriteKind = 'contact' | 'inquiry' | 'view' | 'viewing-pass';

/** What each kind of public write is allowed. */
export interface PublicWriteLimits {
  /** How many writes one identity may make in the window. */
  perIdentity: number;
  /** How many writes one address may make in the window. */
  perAddress: number;
}

/**
 * The limits that apply to each kind of public write.
 *
 * The address limit is generous on purpose. Mobile networks in Uganda put
 * thousands of people behind one address, so a tight limit on the address
 * alone would turn an ordinary morning into a lock-out for everybody behind
 * it. The identity limit is the one that does the real work; the address
 * limit is the net underneath it, for a host that is spraying a thousand
 * names.
 */
export const PUBLIC_WRITE_LIMITS: Record<PublicWriteKind, PublicWriteLimits> = {
  contact: { perIdentity: 10, perAddress: 60 },
  inquiry: { perIdentity: 10, perAddress: 60 },
  view: { perIdentity: 0, perAddress: 1000 },
  'viewing-pass': { perIdentity: 10, perAddress: 60 },
};

/** The window the counters are counted over. */
export const PUBLIC_WRITE_WINDOW_MS = 60 * 60 * 1000;

/**
 * The message a visitor is shown when the limit is reached.
 *
 * It says what happened and what to do about it, and it does not say which
 * limit was reached — the two are told apart so that the form cannot be used
 * to work out whether an address is being watched.
 */
const TOO_MANY_MESSAGES =
  'You have sent several messages in a short time. Please wait a little while before sending another.';

/**
 * Count the writes made under an identity since the window opened.
 */
export async function countPublicWrites(
  ctx: MutationCtx,
  kind: PublicWriteKind,
  identifier: string,
): Promise<number> {
  const attempts = await ctx.db
    .query('publicWriteAttempts')
    .withIndex('by_kind_identifier_created', (q) =>
      q.eq('kind', kind).eq('identifier', identifier).gte('createdAt', Date.now() - PUBLIC_WRITE_WINDOW_MS),
    )
    .collect();

  return attempts.length;
}

/**
 * Count the writes made from an address since the window opened.
 *
 * The count is taken over every identity tried from the address, so it does
 * not care how many names the caller uses.
 */
export async function countPublicWritesFromAddress(
  ctx: MutationCtx,
  kind: PublicWriteKind,
  ipAddress: string,
): Promise<number> {
  const attempts = await ctx.db
    .query('publicWriteAttempts')
    .withIndex('by_kind_address_created', (q) =>
      q.eq('kind', kind).eq('ipAddress', ipAddress).gte('createdAt', Date.now() - PUBLIC_WRITE_WINDOW_MS),
    )
    .collect();

  return attempts.length;
}

/**
 * Refuse the write when it has been made too often.
 *
 * A caller that names no identity is counted against the address alone, and
 * a caller that says no address is counted against the identity alone. A
 * caller that says neither is not counted at all — there is nothing to count
 * it against, and refusing every such write would refuse the platform's own
 * administrative tooling.
 */
export async function assertPublicWriteAllowed(
  ctx: MutationCtx,
  input: { kind: PublicWriteKind; identifier?: string; ipAddress?: string },
): Promise<void> {
  const limits = PUBLIC_WRITE_LIMITS[input.kind];

  if (input.identifier) {
    const writes = await countPublicWrites(ctx, input.kind, input.identifier);

    if (limits.perIdentity > 0 && writes >= limits.perIdentity) {
      throw new ConvexError({ code: 'rate-limited', message: TOO_MANY_MESSAGES });
    }
  }

  if (input.ipAddress) {
    const writes = await countPublicWritesFromAddress(ctx, input.kind, input.ipAddress);

    if (limits.perAddress > 0 && writes >= limits.perAddress) {
      throw new ConvexError({ code: 'rate-limited', message: TOO_MANY_MESSAGES });
    }
  }
}

/**
 * Record one public write against the counters.
 *
 * Only a write that was actually made is recorded. A refused write changes
 * nothing, which is what keeps the counter honest: the count rises to the
 * limit and then stops, and every further attempt is refused because the
 * count is still at the limit.
 */
export async function recordPublicWrite(
  ctx: MutationCtx,
  input: { kind: PublicWriteKind; identifier?: string; ipAddress?: string },
): Promise<void> {
  // The optional fields are left out rather than written as undefined, so
  // the document holds only what the caller actually said.
  const attempt: {
    kind: PublicWriteKind;
    identifier?: string;
    ipAddress?: string;
    createdAt: number;
  } = { kind: input.kind, createdAt: Date.now() };

  if (input.identifier) attempt.identifier = input.identifier;
  if (input.ipAddress) attempt.ipAddress = input.ipAddress;

  await ctx.db.insert('publicWriteAttempts', attempt);
}
