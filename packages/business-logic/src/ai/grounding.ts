/**
 * Keeping the assistant inside the facts.
 *
 * The rule the platform works to is simple: the assistant never states a
 * price, a location or an availability that is not on a real record. This
 * module is how that rule is enforced rather than merely intended.
 *
 * It works in two halves. The first half collects the facts a set of records
 * actually contains — the prices they ask, the places they sit in, the number
 * of rooms they have. The second half reads a piece of generated text and
 * checks every claim in it against that collection. Anything the text says
 * that the records do not support is reported, and the caller falls back to
 * the deterministic answer.
 *
 * The check is deliberately narrow. It looks at the four things that would
 * actually hurt a customer if they were wrong — money, room counts, places and
 * availability — and leaves everything else alone. A wide net here would flag
 * ordinary numbers like "3 matching listings" and make the guard useless.
 *
 * The customer's own figures are allowed, because echoing someone's budget
 * back to them is not inventing anything.
 */

import { DISTRICTS, type AvailabilityStatus, type Property } from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* Collecting the facts                                                        */
/* -------------------------------------------------------------------------- */

/**
 * What a generated answer is allowed to say.
 *
 * Every set holds the values that appear in the records that were handed to
 * the assistant, so a claim can be checked by asking whether the value is in
 * here.
 */
export interface Grounding {
  /** Prices and rents the records ask. */
  prices: Set<number>;
  /** Bedroom and bathroom counts the records have. */
  roomCounts: Set<number>;
  /** Floor areas the records give. */
  sizes: Set<number>;
  /** Place names the records use. */
  places: Set<string>;
  /**
   * The availability states the records are actually in.
   *
   * Availability is one of the four things a customer is most easily misled
   * about — a place that is let agreed still looks like a place that is on the
   * market — so it is checked as carefully as money and location.
   */
  availabilityStatuses: Set<AvailabilityStatus>;
  /**
   * Every place name the platform knows about.
   *
   * The check looks for these in the text. A place that is on a listing in
   * the platform but not on the records being described is exactly the sort
   * of slip worth catching, and the districts on their own would not catch
   * it — a neighbourhood such as Kansanga is not a district.
   */
  vocabularyPlaces: Set<string>;
  /** Figures the customer themselves used, which may be echoed back. */
  conversationFigures: Set<number>;
  /** Listing references that may be named. */
  references: Set<string>;
}

/**
 * The places the platform knows about.
 *
 * The caller supplies them from the listings that exist, because a
 * neighbourhood is not on any fixed list — it is whatever the agents typed.
 */
export interface GroundingVocabulary {
  areas?: readonly string[];
  cities?: readonly string[];
}

/**
 * Collect the facts a set of records supports.
 *
 * @param records - The listings the answer is about.
 * @param conversationFigures - Figures the customer already used.
 * @param vocabulary - Every place the platform knows about.
 */
export function buildGrounding(
  records: readonly Property[],
  conversationFigures: readonly number[] = [],
  vocabulary: GroundingVocabulary = {},
): Grounding {
  const prices = new Set<number>();
  const roomCounts = new Set<number>();
  const sizes = new Set<number>();
  const places = new Set<string>();
  const availabilityStatuses = new Set<AvailabilityStatus>();
  const references = new Set<string>();

  for (const record of records) {
    if (record.price !== undefined) prices.add(record.price);
    if (record.rentAmount !== undefined) prices.add(record.rentAmount);

    roomCounts.add(record.bedrooms);
    roomCounts.add(record.bathrooms);

    if (record.sizeSqm !== undefined) sizes.add(record.sizeSqm);
    if (record.plotSizeSqm !== undefined) sizes.add(record.plotSizeSqm);

    places.add(record.district);
    if (record.city) places.add(record.city);
    if (record.area) places.add(record.area);
    availabilityStatuses.add(record.availabilityStatus);
    if (record.reference) references.add(record.reference);
  }

  const conversation = new Set<number>();
  for (const figure of conversationFigures) {
    if (Number.isFinite(figure)) conversation.add(figure);
  }

  const vocabularyPlaces = new Set<string>([...DISTRICTS]);
  for (const area of vocabulary.areas ?? []) vocabularyPlaces.add(area);
  for (const city of vocabulary.cities ?? []) vocabularyPlaces.add(city);

  return {
    prices,
    roomCounts,
    sizes,
    places,
    availabilityStatuses,
    vocabularyPlaces,
    conversationFigures: conversation,
    references,
  };
}

/* -------------------------------------------------------------------------- */
/* Availability claims                                                         */
/* -------------------------------------------------------------------------- */

