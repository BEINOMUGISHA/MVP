/**
 * The assistants' own words.
 *
 * Everything in this module is composed from records. No model is involved,
 * no figure is inferred, and nothing is said that a record does not support.
 *
 * Two things depend on that. The first is that the platform can run with no
 * model configured and still answer customers. The second is that when a
 * model *is* configured, its answer is checked against the same records — and
 * if it strays, this module's answer is used instead. The deterministic
 * answer is not a fallback of last resort; it is the floor the model is
 * measured against.
 */

import {
  PAYMENT_PERIOD_MONTHS,
  type CustomerRecord,
  type Inquiry,
  type Property,
  type ViewingBooking,
} from '@webinfo-net/shared';

import { describeRecords } from './grounding.js';
import type { SearchIntent } from './searchIntent.js';

/* -------------------------------------------------------------------------- */
/* Customer search                                                             */
/* -------------------------------------------------------------------------- */

/** What the search found, and what it can honestly say about it. */
export interface SearchAnswer {
  /** The answer, in prose, ready to show the customer. */
  text: string;
  /** The lines describing how the question was read. */
  interpretation: string[];
  /** Questions worth asking back. */
  questions: string[];
}

/**
 * Write the answer to a property search.
 *
 * Every number in the text is either a figure from a matching listing or the
 * number of listings that matched. When nothing matched, the answer says so
 * and suggests what to change, rather than implying the platform has nothing
 * to offer.
 */
export function composeSearchAnswer(
  intent: SearchIntent,
  records: readonly Property[],
  totalMatching: number,
): SearchAnswer {
  const interpretation = [...intent.summary];
  const questions = intent.clarifications.map((clarification) => clarification.question);
  const lines: string[] = [];

  if (records.length === 0) {
    lines.push(
      `I could not find a listing that matches all of that. ${totalMatching === 0 ? '' : ''}Here is what I understood, and what you could relax:`,
    );
    for (const line of interpretation) {
      lines.push(`- ${line}`);
    }
    lines.push('');
    lines.push(
      'Try widening the budget, removing the amenities you listed, or looking in a nearby area — I can search again as soon as you tell me which to change.',
    );
    return { text: lines.join('\n'), interpretation, questions };
  }

  if (records.length === totalMatching) {
    lines.push(
      `I found ${totalMatching} ${totalMatching === 1 ? 'listing' : 'listings'} that match:`,
    );
  } else {
    lines.push(
      `I found ${totalMatching} matching ${totalMatching === 1 ? 'listing' : 'listings'}. Here ${records.length === 1 ? 'is the first' : `are the first ${records.length}`}:`,
    );
  }

  lines.push('');
  for (const record of records) {
    lines.push(`- ${describeRecordLine(record)}`);
  }

  lines.push('');
  lines.push('Tell me which one you would like to see, and I will help you book a viewing.');

  return { text: lines.join('\n'), interpretation, questions };
}

/**
 * One listing on one line, with only what the record says.
 */
function describeRecordLine(record: Property): string {
  const parts: string[] = [];

  const place = [record.area, record.district].filter(Boolean).join(', ');
  parts.push(`${record.title}${place ? ` in ${place}` : ''}`);

  if (record.transactionType === 'sale' || record.transactionType === 'sale-or-rent') {
    if (record.price !== undefined) {
      parts.push(`— asking ${record.currency} ${record.price.toLocaleString('en-UG')}`);
    }
  }
  if (record.rentAmount !== undefined) {
    const period = record.paymentPeriod ? `/${record.paymentPeriod.replace('-', ' ')}` : '';
    parts.push(`— ${record.currency} ${record.rentAmount.toLocaleString('en-UG')}${period}`);
  }

  parts.push(
    `— ${record.bedrooms} bed, ${record.bathrooms} bath${record.sizeSqm !== undefined ? `, ${record.sizeSqm} m²` : ''}`,
  );

  if (record.availabilityStatus === 'available-now') {
    parts.push('— available now');
  }

  return parts.join(' ');
}

/**
 * Compare two or three listings, field by field.
 *
 * The comparison says where the records differ and where they agree. It does
 * not recommend, because a recommendation depends on what the customer
 * values, which the records do not know.
 */
