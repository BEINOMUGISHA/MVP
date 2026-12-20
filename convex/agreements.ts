import { ConvexError, v } from 'convex/values';

import { writeAudit } from './lib/audit';
import { now, requireAgencyAccess, requireAgencyWriteAccess, requireUser } from './lib/auth';
import { mutation, query, type Id } from './lib/types';

/**
 * Agreements: the contract, the documents that make it up and the signatures
 * that make it real.
 *
 * An agreement is generated from an accepted offer, so the terms it carries
 * are the terms that were agreed. It is never edited in place — a change
 * produces a new version, and the version that was signed is kept.
 *
 * The signature workflow is deliberately separate from the agreement's own
 * status. `status` says whether the agreement is a draft or has been
 * executed. `signatureStatus` says how many of the parties have signed. A
 * document that three of four parties have signed is neither a draft nor an
 * executed agreement, and the two fields are what say so.
 */

/* -------------------------------------------------------------------------- */
/* Reading                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * The agency's agreements.
 */
export const listAgreements = query({
  args: {
    agencyId: v.id('agencies'),
    status: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const agreements = await ctx.db
      .query('agreements')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return agreements
      .filter((agreement) => !args.status || agreement.status === args.status)
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * One agreement, with its documents and its signatures.
 */
export const getAgreement = query({
  args: {
    agreementId: v.id('agreements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    await requireAgencyAccess(ctx, user, agreement.agencyId, 'agreement:manage');

    const [documents, signatures] = await Promise.all([
      ctx.db
        .query('agreementDocuments')
        .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
        .collect(),
      ctx.db
        .query('agreementSignatures')
        .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
        .collect(),
    ]);

    return {
      agreement,
      documents: documents.sort((a, b) => b.version - a.version),
      signatures: signatures.sort((a, b) => a.order - b.order),
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Generating                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The terms an agreement records.
 *
 * These are worked out from the accepted offer, so the document says what
 * was agreed rather than what somebody typed into a form afterwards.
 */
function termsFor(params: {
  kind: 'rental' | 'purchase';
  amount: number;
  currency: string;
  paymentPeriod?: string;
  termMonths?: number;
  depositAmount?: number;
  conditions?: string;
  propertyTitle?: string;
}): { label: string; value: string }[] {
  const terms: { label: string; value: string }[] = [];

  if (params.propertyTitle) {
    terms.push({ label: 'Property', value: params.propertyTitle });
  }

  if (params.kind === 'purchase') {
    terms.push({
      label: 'Purchase price',
      value: `${params.currency} ${params.amount.toLocaleString('en-UG')}`,
    });
  } else {
    terms.push({
      label: 'Rent',
      value: `${params.currency} ${params.amount.toLocaleString('en-UG')} per ${params.paymentPeriod ?? 'month'}`,
    });

    if (params.termMonths) {
      terms.push({ label: 'Term', value: `${params.termMonths} months` });
    }
  }

  if (params.depositAmount) {
    terms.push({
      label: 'Deposit',
      value: `${params.currency} ${params.depositAmount.toLocaleString('en-UG')}`,
    });
  }

  if (params.conditions) {
    terms.push({ label: 'Conditions', value: params.conditions });
  }

  return terms;
}

/**
 * Whether two names are the same name.
 *
 * Signatures are matched on the name as it was written down, so the check
 * ignores case and the spaces around it.
 */
function sameName(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

/**
 * Generate an agreement from an accepted offer.
 *
 * The agreement and its first document are written together, so there is
 * never an agreement without a document behind it.
 */
export const generateAgreement = mutation({
  args: {
    agencyId: v.id('agencies'),
    offerId: v.id('offers'),
    type: v.optional(
      v.union(
        v.literal('purchase'),
        v.literal('sale'),
        v.literal('rent'),
        v.literal('lease'),
        v.literal('management'),
        v.literal('mandate'),
        v.literal('viewing'),
        v.literal('other'),
      ),
    ),
    title: v.string(),
    landlordId: v.optional(v.id('landlords')),
    tenantId: v.optional(v.id('tenants')),
    customerId: v.optional(v.id('customers')),
    propertyAmount: v.optional(v.number()),
    currency: v.optional(
      v.union(
        v.literal('UGX'),
        v.literal('USD'),
        v.literal('EUR'),
        v.literal('GBP'),
        v.literal('KES'),
        v.literal('TZS'),
      ),
    ),
    expiresAt: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'agreement:manage');

    const timestamp = now();
    const offer = await ctx.db.get(args.offerId);

    if (!offer || offer.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That offer does not exist.' });
    }

    if (offer.status !== 'accepted') {
      throw new ConvexError({
        code: 'offer_not_accepted',
        message: 'An agreement is generated from an accepted offer.',
        entityId: offer._id,
      });
    }

    const property = await ctx.db.get(offer.propertyId);
    const currency = args.currency ?? offer.currency;
    const kind = offer.kind ?? 'purchase';

    const terms = termsFor({
      kind,
      amount: args.propertyAmount ?? offer.amount,
      currency,
      paymentPeriod: offer.paymentPeriod,
      termMonths: offer.termMonths,
      depositAmount: offer.depositAmount,
      conditions: offer.conditions,
      propertyTitle: property?.title,
    });

    const agreementId = await ctx.db.insert('agreements', {
      agencyId: args.agencyId,
      propertyId: offer.propertyId,
      threadId: offer.threadId,
      offerId: offer._id,
      type: args.type ?? (kind === 'purchase' ? 'purchase' : 'lease'),
      title: args.title,
      status: 'draft',
      signatureStatus: 'not-required',
      terms,
      version: 1,
      landlordId: args.landlordId,
      tenantId: args.tenantId,
      customerId: args.customerId ?? offer.customerId,
      propertyAmount: args.propertyAmount ?? offer.amount,
      currency,
      expiresAt: args.expiresAt,
      createdByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // The document the agreement was generated from. It is kept as text so
    // that the version which was signed is still readable.
    const content = [
      args.title,
      '',
      ...terms.flatMap((term) => [`${term.label}: ${term.value}`, '']),
      `Generated on ${new Date(timestamp).toISOString().slice(0, 10)}`,
    ].join('\n');

    await ctx.db.insert('agreementDocuments', {
      agencyId: args.agencyId,
      agreementId,
      version: 1,
      name: args.title,
      kind: 'agreement',
      status: 'draft',
      content,
      uploadedByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // Point the transaction at the agreement and move it to the paperwork
    // stage.
    const transactions = await ctx.db
      .query('transactions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const transaction = transactions.find((candidate) => candidate.offerId === offer._id);

    if (transaction) {
      await ctx.db.patch(transaction._id, {
        agreementId,
        stage: 'documenting',
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agreement.generate',
      entityType: 'agreement',
      entityId: agreementId,
      metadata: { offerId: offer._id, title: args.title },
    });

    return agreementId;
  },
});

/* -------------------------------------------------------------------------- */
/* Documents                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Attach a document to an agreement.
 *
 * Every version is kept. A document that is superseded is not deleted — the
 * version that was signed has to stay readable.
 */
export const addDocument = mutation({
  args: {
    agencyId: v.id('agencies'),
    agreementId: v.id('agreements'),
    name: v.string(),
    kind: v.optional(
      v.union(
        v.literal('agreement'),
        v.literal('addendum'),
        v.literal('receipt'),
        v.literal('identity'),
        v.literal('valuation'),
        v.literal('receipt-of-payment'),
        v.literal('other'),
      ),
    ),
    fileName: v.optional(v.string()),
    mimeType: v.optional(v.string()),
    sizeBytes: v.optional(v.number()),
    documentUrl: v.optional(v.string()),
    storageId: v.optional(v.string()),
    content: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'document:manage');

    const timestamp = now();
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement || agreement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    if (agreement.status === 'void' || agreement.status === 'expired') {
      throw new ConvexError({
        code: 'agreement_closed',
        message: 'This agreement is closed.',
        entityId: agreement._id,
      });
    }

    const existing = await ctx.db
      .query('agreementDocuments')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    const version = existing.length + 1;

    // A new version of a document of the same name supersedes the old one.
    for (const document of existing) {
      if (document.name === args.name && document.status !== 'superseded') {
        await ctx.db.patch(document._id, {
          status: 'superseded',
          updatedAt: timestamp,
        });
      }
    }

    const documentId = await ctx.db.insert('agreementDocuments', {
      agencyId: args.agencyId,
      agreementId: agreement._id,
      transactionId: agreement.transactionId,
      version,
      name: args.name,
      kind: args.kind ?? 'other',
      status: 'draft',
      fileName: args.fileName,
      mimeType: args.mimeType,
      sizeBytes: args.sizeBytes,
      documentUrl: args.documentUrl,
      storageId: args.storageId,
      content: args.content,
      uploadedByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.patch(agreement._id, {
      version,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agreement.document.add',
      entityType: 'agreementDocument',
      entityId: documentId,
      metadata: { agreementId: agreement._id, name: args.name, version },
    });

    return documentId;
  },
});

/**
 * The documents on an agreement.
 */
export const listDocuments = query({
  args: {
    agreementId: v.id('agreements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    await requireAgencyAccess(ctx, user, agreement.agencyId, 'document:manage');

    const documents = await ctx.db
      .query('agreementDocuments')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    return documents.sort((a, b) => b.version - a.version);
  },
});

/* -------------------------------------------------------------------------- */
/* Signatures                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Ask a party to sign.
 *
 * The signature is requested in order, so a seller signs before the buyer's
 * signature is even asked for when the agreement says it works that way.
 */
export const requestSignature = mutation({
  args: {
    agencyId: v.id('agencies'),
    agreementId: v.id('agreements'),
    documentId: v.optional(v.id('agreementDocuments')),
    party: v.union(
      v.literal('buyer'),
      v.literal('seller'),
      v.literal('landlord'),
      v.literal('tenant'),
      v.literal('agent'),
      v.literal('agency'),
      v.literal('referral-partner'),
      v.literal('platform'),
    ),
    signerName: v.string(),
    signerEmail: v.optional(v.string()),
    signerUserId: v.optional(v.id('users')),
    signerRole: v.optional(v.string()),
    method: v.optional(
      v.union(v.literal('electronic'), v.literal('wet-ink'), v.literal('one-time-code')),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const timestamp = now();
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement || agreement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    if (agreement.status === 'executed' || agreement.status === 'void') {
      throw new ConvexError({
        code: 'agreement_closed',
        message: 'This agreement is closed.',
        entityId: agreement._id,
      });
    }

    const existing = await ctx.db
      .query('agreementSignatures')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    const signatureId = await ctx.db.insert('agreementSignatures', {
      agencyId: args.agencyId,
      agreementId: agreement._id,
      documentId: args.documentId,
      party: args.party,
      order: existing.length + 1,
      signerUserId: args.signerUserId,
      signerName: args.signerName,
      signerEmail: args.signerEmail,
      signerRole: args.signerRole,
      status: 'pending',
      method: args.method ?? 'electronic',
      requestedByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // Asking for a signature puts the agreement into the signing stage.
    await ctx.db.patch(agreement._id, {
      signatureStatus: 'awaiting-signatures',
      status: agreement.status === 'draft' ? 'sent' : agreement.status,
      updatedAt: timestamp,
    });

    if (agreement.transactionId) {
      await ctx.db.patch(agreement.transactionId, {
        stage: 'signing',
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agreement.signature.request',
      entityType: 'agreementSignature',
      entityId: signatureId,
      metadata: { agreementId: agreement._id, party: args.party },
    });

    return signatureId;
  },
});

/**
 * Sign an agreement.
 *
 * When the last outstanding signature is given, the agreement is executed —
 * and only then. A partly signed agreement stays partly signed.
 */
export const signAgreement = mutation({
  args: {
    agencyId: v.id('agencies'),
    agreementId: v.id('agreements'),
    signatureId: v.optional(v.id('agreementSignatures')),
    signerName: v.string(),
    method: v.optional(
      v.union(v.literal('electronic'), v.literal('wet-ink'), v.literal('one-time-code')),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const timestamp = now();
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement || agreement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    const signatures = await ctx.db
      .query('agreementSignatures')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    const signature = args.signatureId
      ? signatures.find((candidate) => candidate._id === args.signatureId)
      : signatures.find(
          (candidate) =>
            candidate.status === 'pending' && sameName(candidate.signerName, args.signerName),
        );

    if (!signature) {
      throw new ConvexError({
        code: 'no_signature',
        message: 'There is no signature waiting for that signer.',
        entityId: agreement._id,
      });
    }

    if (signature.status !== 'pending') {
      throw new ConvexError({
        code: 'signature_closed',
        message: `That signature has already been ${signature.status}.`,
        entityId: signature._id,
      });
    }

    await ctx.db.patch(signature._id, {
      status: 'signed',
      signedAt: timestamp,
      signerName: args.signerName,
      method: args.method ?? signature.method,
      updatedAt: timestamp,
    });

    const after = await ctx.db
      .query('agreementSignatures')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    const outstanding = after.filter((candidate) => candidate.status === 'pending');
    const signed = after.filter((candidate) => candidate.status === 'signed');

    const signatureStatus =
      outstanding.length === 0
        ? 'signed'
        : signed.length > 0
          ? 'partially-signed'
          : 'awaiting-signatures';

    const executed = outstanding.length === 0 && signed.length > 0;

    await ctx.db.patch(agreement._id, {
      signatureStatus,
      status: executed ? 'signed' : agreement.status,
      signedAt: executed ? timestamp : agreement.signedAt,
      updatedAt: timestamp,
    });

    // The document the signatures were given on is signed with the agreement.
    if (executed) {
      const documents = await ctx.db
        .query('agreementDocuments')
        .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
        .collect();

      for (const document of documents) {
        if (document.status === 'awaiting-signature' || document.status === 'draft') {
          await ctx.db.patch(document._id, {
            status: 'signed',
            updatedAt: timestamp,
          });
        }
      }
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agreement.signature.sign',
      entityType: 'agreementSignature',
      entityId: signature._id,
      metadata: { agreementId: agreement._id, signatureStatus },
    });

    return { signatureStatus, executed };
  },
});

/**
 * Decline to sign.
 *
 * A decline is recorded rather than hidden, and the agreement says so.
 */
export const declineSignature = mutation({
  args: {
    agencyId: v.id('agencies'),
    agreementId: v.id('agreements'),
    signatureId: v.optional(v.id('agreementSignatures')),
    reason: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const timestamp = now();
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement || agreement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    const signatures = await ctx.db
      .query('agreementSignatures')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    const signature = args.signatureId
      ? signatures.find((candidate) => candidate._id === args.signatureId)
      : signatures.find((candidate) => candidate.status === 'pending');

    if (!signature) {
      throw new ConvexError({
        code: 'no_signature',
        message: 'There is no signature waiting.',
        entityId: agreement._id,
      });
    }

    if (signature.status !== 'pending') {
      throw new ConvexError({
        code: 'signature_closed',
        message: `That signature has already been ${signature.status}.`,
        entityId: signature._id,
      });
    }

    await ctx.db.patch(signature._id, {
      status: 'declined',
      declinedAt: timestamp,
      declineReason: args.reason,
      updatedAt: timestamp,
    });

    await ctx.db.patch(agreement._id, {
      signatureStatus: 'declined',
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agreement.signature.decline',
      entityType: 'agreementSignature',
      entityId: signature._id,
      metadata: { agreementId: agreement._id, reason: args.reason },
      severity: 'notice',
    });

    return signature._id;
  },
});

/**
 * The signatures on an agreement.
 */
export const listSignatures = query({
  args: {
    agreementId: v.id('agreements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    await requireAgencyAccess(ctx, user, agreement.agencyId, 'agreement:manage');

    const signatures = await ctx.db
      .query('agreementSignatures')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    return signatures.sort((a, b) => a.order - b.order);
  },
});

/**
 * Send an agreement out for signature.
 *
 * This marks the current document as awaiting signature and puts the
 * agreement into the signing stage.
 */
export const sendAgreement = mutation({
  args: {
    agencyId: v.id('agencies'),
    agreementId: v.id('agreements'),
    documentId: v.optional(v.id('agreementDocuments')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'agreement:manage');

    const timestamp = now();
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement || agreement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    if (agreement.status === 'signed' || agreement.status === 'executed') {
      throw new ConvexError({
        code: 'agreement_signed',
        message: 'This agreement has already been signed.',
        entityId: agreement._id,
      });
    }

    const documents = await ctx.db
      .query('agreementDocuments')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    const document = args.documentId
      ? documents.find((candidate) => candidate._id === args.documentId)
      : documents.find((candidate) => candidate.status === 'draft');

    if (!document) {
      throw new ConvexError({
        code: 'no_document',
        message: 'There is no document to send.',
        entityId: agreement._id,
      });
    }

    await ctx.db.patch(document._id, {
      status: 'awaiting-signature',
      updatedAt: timestamp,
    });

    await ctx.db.patch(agreement._id, {
      status: 'sent',
      signatureStatus: 'awaiting-signatures',
      updatedAt: timestamp,
    });

    if (agreement.transactionId) {
      await ctx.db.patch(agreement.transactionId, {
        stage: 'signing',
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'agreement.send',
      entityType: 'agreement',
      entityId: agreement._id,
      metadata: { documentId: document._id },
    });

    return agreement._id;
  },
});

/**
 * The transactions an agency is working on.
 *
 * A small convenience read for the transaction screen's filter, which needs
 * the property title beside every row.
 */
export const listTransactionSummaries = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'offer:manage');

    const transactions = await ctx.db
      .query('transactions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const withTitles = await Promise.all(
      transactions.map(async (transaction) => {
        const property = transaction.propertyId ? await ctx.db.get(transaction.propertyId) : null;

        return {
          ...transaction,
          propertyTitle: property?.title,
        };
      }),
    );

    return withTitles.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/** The ids of the parties on an agreement, for the signature picker. */
export const agreementParties = query({
  args: {
    agreementId: v.id('agreements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const agreement = await ctx.db.get(args.agreementId);

    if (!agreement) {
      throw new ConvexError({ code: 'not_found', message: 'That agreement does not exist.' });
    }

    await requireAgencyAccess(ctx, user, agreement.agencyId, 'agreement:manage');

    const signatures = await ctx.db
      .query('agreementSignatures')
      .withIndex('by_agreement', (q) => q.eq('agreementId', agreement._id))
      .collect();

    return signatures.sort((a, b) => a.order - b.order);
  },
});

/** The ids used by the signature workflow, kept together for the reader. */
export type { Id };