/**
 * The phrases a language model reaches for when it states an availability.
 *
 * Each phrase is a way of saying one of the platform's availability states.
 * The list is deliberately specific: a bare "let" or "free" would fire on
 * ordinary English, and a guard that cries wolf is a guard nobody reads.
 *
 * The patterns carry no global flag on purpose. A `g` regex remembers where it
 * stopped matching, so testing the same pattern against two different answers
 * would give two different results.
 */
const AVAILABILITY_PHRASES: ReadonlyArray<readonly [RegExp, AvailabilityStatus]> = [
  [
    /\b(?:immediately\s+available|available\s+immediately|available\s+right\s+now|ready\s+to\s+move\s+in|ready\s+for\s+occupancy|vacant)\b/iu,
    'available-now',
  ],
  [/\bavailable\s+now\b/iu, 'available-now'],
  [
    /\b(?:currently\s+occupied|is\s+occupied|occupied\s+(?:property|unit|house)|tenanted)\b/iu,
    'occupied',
  ],
  [/\b(?:let\s+agreed|let\s+has\s+been\s+agreed|already\s+let)\b/iu, 'let-agreed'],
  [/\b(?:becomes\s+available|available\s+from|available\s+on)\b/iu, 'available-from'],
];

/* -------------------------------------------------------------------------- */
/* Checking a generated answer                                                 */
/* -------------------------------------------------------------------------- */

/** What the check found. */
export interface GroundingVerdict {
  /** Whether every claim in the text is supported. */
  grounded: boolean;
  /** Currency figures in the text that no record supports. */
  unsupportedPrices: number[];
  /** Room counts in the text that no record supports. */
  unsupportedRoomCounts: number[];
  /** Floor areas in the text that no record supports. */
  unsupportedSizes: number[];
  /** Place names in the text that no record supports. */
  unsupportedPlaces: string[];
  /**
   * Availability states the text claims that no record is actually in.
   *
   * The state itself is reported, not the sentence, so the audit trail says
   * "the answer called a let-agreed place available" rather than repeating
   * the listing back into the log.
   */
  unsupportedAvailability: AvailabilityStatus[];
  /** A short description of the first problem, for the audit trail. */
  reason?: string;
}

/**
 * Check a piece of generated text against the records behind it.
 *
 * @param text - What the assistant wrote.
 * @param grounding - The facts the answer was allowed to use.
 */
