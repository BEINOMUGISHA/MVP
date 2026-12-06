/**
 * The transaction data layer.
 *
 * The web app reads deals through this module rather than calling Convex
 * directly, so that a page has one place to ask "what has this agency got in
 * flight" and so that a missing backend is answered the same way everywhere.
 *
 * Every read is scoped to the caller's own agency. The agency id is never
 * taken from the browser — it comes from the caller's membership, which the
 * backend checks again on every call — so a page cannot be pointed at another
 * agency's deals by editing a URL.
 *
 * The backend calls its primary key `_id`; the shared types call it `id`.
 * Every record is renamed here, once, so that nothing above this line has to
 * know about it.
 */
import type { Currency } from '@webinfo-net/shared';

import { getSessionToken } from '@/lib/auth/session';

import { convexQuery, isConvexConfigured } from './convex-client';
import type {
  AgreementDocumentRecord,
  AgreementRecord,
  AgreementSignatureRecord,
  CommissionLedgerRecord,
  DealKind,
  NegotiationEvent,
  NegotiationOffer,
  NegotiationThread,
  TransactionDetail,
  TransactionPaymentRecord,
  TransactionRecord,
  TransactionStage,
} from './types';

/* -------------------------------------------------------------------------- */
/* The shapes the backend sends                                                 */
/* -------------------------------------------------------------------------- */

/** A deal as the backend stores it. */
interface TransactionRow {
  _id: string;
  propertyId?: string;
  propertyTitle?: string;
  kind: DealKind;
  title: string;
  reference?: string;
  stage: TransactionStage;
  dealValue: number;
  currency: Currency;
  periodRent?: number;
  termMonths?: number;
  leadAgentId?: string;
  customerId?: string;
  completedAt?: number;
  cancelledAt?: number;
  cancellationReason?: string;
  createdAt: number;
  updatedAt: number;
}

/** A negotiation as the backend stores it. */
interface ThreadRow {
  _id: string;
  propertyId: string;
  customerId?: string;
  kind: DealKind;
  status: string;
  currentOfferId?: string;
  acceptedOfferId?: string;
  leadAgentId?: string;
  createdAt: number;
  updatedAt: number;
}

/** An offer as the backend stores it. */
interface OfferRow {
  _id: string;
  amount: number;
  currency: Currency;
  paymentPeriod?: string;
  termMonths?: number;
  depositAmount?: number;
  conditions?: string;
  offeredBy: string;
  status: string;
  sequence?: number;
  parentOfferId?: string;
  respondedByUserId?: string;
  respondedAt?: number;
  acceptedAt?: number;
  rejectionReason?: string;
  expiresAt?: number;
  createdAt: number;
}

/** A negotiation event as the backend stores it. */
interface EventRow {
  _id: string;
  offerId?: string;
  type: string;
  amount?: number;
  currency?: Currency;
  actorUserId: string;
  actorName?: string;
  note?: string;
  createdAt: number;
}

/** An agreement as the backend stores it. */
interface AgreementRow {
  _id: string;
  propertyId?: string;
  threadId?: string;
  offerId?: string;
  transactionId?: string;
  type: string;
  title: string;
  status: string;
  signatureStatus?: string;
  terms?: { label: string; value: string }[];
  version?: number;
  propertyAmount?: number;
  currency: Currency;
  documentUrl?: string;
  signedAt?: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** A document on an agreement as the backend stores it. */
interface DocumentRow {
  _id: string;
  agreementId: string;
  version: number;
  name: string;
  kind: string;
  status: string;
  fileName?: string;
  documentUrl?: string;
  content?: string;
  createdAt: number;
}

/** A signature on an agreement as the backend stores it. */
interface SignatureRow {
  _id: string;
  agreementId: string;
  party: string;
  order: number;
  signerName: string;
  signerEmail?: string;
  status: string;
  method: string;
  signedAt?: number;
  declinedAt?: number;
  declineReason?: string;
  createdAt: number;
}

/** A payment on a deal as the backend stores it. */
interface PaymentRow {
  _id: string;
  transactionId: string;
  agreementId?: string;
  kind: string;
  amount: number;
  amountPaid: number;
  currency: Currency;
  status: string;
  dueDate?: number;
  paidAt?: number;
  method?: string;
  reference?: string;
  notes?: string;
  createdAt: number;
}

/** A commission share as the backend stores it. */
interface CommissionRow {
  _id: string;
  agencyId: string;
  propertyId?: string;
  transactionId?: string;
  agreementId?: string;
  calculationId?: string;
  ruleId?: string;
  settlementId?: string;
  agentId?: string;
  partnerId?: string;
  type: string;
  beneficiaryType: CommissionLedgerRecord['beneficiaryType'];
  beneficiaryLabel?: string;
  agentName?: string;
  partnerName?: string;
  basis: string;
  amount: number;
  rate: number;
  share?: number;
  shareType?: 'percentage' | 'fixed';
  currency: Currency;
  status: CommissionLedgerRecord['status'];
  submittedAt?: number;
  approvedAt?: number;
  payableAt?: number;
  settledAt?: number;
  reversedAt?: number;
  reversalReason?: string;
  dueDate?: number;
  notes?: string;
  createdAt: number;
}

/** Everything the deal screen reads, as the backend sends it. */
interface TransactionDetailRow {
  transaction: TransactionRow;
  thread: ThreadRow | null;
  offers: OfferRow[];
  events: EventRow[];
  agreement: AgreementRow | null;
  documents: DocumentRow[];
  signatures: SignatureRow[];
  payments: PaymentRow[];
  commissions: CommissionRow[];
}

/* -------------------------------------------------------------------------- */
/* Reading                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The agency's deals, newest first.
 *
 * A missing backend, a missing session or a refused read all give back an
 * empty list, so a page renders an empty table rather than an error — the same
 * answer everywhere a dashboard can be opened.
 */
export async function getTransactions(agencyId: string): Promise<TransactionRecord[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<TransactionRow[]>(
      'transactions:listTransactions',
      { agencyId },
      token,
    );

    return rows.map(toTransactionRecord);
  } catch {
    return [];
  }
}

