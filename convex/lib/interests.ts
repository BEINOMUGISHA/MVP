import type { Ctx, Doc, Id, MutationCtx } from './types.js';

/**
 * Who to tell that a customer has shown interest.
 *
 * ## The agent goes first
 *
 * The agent who owns the listing is told the moment a customer makes contact —
 * an enquiry, a viewing request, a pass, an offer. Nothing waits on the agent:
 * they are the one who can answer the customer, and a customer who is not
 * answered in minutes has already looked at the next listing.
 *
 * The landlord is told **when the agent decides to tell them, and not before**.
 *
 * That is a deliberate rule rather than an accident of ordering. The agent is
 * the one who knows whether the enquiry is real, whether the property is ready
 * to be shown, whether the landlord has already been told about a similar
 * enquiry, and whether this is a tenant who will not suit the property. A
 * landlord who is told first finds out about a viewing of their house before
 * the agency has decided whether it is happening at all.
 *
 * So the two halves of the conversation are separate acts: the agent's is
 * automatic, the landlord's is a decision. This module owns the second one.
 *
 * ## Where the landlord's account comes from
 *
 * A landlord is a person with a platform account (`landlords.userId`). The
 * link from a listing to its owner is the ownership record, not a column on the
 * listing, because a property may be co-owned and a landlord may own several
 * properties.
 *
 * A landlord who has no platform account cannot be notified in the app. The
 * caller is told so plainly rather than being left to think the message went
 * somewhere, and the agent still has the telephone number to call.
 */

/** What the customer did that counts as showing interest. */
export type InterestKind = 'enquiry' | 'viewing' | 'ready-to-pay';

/**
 * The landlord's half of the notification.
 */
export interface LandlordNotification {
  /** Whether a notification was written. */
  notified: boolean;
  /** The landlord's name, when there is a landlord to tell. */
  landlordName?: string;
  /** Why nothing was sent, when nothing was. */
  reason?: 'no-landlord' | 'no-account';
  /** The landlord's telephone number, for the agent to call instead. */
  phone?: string;
}

/**
 * Tell a landlord that somebody is interested in one of their properties.
 *
 * The caller has already told the agent. This is the second half.
 */
export async function notifyLandlordOfInterest(
  ctx: MutationCtx,
  args: {
    /** The listing the customer is interested in. */
    propertyId: Id<'properties'>;
    /** The agency that manages the listing. */
    agencyId: Id<'agencies'>;
    /** The agent who owns the listing, and who asked for this. */
    agentId: Id<'users'>;
    /** The agent's name, so the landlord knows who to speak to. */
    agentName: string;
    /** What the customer did. */
    kind: InterestKind;
    /** Who the customer is. */
    customerName: string;
    /** The listing's title. */
    propertyTitle: string;
    /** Where the landlord should go when they open the message. */
    href: string;
    /** The moment the agent decided to tell the landlord. */
    timestamp: number;
  },
): Promise<LandlordNotification> {
  const property = await ctx.db.get(args.propertyId);

  if (!property) {
    return { notified: false, reason: 'no-landlord' };
  }

  const ownerships = await ctx.db
    .query('propertyOwnerships')
    .withIndex('by_property', (q) => q.eq('propertyId', args.propertyId))
    .collect();

  // The owner the rent and the statements are dealt with through is the one
  // who is told. A co-owner is told by the agent, not by the platform.
  const ownership =
    ownerships.find((record) => record.isPrimary && !record.endedOn) ?? ownerships[0];

  if (!ownership) {
    return { notified: false, reason: 'no-landlord' };
  }

  const landlord = await ctx.db.get(ownership.landlordId);

  if (!landlord) {
    return { notified: false, reason: 'no-landlord' };
  }

  // A landlord with no account cannot read the app, so there is nowhere to
  // send them. The telephone number is handed back so the agent can call.
  if (!landlord.userId) {
    return {
      notified: false,
      reason: 'no-account',
      landlordName: landlord.fullName,
      phone: landlord.phone,
    };
  }

  const isReadyToPay = args.kind === 'ready-to-pay';
  const whatTheCustomerDid = isReadyToPay
    ? 'is ready to pay for'
    : args.kind === 'viewing'
      ? 'has asked to view'
      : 'has asked about';

  await ctx.db.insert('notifications', {
    userId: landlord.userId,
    agencyId: args.agencyId,
    type: isReadyToPay ? 'viewing' : 'inquiry',
    title: isReadyToPay
      ? `You have a client ready to pay for ${args.propertyTitle}`
      : 'A customer is interested in your property',
    body: isReadyToPay
      ? `You have a client (${args.customerName}) ready to pay for "${args.propertyTitle}". ` +
        `${args.agentName} has been notified to prepare the agreement and final payment.`
      : `${args.customerName} ${whatTheCustomerDid} "${args.propertyTitle}". ` +
        `${args.agentName} at the agency has been told first and will be in touch with you about it.`,
    href: args.href,
    isRead: false,
    createdAt: args.timestamp,
  });

  return { notified: true, landlordName: landlord.fullName };
}

/**
 * The landlord who owns a listing, when there is one.
 *
 * Used to show the agent who they are about to tell before they tell them.
 */
export async function landlordOfProperty(
  ctx: Ctx,
  propertyId: Id<'properties'>,
): Promise<Doc<'landlords'> | null> {
  const ownerships = await ctx.db
    .query('propertyOwnerships')
    .withIndex('by_property', (q) => q.eq('propertyId', propertyId))
    .collect();

  const ownership =
    ownerships.find((record) => record.isPrimary && !record.endedOn) ?? ownerships[0];

  if (!ownership) return null;

  return (await ctx.db.get(ownership.landlordId)) ?? null;
}