export function verifyGroundedText(text: string, grounding: Grounding): GroundingVerdict {
  const unsupportedPrices: number[] = [];
  const unsupportedRoomCounts: number[] = [];
  const unsupportedSizes: number[] = [];
  const unsupportedPlaces: string[] = [];
  const unsupportedAvailability: AvailabilityStatus[] = [];

  /* --- Money ------------------------------------------------------------ */

  // A figure only counts as money when a currency marker sits next to it.
  const moneyPattern =
    /(?:ugx|usd|eur|gbp|kes|tzs|shillings?|dollars?|pounds?)\s*[:=]?\s*([\d][\d,.]*)|([\d][\d,.]*)\s*(?:ugx|usd|eur|gbp|kes|tzs|shillings?|dollars?|pounds?)\b/giu;

  for (const match of text.matchAll(moneyPattern)) {
    const raw = match[1] ?? match[2] ?? '';
    const value = Number(raw.replace(/,/g, ''));
    if (!Number.isFinite(value)) continue;
    if (grounding.prices.has(value)) continue;
    if (grounding.conversationFigures.has(value)) continue;
    if (!unsupportedPrices.includes(value)) unsupportedPrices.push(value);
  }

  /* --- Rooms ------------------------------------------------------------ */

  const roomPattern =
    /(\d+)\s*(?:bed\s?rooms?|bedrooms?|beds?|bhk|bath\s?rooms?|bathrooms?|baths?)\b/giu;
  for (const match of text.matchAll(roomPattern)) {
    const value = Number(match[1]);
    if (!Number.isFinite(value)) continue;
    if (grounding.roomCounts.has(value)) continue;
    if (!unsupportedRoomCounts.includes(value)) unsupportedRoomCounts.push(value);
  }

  /* --- Sizes ------------------------------------------------------------ */

  const sizePattern = /(\d+(?:\.\d+)?)\s*(?:m²|m2|sqm|sq\.?\s?m|square\s+met(?:re|er)s?)\b/giu;
  for (const match of text.matchAll(sizePattern)) {
    const value = Number(match[1]);
    if (!Number.isFinite(value)) continue;
    if (grounding.sizes.has(value)) continue;
    if (!unsupportedSizes.includes(value)) unsupportedSizes.push(value);
  }

  /* --- Places ----------------------------------------------------------- */

  // A place name is only checked when it is one the platform knows about, so
  // that ordinary words are not mistaken for places.
  const knownPlaces = new Set<string>([
    ...DISTRICTS,
    ...grounding.places,
    ...grounding.vocabularyPlaces,
  ]);
  for (const place of knownPlaces) {
    if (place.length < 3) continue;
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}])${place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`,
      'iu',
    );
    if (!pattern.test(text)) continue;
    if (grounding.places.has(place)) continue;
    if (!unsupportedPlaces.includes(place)) unsupportedPlaces.push(place);
  }

  /* --- Availability ----------------------------------------------------- */

  for (const [pattern, status] of AVAILABILITY_PHRASES) {
    if (!pattern.test(text)) continue;
    if (grounding.availabilityStatuses.has(status)) continue;
    if (!unsupportedAvailability.includes(status)) unsupportedAvailability.push(status);
  }

  const grounded =
    unsupportedPrices.length === 0 &&
    unsupportedRoomCounts.length === 0 &&
    unsupportedSizes.length === 0 &&
    unsupportedPlaces.length === 0 &&
    unsupportedAvailability.length === 0;

  const verdict: GroundingVerdict = {
    grounded,
    unsupportedPrices,
    unsupportedRoomCounts,
    unsupportedSizes,
    unsupportedPlaces,
    unsupportedAvailability,
  };

  if (!grounded) {
    verdict.reason = describeProblem(verdict);
  }

  return verdict;
}

/**
 * Describe what went wrong, in one line.
 *
 * This is written to the audit log, so it names the kind of claim that was
 * unsupported rather than repeating a price back into the log.
 */
function describeProblem(verdict: GroundingVerdict): string {
  const parts: string[] = [];
  if (verdict.unsupportedPrices.length > 0) {
    parts.push(`${verdict.unsupportedPrices.length} unsupported price figure(s)`);
  }
  if (verdict.unsupportedRoomCounts.length > 0) {
    parts.push(`${verdict.unsupportedRoomCounts.length} unsupported room count(s)`);
  }
  if (verdict.unsupportedSizes.length > 0) {
    parts.push(`${verdict.unsupportedSizes.length} unsupported floor area(s)`);
  }
  if (verdict.unsupportedPlaces.length > 0) {
    parts.push(`${verdict.unsupportedPlaces.length} unsupported place name(s)`);
  }
  if (verdict.unsupportedAvailability.length > 0) {
    parts.push(`${verdict.unsupportedAvailability.length} unsupported availability claim(s)`);
  }
  return parts.join(', ');
}

/* -------------------------------------------------------------------------- */
/* A readable digest                                                           */
/* -------------------------------------------------------------------------- */

/**
 * A factual summary of one listing, in plain words.
 *
 * This is what is handed to a language model, and what the deterministic
 * answer quotes. It contains only what the record says.
 */
export function describeRecord(record: Property): string {
  const parts: string[] = [];

  parts.push(record.title);

  const place = [record.area, record.city, record.district].filter(Boolean).join(', ');
  if (place) parts.push(`Location: ${place}`);

  if (record.transactionType === 'sale' || record.transactionType === 'sale-or-rent') {
    if (record.price !== undefined) {
      parts.push(`Asking price: ${record.currency} ${record.price.toLocaleString('en-UG')}`);
    }
  }
  if (record.rentAmount !== undefined) {
    const period = record.paymentPeriod ? ` per ${record.paymentPeriod.replace('-', ' ')}` : '';
    parts.push(`Rent: ${record.currency} ${record.rentAmount.toLocaleString('en-UG')}${period}`);
  }

  parts.push(
    `Type: ${record.propertyType.replace(/-/g, ' ')}, ${record.transactionType.replace(/-/g, ' ')}`,
  );
  parts.push(`Rooms: ${record.bedrooms} bedroom(s), ${record.bathrooms} bathroom(s)`);

  if (record.sizeSqm !== undefined) {
    parts.push(`Size: ${record.sizeSqm} m²`);
  }
  if (record.plotSizeSqm !== undefined) {
    parts.push(`Plot: ${record.plotSizeSqm} m²`);
  }

  parts.push(`Furnishing: ${record.furnishing.replace(/-/g, ' ')}`);
  parts.push(`Availability: ${record.availabilityStatus.replace(/-/g, ' ')}`);
  parts.push(`Verification: ${record.verificationStatus}`);

  if (record.amenities.length > 0) {
    parts.push(`Amenities: ${record.amenities.map((a) => a.replace(/-/g, ' ')).join(', ')}`);
  }

  if (record.reference) parts.push(`Reference: ${record.reference}`);

  return parts.join('\n');
}

/**
 * A factual summary of a set of listings, for a language model to read.
 *
 * Nothing here is derived — every line comes from a record.
 */
export function describeRecords(records: readonly Property[]): string {
  if (records.length === 0) return 'No listings matched.';
  return records.map((record, index) => `[${index + 1}]\n${describeRecord(record)}`).join('\n\n');
}