/**
 * One deal, with its negotiation, agreement, documents, signatures, payments
 * and commissions.
 *
 * `null` means the deal is not there — it does not exist, it belongs to
 * another agency, or the backend is not configured. The caller cannot tell
 * those apart, and does not need to: in every case the answer is the same.
 */
export async function getTransaction(transactionId: string): Promise<TransactionDetail | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    const detail = await convexQuery<TransactionDetailRow>(
      'transactions:getTransaction',
      { transactionId },
      token,
    );

    if (!detail?.transaction) return null;

    return {
      transaction: toTransactionRecord(detail.transaction),
      thread: detail.thread ? toThreadRecord(detail.thread) : null,
      offers: (detail.offers ?? []).map(toOfferRecord),
      events: (detail.events ?? []).map(toEventRecord),
      agreement: detail.agreement ? toAgreementRecord(detail.agreement) : null,
      documents: (detail.documents ?? []).map(toDocumentRecord),
      signatures: (detail.signatures ?? []).map(toSignatureRecord),
      payments: (detail.payments ?? []).map(toPaymentRecord),
      commissions: (detail.commissions ?? []).map(toCommissionRecord),
    };
  } catch {
    return null;
  }
}

/**
 * The agency's offers on a listing.
 *
 * Used by the screens that need the offers without the rest of the deal, such
 * as a property's offer history.
 */
export async function getOffers(
  agencyId: string,
  propertyId?: string,
  status?: string,
): Promise<NegotiationOffer[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    const rows = await convexQuery<OfferRow[]>(
      'transactions:listOffers',
      { agencyId, propertyId, status },
      token,
    );

    return (rows ?? []).map(toOfferRecord);
  } catch {
    return [];
  }
}

/**
 * One negotiation, with its offers and its history.
 */
export async function getNegotiation(threadId: string): Promise<{
  thread: NegotiationThread;
  offers: NegotiationOffer[];
  events: NegotiationEvent[];
} | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    const row = await convexQuery<{
      thread: ThreadRow;
      offers: OfferRow[];
      events: EventRow[];
    }>('transactions:getNegotiation', { threadId }, token);

    if (!row?.thread) return null;

    return {
      thread: toThreadRecord(row.thread),
      offers: (row.offers ?? []).map(toOfferRecord),
      events: (row.events ?? []).map(toEventRecord),
    };
  } catch {
    return null;
  }
}

/**
 * One agreement, with its documents and its signatures.
 */
export async function getAgreement(agreementId: string): Promise<{
  agreement: AgreementRecord;
  documents: AgreementDocumentRecord[];
  signatures: AgreementSignatureRecord[];
} | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    const row = await convexQuery<{
      agreement: AgreementRow;
      documents: DocumentRow[];
      signatures: SignatureRow[];
    }>('agreements:getAgreement', { agreementId }, token);

    if (!row?.agreement) return null;

    return {
      agreement: toAgreementRecord(row.agreement),
      documents: (row.documents ?? []).map(toDocumentRecord),
      signatures: (row.signatures ?? []).map(toSignatureRecord),
    };
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Renaming the backend's ids                                                  */
/* -------------------------------------------------------------------------- */