export function composeComparisonAnswer(records: readonly Property[]): string {
  if (records.length === 0) return 'Pick at least one listing to compare.';
  if (records.length === 1) {
    const only = records[0];
    if (!only) return 'Pick at least one listing to compare.';
    return `There is only one listing here to compare: ${describeRecordLine(only)}.`;
  }

  const lines: string[] = ['Here is how they differ:'];

  const lowestRent = [...records].sort(
    (a, b) => (a.rentAmount ?? Number.MAX_SAFE_INTEGER) - (b.rentAmount ?? Number.MAX_SAFE_INTEGER),
  )[0];
  const lowestPrice = [...records].sort(
    (a, b) => (a.price ?? Number.MAX_SAFE_INTEGER) - (b.price ?? Number.MAX_SAFE_INTEGER),
  )[0];

  lines.push('');
  for (const record of records) {
    lines.push(`- ${describeRecordLine(record)}`);
  }

  lines.push('');
  if (lowestRent?.rentAmount !== undefined) {
    lines.push(
      `The lowest monthly figure is ${lowestRent.title} at ${lowestRent.currency} ${lowestRent.rentAmount.toLocaleString('en-UG')}.`,
    );
  }
  if (lowestPrice?.price !== undefined) {
    lines.push(
      `The lowest asking price is ${lowestPrice.title} at ${lowestPrice.currency} ${lowestPrice.price.toLocaleString('en-UG')}.`,
    );
  }

  const bedroomCounts = new Set(records.map((record) => record.bedrooms));
  const allFurnished = records.every((record) => record.furnishing === 'furnished');
  if (allFurnished) lines.push('Every one of them is fully furnished.');
  if (bedroomCounts.size === 1) {
    const count = [...bedroomCounts][0];
    lines.push(`They all have ${count} ${count === 1 ? 'bedroom' : 'bedrooms'}.`);
  }

  lines.push('');
  lines.push('Which would you like to see?');

  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Property descriptions                                                       */
/* -------------------------------------------------------------------------- */

/** A description written from a record. */
export interface DescriptionDraft {
  /** The description itself. */
  text: string;
  /** The facts it was built from, for the editor to check. */
  facts: string[];
}

/**
 * Write a listing description from the listing's own facts.
 *
 * The description says what the record says. It does not add a selling point
 * the record does not make — "stunning views" and "perfect for families" are
 * not facts, and the platform has no way to check them.
 */
export function composePropertyDescription(record: Property): DescriptionDraft {
  const facts: string[] = [];
  const sentences: string[] = [];

  const place = [record.area, record.city, record.district].filter(Boolean).join(', ');
  facts.push(`Location: ${place}`);

  const roomPart =
    record.bedrooms === 0
      ? 'open-plan'
      : `${record.bedrooms} bedroom${record.bedrooms === 1 ? '' : 's'}`;
  const bathPart =
    record.bathrooms === 0
      ? ''
      : ` with ${record.bathrooms} bathroom${record.bathrooms === 1 ? '' : 's'}`;
  facts.push(`Rooms: ${record.bedrooms} bedrooms, ${record.bathrooms} bathrooms`);

  const kind = record.propertyType.replace(/-/g, ' ');
  const usage =
    record.transactionType === 'sale'
      ? 'for sale'
      : record.transactionType === 'rent'
        ? 'to rent'
        : record.transactionType === 'lease'
          ? 'to lease'
          : 'for sale or to rent';

  sentences.push(`This ${roomPart} ${kind}${bathPart} is ${usage}${place ? ` in ${place}` : ''}.`);

  if (record.sizeSqm !== undefined) {
    facts.push(`Size: ${record.sizeSqm} m²`);
    sentences.push(`It covers ${record.sizeSqm} square metres.`);
  }

  if (record.rentAmount !== undefined) {
    const period = record.paymentPeriod ?? 'monthly';
    const months = PAYMENT_PERIOD_MONTHS[period];
    facts.push(
      `Rent: ${record.currency} ${record.rentAmount.toLocaleString('en-UG')} per ${period.replace('-', ' ')}`,
    );
    sentences.push(
      `The rent is ${record.currency} ${record.rentAmount.toLocaleString('en-UG')} per ${period.replace('-', ' ')}.`,
    );
    if (period !== 'monthly') {
      sentences.push(
        `That works out at about ${Math.round(record.rentAmount / months).toLocaleString('en-UG')} a month.`,
      );
    }
  } else if (record.price !== undefined) {
    facts.push(`Price: ${record.currency} ${record.price.toLocaleString('en-UG')}`);
    sentences.push(
      `The asking price is ${record.currency} ${record.price.toLocaleString('en-UG')}.`,
    );
  }

  sentences.push(`It is ${record.furnishing.replace(/-/g, ' ')}.`);
  facts.push(`Furnishing: ${record.furnishing}`);

  if (record.availabilityStatus === 'available-now') {
    sentences.push('It is available to move into now.');
  } else if (record.availabilityStatus === 'available-from' && record.availableFrom !== undefined) {
    const date = new Date(record.availableFrom);
    sentences.push(
      `It becomes available on ${date.toLocaleDateString('en-UG', { day: 'numeric', month: 'long', year: 'numeric' })}.`,
    );
  }
  facts.push(`Availability: ${record.availabilityStatus}`);

  if (record.amenities.length > 0) {
    const labels = record.amenities.map((amenity) => amenity.replace(/-/g, ' '));
    sentences.push(`It comes with ${listInWords(labels)}.`);
    facts.push(`Amenities: ${labels.join(', ')}`);
  }

  if (record.verificationStatus === 'verified') {
    sentences.push('Its documents have been verified by the platform.');
  }
  facts.push(`Verification: ${record.verificationStatus}`);

  return { text: sentences.join(' '), facts };
}

/**
 * Join a list the way English does.
 */
function listInWords(items: readonly string[]): string {
  if (items.length === 0) return 'nothing extra';
  if (items.length === 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/* -------------------------------------------------------------------------- */
/* Lead qualification                                                          */
/* -------------------------------------------------------------------------- */

/** How well a lead fits, and why. */
export interface LeadQualification {
  /** A score from 0 to 100. */
  score: number;
  /** The band the score falls into. */
  band: 'hot' | 'warm' | 'cold' | 'unqualified';
  /** The reasons behind the score, each pointing at something real. */
  reasons: string[];
  /** What is missing that would let the lead be scored better. */
  gaps: string[];
  /** What to do next, drawn from what the records support. */
  nextSteps: string[];
}

/** What is known about a lead. */
export interface LeadFacts {
  customer: CustomerRecord;
  /** The enquiries this customer has made. */
  inquiries: readonly Inquiry[];
  /** The viewings this customer has booked. */
  viewings: readonly ViewingBooking[];
  /** How many listings the agency currently has published. */
  publishedListings: number;
  /** The newest listing in the agency. */
  newestListingAt?: number;
  /** The time now, in milliseconds. */
  now: number;
}

/**
 * Score a lead from what is on file about them.
 *
 * Every point of the score comes from a record, and every reason names the
 * record it came from. A lead with no budget, no preferred area and no
 * enquiries is not a bad lead — it is an unknown one, and the score says so.
 */
export function qualifyLead(facts: LeadFacts): LeadQualification {
  const { customer, inquiries, viewings } = facts;
  const reasons: string[] = [];
  const gaps: string[] = [];
  const nextSteps: string[] = [];

  let score = 0;

  /* --- Can we reach them? ------------------------------------------------ */

  if (customer.phone) {
    score += 10;
    reasons.push('They left a phone number, so they can be called.');
  } else {
    gaps.push('No phone number on file.');
  }

  if (customer.email) {
    score += 5;
    reasons.push('They left an email address.');
  } else {
    gaps.push('No email address on file.');
  }

  /* --- Do we know what they want? ---------------------------------------- */

  if (customer.budgetMin !== undefined || customer.budgetMax !== undefined) {
    score += 15;
    reasons.push('A budget is on file, so the search can be run against it.');
  } else {
    gaps.push('No budget on file, so it is not yet possible to match them to a price.');
  }

  if (customer.preferredDistricts && customer.preferredDistricts.length > 0) {
    score += 10;
    reasons.push(
      `They are looking in ${customer.preferredDistricts.map((district) => district.replace(/-/g, ' ')).join(', ')}.`,
    );
  } else {
    gaps.push('No preferred district on file.');
  }

  if (customer.preferredPropertyTypes && customer.preferredPropertyTypes.length > 0) {
    score += 10;
    reasons.push(
      `They want ${customer.preferredPropertyTypes.map((type) => type.replace(/-/g, ' ')).join(' or ')}.`,
    );
  } else {
    gaps.push('No preferred property type on file.');
  }

  if (customer.requirements && customer.requirements.trim().length > 0) {
    score += 5;
    reasons.push('They have written down what they require.');
  } else {
    gaps.push('No written requirements on file.');
  }

  /* --- What have they done? ---------------------------------------------- */

  const unresolved = inquiries.filter((inquiry) => !inquiry.isResolved);
  if (inquiries.length > 0) {
    score += 10;
    reasons.push(
      `They have made ${inquiries.length} ${inquiries.length === 1 ? 'enquiry' : 'enquiries'}.`,
    );
  } else {
    gaps.push('They have not enquired about anything yet.');
  }

  if (unresolved.length > 0) {
    score += 10;
    reasons.push(
      `${unresolved.length} ${unresolved.length === 1 ? 'enquiry is' : 'enquiries are'} still unanswered.`,
    );
    nextSteps.push('Reply to the open enquiries — they are the reason this lead is worth chasing.');
  }

  if (viewings.length > 0) {
    score += 15;
    reasons.push(
      `They have booked ${viewings.length} ${viewings.length === 1 ? 'viewing' : 'viewings'}.`,
    );
  }

  /* --- How fresh are they? ----------------------------------------------- */

  const daysSinceEnquiry =
    inquiries.length > 0 ? daysBetween(facts.now, inquiries[0]?.createdAt ?? facts.now) : undefined;
  if (daysSinceEnquiry !== undefined && daysSinceEnquiry <= 7) {
    score += 10;
    reasons.push('They enquired within the last week.');
  } else if (daysSinceEnquiry !== undefined && daysSinceEnquiry > 30) {
    gaps.push(`Their last enquiry was ${daysSinceEnquiry} days ago.`);
    nextSteps.push('Check whether they are still looking before spending more time on them.');
  }

  /* --- Can we actually help them? ---------------------------------------- */

  if (facts.publishedListings === 0) {
    gaps.push('The agency has no published listings to offer them.');
  }

  /* --- Verdict ------------------------------------------------------------ */

  const capped = Math.max(0, Math.min(100, score));

  let band: LeadQualification['band'];
  if (capped >= 70) band = 'hot';
  else if (capped >= 40) band = 'warm';
  else if (capped >= 20) band = 'cold';
  else band = 'unqualified';

  if (!customer.budgetMax && !customer.budgetMin && inquiries.length === 0) {
    band = 'unqualified';
    nextSteps.push(
      'Ask what they are looking for and what they can spend before doing anything else.',
    );
  } else if (band === 'hot') {
    nextSteps.push(
      'Call them today and line up viewings against the listings that fit their budget.',
    );
  } else if (band === 'warm') {
    nextSteps.push(
      'Send them the listings that fit their budget and ask what they want to see next.',
    );
  } else if (nextSteps.length === 0) {
    nextSteps.push('Ask a qualifying question to find out what they are looking for.');
  }

  return { score: capped, band, reasons, gaps, nextSteps };
}

/**
 * Write a lead qualification as a short note.
 */
export function composeLeadQualification(qualification: LeadQualification): string {
  const bandText: Record<LeadQualification['band'], string> = {
    hot: 'a lead worth calling today',
    warm: 'a lead worth following up on',
    cold: 'a lead that needs qualifying first',
    unqualified: 'not yet a lead — there is too little on file',
  };

  const lines: string[] = [
    `This is ${bandText[qualification.band]}, scored ${qualification.score} out of 100.`,
  ];

  if (qualification.reasons.length > 0) {
    lines.push('', 'What supports that:');
    for (const reason of qualification.reasons) lines.push(`- ${reason}`);
  }

  if (qualification.gaps.length > 0) {
    lines.push('', 'What is missing:');
    for (const gap of qualification.gaps) lines.push(`- ${gap}`);
  }

  lines.push('', 'What to do next:');
  for (const step of qualification.nextSteps) lines.push(`- ${step}`);

  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Follow-ups                                                                  */
/* -------------------------------------------------------------------------- */

/** The kind of follow-up being suggested. */
export type FollowUpKind =
  | 'viewing-follow-up'
  | 'enquiry-response'
  | 'rent-reminder'
  | 'lease-expiry'
  | 'payment-confirmation'
  | 'subscription-renewal';

/** A follow-up the assistant suggests. */
export interface FollowUpSuggestion {
  kind: FollowUpKind;
  priority: 'high' | 'medium' | 'low';
  subject: string;
  detail: string;
  /** The record this is about. */
  recordId: string;
  /** Whether a person must sign the message off before it goes out. */
  requiresApproval: boolean;
}

/** What is waiting to be followed up. */
export interface FollowUpFacts {
  /** Viewings that have happened and not been followed up. */
  readonly viewingsAwaitingFeedback: readonly {
    id: string;
    propertyTitle: string;
    scheduledFor: number;
  }[];
  /** Enquiries nobody has answered. */
  readonly openEnquiries: readonly Inquiry[];
  /** Rent due in the next few days. */
  readonly rentDue: readonly { id: string; label: string; dueAt: number; amount: number }[];
  /** Leases that end soon. */
  readonly leasesEnding: readonly { id: string; label: string; endsAt: number }[];
  /** Payments that were taken but not confirmed. */
  readonly unconfirmedPayments: readonly { id: string; label: string; amount: number }[];
  /** Subscriptions that renew soon. */
  readonly subscriptionsRenewing: readonly { id: string; label: string; renewsAt: number }[];
  /** The time now, in milliseconds. */
  readonly now: number;
}

/**
 * Suggest what should be followed up, from what is on the records.
 *
 * The order is the priority order: a customer who has been to a viewing and
 * heard nothing comes before a subscription that renews in a month.
 */
export function suggestFollowUps(facts: FollowUpFacts): FollowUpSuggestion[] {
  const suggestions: FollowUpSuggestion[] = [];

  for (const viewing of facts.viewingsAwaitingFeedback) {
    const waiting = daysBetween(facts.now, viewing.scheduledFor);
    suggestions.push({
      kind: 'viewing-follow-up',
      priority: waiting >= 2 ? 'high' : 'medium',
      subject: `Follow up on the viewing of ${viewing.propertyTitle}`,
      detail: `The viewing was ${waiting === 0 ? 'today' : `${waiting} day${waiting === 1 ? '' : 's'} ago`} and no feedback has been recorded.`,
      recordId: viewing.id,
      requiresApproval: true,
    });
  }

  for (const enquiry of facts.openEnquiries) {
    const waiting = daysBetween(facts.now, enquiry.createdAt);
    suggestions.push({
      kind: 'enquiry-response',
      priority: waiting >= 1 ? 'high' : 'medium',
      subject: `Reply to the enquiry from ${enquiry.guestName ?? 'a customer'}`,
      detail: `The enquiry has been open for ${waiting} day${waiting === 1 ? '' : 's'}.`,
      recordId: enquiry._id,
      requiresApproval: true,
    });
  }

  for (const payment of facts.unconfirmedPayments) {
    suggestions.push({
      kind: 'payment-confirmation',
      priority: 'high',
      subject: `Confirm the payment of ${payment.amount.toLocaleString('en-UG')} for ${payment.label}`,
      detail: 'The payment has been received but has not been matched to a record.',
      recordId: payment.id,
      requiresApproval: true,
    });
  }

  for (const lease of facts.leasesEnding) {
    const remaining = daysBetween(lease.endsAt, facts.now);
    suggestions.push({
      kind: 'lease-expiry',
      priority: remaining <= 30 ? 'high' : 'medium',
      subject: `Lease for ${lease.label} ends in ${remaining} day${remaining === 1 ? '' : 's'}`,
      detail: 'A renewal or a handover has to be arranged before the lease runs out.',
      recordId: lease.id,
      requiresApproval: true,
    });
  }

  for (const rent of facts.rentDue) {
    const days = daysBetween(rent.dueAt, facts.now);
    suggestions.push({
      kind: 'rent-reminder',
      priority: days <= 3 ? 'high' : 'medium',
      subject: `Rent of ${rent.amount.toLocaleString('en-UG')} due for ${rent.label}`,
      detail: `The rent falls due in ${days} day${days === 1 ? '' : 's'}.`,
      recordId: rent.id,
      requiresApproval: true,
    });
  }

  for (const subscription of facts.subscriptionsRenewing) {
    const days = daysBetween(subscription.renewsAt, facts.now);
    suggestions.push({
      kind: 'subscription-renewal',
      priority: days <= 7 ? 'medium' : 'low',
      subject: `Subscription ${subscription.label} renews in ${days} day${days === 1 ? '' : 's'}`,
      detail: 'The subscription renews on its own unless it is changed before then.',
      recordId: subscription.id,
      requiresApproval: true,
    });
  }

  return suggestions;
}

/* -------------------------------------------------------------------------- */
/* Reports                                                                     */
/* -------------------------------------------------------------------------- */

/** One number in a report. */
export interface ReportMetric {
  label: string;
  value: string;
  /** How it compares with the previous period, when there is one. */
  change?: string;
}

/** The numbers a report is built from. */
export interface ReportFacts {
  /** What the report covers, e.g. "October 2026". */
  periodLabel: string;
  /** The metrics the report carries. */
  metrics: readonly ReportMetric[];
  /** Things that went well, each pointing at a record. */
  highlights: readonly string[];
  /** Things that need attention, each pointing at a record. */
  concerns: readonly string[];
}

/**
 * Write a report summary from the report's own numbers.
 */
export function composeReportSummary(facts: ReportFacts): string {
  const lines: string[] = [`Here is how ${facts.periodLabel} went.`];

  if (facts.metrics.length > 0) {
    lines.push('');
    lines.push('The numbers:');
    for (const metric of facts.metrics) {
      lines.push(`- ${metric.label}: ${metric.value}${metric.change ? ` (${metric.change})` : ''}`);
    }
  }

  if (facts.highlights.length > 0) {
    lines.push('');
    lines.push('What went well:');
    for (const highlight of facts.highlights) lines.push(`- ${highlight}`);
  }

  if (facts.concerns.length > 0) {
    lines.push('');
    lines.push('What needs attention:');
    for (const concern of facts.concerns) lines.push(`- ${concern}`);
  }

  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Support                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Write an answer to a support question from what the platform knows.
 *
 * The answer names the policy that applies and points at the record. If the
 * platform does not have a documented answer, the assistant says so and
 * points at the team, rather than making one up.
 */
export function composeSupportAnswer(
  question: string,
  facts: { policies: readonly { question: string; answer: string }[] },
): string {
  const words = question.toLowerCase();
  const matched = facts.policies.filter((policy) => {
    const keywords = policy.question
      .toLowerCase()
      .split(/\W+/)
      .filter((word) => word.length > 4);
    return keywords.some((keyword) => words.includes(keyword));
  });

  if (matched.length === 0) {
    return [
      'I do not have a written answer for that yet, so I will not guess at one.',
      '',
      'The support team answers every message — send it through the support page and they will reply by email.',
    ].join('\n');
  }

  const lines: string[] = [];
  for (const policy of matched.slice(0, 3)) {
    lines.push(policy.answer);
    lines.push('');
  }
  lines.push('If that does not settle it, the support team can take it from here.');
  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * How many whole days lie between two moments.
 *
 * The result is positive when the second moment is later.
 */
function daysBetween(later: number, earlier: number): number {
  const day = 24 * 60 * 60 * 1000;
  return Math.max(0, Math.round((later - earlier) / day));
}

/**
 * The factual text of a set of listings.
 *
 * Used when a model is asked to write about specific listings; the facts it
 * is given are exactly these.
 */
export function listingFacts(records: readonly Property[]): string {
  return describeRecords(records);
}
