/**
 * The platform's own domain: the things the platform administration sees.
 *
 * Everything in this file describes the *platform's* record of the world, not
 * an agency's. An agency has its own view of its customers, its listings and
 * its money; this is the view across all of them, and it exists only for the
 * administrators of WEB INFO-NET itself.
 *
 * The types are plain data with no behaviour so that they can travel from the
 * database to the browser without dragging the rule engine along with them.
 */

/* -------------------------------------------------------------------------- */
/* Disputes                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * What a dispute is about.
 *
 * The kind decides who the parties are and which evidence matters: a payment
 * dispute is settled against the provider's record, a listing dispute against
 * the agency's copy of the property.
 */
export type DisputeKind =
  'payment' | 'refund' | 'listing' | 'viewing' | 'tenancy' | 'commission' | 'account' | 'other';

/**
 * Where a dispute is in its life.
 *
 * The order of the states is the order a case travels through, and it is
 * deliberate: a case cannot be resolved before it has been reviewed, and it
 * cannot be reviewed before it has been opened.
 */
export type DisputeStatus =
  'open' | 'under-review' | 'awaiting-respondent' | 'resolved' | 'rejected';

/** Which side of a dispute a party is on. */
export type DisputeParty = 'complainant' | 'respondent' | 'platform';

/** How a dispute ended. */
export type DisputeResolution =
  | 'refund-issued'
  | 'refund-declined'
  | 'listing-actioned'
  | 'listing-upheld'
  | 'payment-corrected'
  | 'no-action'
  | 'escalated';