/** A deal, with the backend's `_id` renamed to `id`. */
function toTransactionRecord(row: TransactionRow): TransactionRecord {
  return {
    id: row._id,
    propertyId: row.propertyId,
    propertyTitle: row.propertyTitle,
    kind: row.kind,
    title: row.title,
    reference: row.reference,
    stage: row.stage,
    dealValue: row.dealValue,
    currency: row.currency,
    periodRent: row.periodRent,
    termMonths: row.termMonths,
    leadAgentId: row.leadAgentId,
    customerId: row.customerId,
    completedAt: row.completedAt,
    cancelledAt: row.cancelledAt,
    cancellationReason: row.cancellationReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** A negotiation, with the backend's `_id` renamed to `id`. */
function toThreadRecord(row: ThreadRow): NegotiationThread {
  return {
    id: row._id,
    propertyId: row.propertyId,
    customerId: row.customerId,
    kind: row.kind,
    status: row.status,
    currentOfferId: row.currentOfferId,
    acceptedOfferId: row.acceptedOfferId,
    leadAgentId: row.leadAgentId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** An offer, with the backend's `_id` renamed to `id`. */
function toOfferRecord(row: OfferRow): NegotiationOffer {
  return {
    id: row._id,
    amount: row.amount,
    currency: row.currency,
    paymentPeriod: row.paymentPeriod,
    termMonths: row.termMonths,
    depositAmount: row.depositAmount,
    conditions: row.conditions,
    offeredBy: row.offeredBy,
    status: row.status,
    sequence: row.sequence,
    parentOfferId: row.parentOfferId,
    respondedByUserId: row.respondedByUserId,
    respondedAt: row.respondedAt,
    acceptedAt: row.acceptedAt,
    rejectionReason: row.rejectionReason,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  };
}

/** A negotiation event, with the backend's `_id` renamed to `id`. */
function toEventRecord(row: EventRow): NegotiationEvent {
  return {
    id: row._id,
    offerId: row.offerId,
    type: row.type,
    amount: row.amount,
    currency: row.currency,
    actorUserId: row.actorUserId,
    actorName: row.actorName,
    note: row.note,
    createdAt: row.createdAt,
  };
}

/** An agreement, with the backend's `_id` renamed to `id`. */
function toAgreementRecord(row: AgreementRow): AgreementRecord {
  return {
    id: row._id,
    propertyId: row.propertyId,
    threadId: row.threadId,
    offerId: row.offerId,
    transactionId: row.transactionId,
    type: row.type,
    title: row.title,
    status: row.status,
    signatureStatus: row.signatureStatus,
    terms: row.terms,
    version: row.version,
    propertyAmount: row.propertyAmount,
    currency: row.currency,
    documentUrl: row.documentUrl,
    signedAt: row.signedAt,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** A document, with the backend's `_id` renamed to `id`. */
function toDocumentRecord(row: DocumentRow): AgreementDocumentRecord {
  return {
    id: row._id,
    agreementId: row.agreementId,
    version: row.version,
    name: row.name,
    kind: row.kind,
    status: row.status,
    fileName: row.fileName,
    documentUrl: row.documentUrl,
    content: row.content,
    createdAt: row.createdAt,
  };
}

/** A signature, with the backend's `_id` renamed to `id`. */
function toSignatureRecord(row: SignatureRow): AgreementSignatureRecord {
  return {
    id: row._id,
    agreementId: row.agreementId,
    party: row.party,
    order: row.order,
    signerName: row.signerName,
    signerEmail: row.signerEmail,
    status: row.status,
    method: row.method,
    signedAt: row.signedAt,
    declinedAt: row.declinedAt,
    declineReason: row.declineReason,
    createdAt: row.createdAt,
  };
}

/** A payment, with the backend's `_id` renamed to `id`. */
function toPaymentRecord(row: PaymentRow): TransactionPaymentRecord {
  return {
    id: row._id,
    transactionId: row.transactionId,
    agreementId: row.agreementId,
    kind: row.kind,
    amount: row.amount,
    amountPaid: row.amountPaid,
    currency: row.currency,
    status: row.status,
    dueDate: row.dueDate,
    paidAt: row.paidAt,
    method: row.method,
    reference: row.reference,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

/** A commission share, with the backend's `_id` renamed to `id`. */
function toCommissionRecord(row: CommissionRow): CommissionLedgerRecord {
  return {
    id: row._id,
    agencyId: row.agencyId,
    propertyId: row.propertyId,
    transactionId: row.transactionId,
    agreementId: row.agreementId,
    calculationId: row.calculationId,
    ruleId: row.ruleId,
    settlementId: row.settlementId,
    agentId: row.agentId,
    partnerId: row.partnerId,
    type: row.type,
    beneficiaryType: row.beneficiaryType,
    beneficiaryLabel: row.beneficiaryLabel,
    agentName: row.agentName,
    partnerName: row.partnerName,
    basis: row.basis,
    amount: row.amount,
    rate: row.rate,
    share: row.share,
    shareType: row.shareType,
    currency: row.currency,
    status: row.status,
    submittedAt: row.submittedAt,
    approvedAt: row.approvedAt,
    payableAt: row.payableAt,
    settledAt: row.settledAt,
    reversedAt: row.reversedAt,
    reversalReason: row.reversalReason,
    dueDate: row.dueDate,
    notes: row.notes,
    createdAt: row.createdAt,
  };
}
