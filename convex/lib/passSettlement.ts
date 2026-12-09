/**
 * The one door that issues viewing credits.
 *
 * Every path that can grant a customer viewing credits goes through this
 * module: the provider callback that settles a gateway payment, and nothing
 * else. There used to be a second door — an agency recording that a customer
 * had paid, which meant a pass could be issued on the strength of somebody's
 * word, and, for a cash payment, on the strength of money that had been
 * handed over. That door is closed.
 *
 * That matters because the promise the platform makes is precise — *a
 * verified payment issues credits, exactly once* — and a promise that precise
 * is only as good as the number of places that can break it.
 *
 * What this module guarantees:
 *
 *  1. The entitlement and the ledger entry that grants its credits are written
 *     in the same atomic step, so a credit can never exist without a payment
 *     behind it.
 *  2. The entitlement starts empty and the *issue* movement is what grants
 *     the credits, so the counters and the ledger can never disagree about
 *     how many credits were bought.
 *  3. The caller supplies the payment that caused it, so the ledger always
 *     points back at the money.
 */
import { applyCreditMovement } from './credits.js';
import { now } from './session.js';
import type { Doc, Id, MutationCtx } from './types.js';

/** What a settlement of a viewing pass produced. */
export interface ViewingPassSettlement {
  /** The entitlement the credits now live in. */
  entitlementId: Id<'passEntitlements'>;
  /** How many credits were granted. */
  credits: number;
  /** When they were granted. */
  issuedAt: number;
}

/** What a settlement needs to know. */
export interface ViewingPassSettlementInput {
  /** The package that was bought. */
  package: Doc<'viewingPackages'>;
  /** The account the credits are for. */
  userId: Id<'users'>;
  /** The payment that paid for them. */
  paymentId: Id<'passPayments'> | Id<'paymentTransactions'>;
  /** The payment's reference, recorded on the ledger. */
  reference: string;
  /** The account that caused the settlement. */
  performedByUserId: Id<'users'>;
}

/**
 * Issue the credits a paid viewing pass is worth.
 *
 * The caller must have already established that the payment settled. This
 * module does not check the payment — it is the settlement step, not the
 * check — but it is the only place a credit is ever granted.
 */
export async function issueViewingPassEntitlement(
  ctx: MutationCtx,
  input: ViewingPassSettlementInput,
): Promise<ViewingPassSettlement> {
  const timestamp = now();
  const pkg = input.package;

  const entitlementId = await ctx.db.insert('passEntitlements', {
    agencyId: pkg.agencyId,
    packageId: pkg._id,
    userId: input.userId,
    creditsTotal: 0,
    creditsReserved: 0,
    creditsConsumed: 0,
    status: 'active',
    issuedAt: timestamp,
    expiresAt: timestamp + pkg.validityDays * 24 * 60 * 60 * 1000,
    issuedByUserId: input.performedByUserId,
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const entitlement = await ctx.db.get(entitlementId);

  if (!entitlement) {
    throw new Error('The entitlement could not be created.');
  }

  await applyCreditMovement(ctx, {
    entitlement,
    reason: 'issue',
    amount: pkg.credits,
    performedByUserId: input.performedByUserId,
    paymentId: input.paymentId,
    reference: input.reference,
    status: 'active',
  });

  return {
    entitlementId,
    credits: pkg.credits,
    issuedAt: timestamp,
  };
}