/** A case the platform is adjudicating between two parties. */
export interface Dispute {
  _id: string;
  /** The agency whose record the dispute touches. */
  agencyId: string;
  kind: DisputeKind;
  status: DisputeStatus;
  /** The headline the complainant gave the case. */
  subject: string;
  /** The complainant's account of what happened. */
  description: string;
  /** What the complainant is asking for. */
  requestedOutcome: string;
  /** The platform's own account of what happened. */
  resolutionNote?: string;
  /** How the case ended, once it has. */
  resolution?: DisputeResolution;
  /** The kind of record the dispute is about, e.g. "paymentTransaction". */
  relatedType?: string;
  /** The record the dispute is about. */
  relatedId?: string;
  /** The user who raised the dispute. */
  raisedByUserId?: string;
  /** The platform staff member who owns the case. */
  assignedToUserId?: string;
  /** The amount at stake, in the smallest unit of the currency. */
  amountAtStake?: number;
  currency?: string;
  /** The respondent's chance of being heard before a deadline. */
  respondentResponseDueAt?: number;
  /** When the platform staff member last touched the case. */
  lastActivityAt: number;
  resolvedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* Fraud monitoring                                                            */
/* -------------------------------------------------------------------------- */

/**
 * The kind of signal that fraud monitoring raises.
 *
 * Each is a *rule*, not a verdict: the rule says "this pattern is worth a
 * look", and a human decides what it means.
 */
export type FraudSignalKind =
  | 'failed-login-burst'
  | 'refund-concentration'
  | 'duplicate-payment'
  | 'unreconciled-settlement'
  | 'viewing-credit-abuse'
  | 'account-multiplicity'
  | 'suspicious-document-access';

/** How much attention a signal deserves. */
export type FraudSignalSeverity = 'low' | 'medium' | 'high' | 'critical';

/** Where a signal is in its triage. */
export type FraudSignalStatus = 'open' | 'investigating' | 'confirmed' | 'dismissed' | 'resolved';

/** A pattern worth a human's attention. */
export interface FraudSignal {
  _id: string;
  kind: FraudSignalKind;
  severity: FraudSignalSeverity;
  status: FraudSignalStatus;
  /** The one-line description shown in the queue. */
  summary: string;
  /** The detail: what the rule saw and where it saw it. */
  evidence: string;
  /** The agency the signal concerns. */
  agencyId?: string;
  /** The user the signal concerns. */
  subjectUserId?: string;
  /** The record the signal concerns. */
  relatedType?: string;
  relatedId?: string;
  /** How many times the pattern has been seen. */
  occurrences: number;
  /** The platform staff member handling the signal. */
  assignedToUserId?: string;
  /** What was done about it. */
  resolutionNote?: string;
  firstSeenAt: number;
  lastSeenAt: number;
  createdAt: number;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* System configuration                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The settings the platform administrator can change.
 *
 * The list is closed on purpose. A configuration system that accepts any key
 * becomes a place to store secrets that nobody reviews, so the keys are
 * enumerated here and each one is documented.
 */
export type PlatformConfigKey =
  /** Whether new agencies may join without a manual approval. */
  | 'auto-approve-agencies'
  /** Whether new listings go live without a moderation pass. */
  | 'auto-publish-listings'
  /** Whether viewing passes may be sold. */
  | 'viewing-passes-enabled'
  /** Whether the platform is taking payments at all. */
  | 'payments-enabled'
  /** The commission the platform keeps on a rental, as a percentage. */
  | 'platform-rental-commission-rate'
  /** The commission the platform keeps on a sale, as a percentage. */
  | 'platform-sales-commission-rate'
  /** The maximum number of viewings a user may hold at once. */
  | 'max-active-viewing-credits'
  /** The number of days a refund request stays open. */
  | 'refund-request-window-days'
  /** The number of days a dispute may stay unanswered by the respondent. */
  | 'dispute-response-window-days'
  /** Whether the platform accepts new agency subscriptions. */
  | 'subscriptions-enabled';

/** One configuration entry as it is stored. */
export interface PlatformConfigEntry {
  _id: string;
  key: PlatformConfigKey;
  /**
   * The value, kept as JSON so that a boolean setting and a numeric setting
   * share one column.
   */
  value: boolean | number | string;
  /** What the setting does, shown beside it in the administration screen. */
  description: string;
  /** The kind of value the setting holds, for validation. */
  valueType: 'boolean' | 'number' | 'string';
  /** Where the setting came from, for the audit trail. */
  updatedByUserId?: string;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* Security posture                                                            */
/* -------------------------------------------------------------------------- */

/**
 * The areas of the platform that the security audit covers.
 *
 * These are the questions the audit asks. Each one is answered by a rule
 * that looks at the live system rather than at a document describing it.
 */
export type SecurityControlArea =
  | 'authentication'
  | 'authorization'
  | 'tenant-isolation'
  | 'payment-integrity'
  | 'viewing-credit-integrity'
  | 'document-access'
  | 'api-security'
  | 'input-validation'
  | 'rate-limiting'
  | 'sensitive-information'
  | 'audit-logging';

/** How a control area stands. */
export type SecurityControlStatus = 'pass' | 'warn' | 'fail';

/** How serious a finding is. */
export type SecurityFindingSeverity = 'info' | 'low' | 'medium' | 'high' | 'critical';

/** One thing the audit found. */
export interface SecurityFinding {
  id: string;
  area: SecurityControlArea;
  status: SecurityControlStatus;
  severity: SecurityFindingSeverity;
  /** The finding in one sentence. */
  title: string;
  /** What the rule checked and what it saw. */
  detail: string;
  /**
   * The numbers behind the finding, so a reader can judge it.
   *
   * The shape is open because the evidence differs from control area to
   * control area: a count, a list of the accounts concerned, a pair of
   * balances. What matters is that it is data, not prose.
   */
  evidence?: Record<string, unknown>;
  /** What to do about it. */
  recommendation?: string;
}

/** The result of the whole audit. */
export interface SecurityPosture {
  /** When the posture was measured. */
  assessedAt: number;
  /** The findings, most serious first. */
  findings: SecurityFinding[];
  /** One line per control area, so the report can be read as a table. */
  controls: SecurityControlSummary[];
  /** The overall grade, derived from the findings. */
  status: SecurityControlStatus;
  /** How many findings of each severity there are. */
  counts: Record<SecurityFindingSeverity, number>;
  /** Whether the platform may be released, and why not if it may not. */
  readyForRelease: boolean;
  /** The reasons the platform is not ready, if it is not. */
  blockers: string[];
}

/** The standing of one control area. */
export interface SecurityControlSummary {
  area: SecurityControlArea;
  status: SecurityControlStatus;
  /** The headline for the area. */
  summary: string;
  /** The number of findings in this area. */
  findingCount: number;
}

/* -------------------------------------------------------------------------- */
/* Analytics                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * The headline numbers of the platform.
 *
 * Every figure carries the period it covers, because "total properties" and
 * "properties added this month" answer different questions and only one of
 * them is interesting on a given screen.
 */
export interface PlatformMetrics {
  /** The number of agencies that have registered. */
  totalAgencies: number;
  /** The agencies that are verified, active and currently subscribed. */
  activeAgencies: number;
  /** The number of people with a platform account. */
  totalUsers: number;
  /** The number of people with a platform account who are not suspended. */
  activeUsers: number;
  /** The number of properties on the platform. */
  totalProperties: number;
  /** The properties that are live on the public site. */
  publishedListings: number;
  /** The properties waiting for a moderator. */
  pendingReviewListings: number;
  /** The viewing passes that have been sold. */
  viewingPassSales: number;
  /** The viewings that have actually happened. */
  completedViewings: number;
  /** The viewings that were booked and then took place. */
  bookedViewings: number;
  /** The rental deals that have completed. */
  rentalTransactions: number;
  /** The sale deals that have completed. */
  salesTransactions: number;
  /** The value of the completed rental deals, in the smallest unit. */
  rentalTransactionValue: number;
  /** The value of the completed sale deals, in the smallest unit. */
  salesTransactionValue: number;
  /** Every penny the platform took, in the smallest unit. */
  platformRevenue: number;
  /** The subscription line of that revenue. */
  subscriptionRevenue: number;
  /** The viewing-pass line of that revenue. */
  viewingPassRevenue: number;
  /** The commission line of that revenue. */
  commissionRevenue: number;
  /** The commission that has been settled to the people who earned it. */
  commissionSettlements: number;
  /** The commission that has been calculated but not yet settled. */
  commissionOutstanding: number;
  /** The refunds the platform has paid. */
  refundsIssued: number;
  /** The refunds the platform has asked for. */
  refundsPending: number;
  /** The currency the money figures are in. */
  currency: string;
  /** When the figures were computed. */
  generatedAt: number;
}

/** A number and the direction it moved in. */
export interface MetricTrend {
  current: number;
  previous: number;
  /** The change, as a fraction: 0.1 for ten per cent more. */
  change: number;
  /** Whether the direction of travel is good. */
  direction: 'up' | 'down' | 'flat';
}

/** A series of a figure over time. */
export interface MetricSeriesPoint {
  /** The start of the period the point covers, as a day number. */
  period: number;
  value: number;
}
