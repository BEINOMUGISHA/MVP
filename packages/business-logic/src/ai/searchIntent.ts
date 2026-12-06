/**
 * Turning a customer's own words into a property search.
 *
 * The customer says "I need a two-bedroom apartment in Ntinda below UGX
 * 800,000". This module turns that sentence into the structured filters the
 * ordinary listing search already knows how to run, and it reports what it did
 * and did not understand so the assistant can say so out loud.
 *
 * Two rules shape everything here.
 *
 * First, the parser never invents a place. Districts come from the platform's
 * own list, but neighbourhoods such as Ntinda are not on any fixed list —
 * they are whatever the listings happen to call their area. So the caller
 * passes in the vocabulary it actually holds, and an area is only ever matched
 * against a value that exists in the database. Filtering on an area no listing
 * uses would silently return nothing, which reads to the customer as "there is
 * nothing here" rather than "I did not understand you".
 *
 * Second, the parser reports its work. Every filter it produces has a
 * matching line in the interpretation, and anything it could not read comes
 * back as unmatched text rather than being quietly dropped.
 *
 * The parser is deliberately pure. It has no database and no network, so it
 * can be tested against real records and the same sentence always produces the
 * same search.
 */

import {
  DISTRICTS,
  PAYMENT_PERIOD_MONTHS,
  type Currency,
  type PaymentPeriod,
  type PropertyBudget,
  type PropertyFilters,
  type TransactionTypeFilter,
} from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* Vocabulary                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * The words the parser is allowed to match against.
 *
 * The district list comes from the platform's own constants. The area and
 * city lists are supplied by the caller from the listings that actually
 * exist, because those are not fixed anywhere — they are whatever the agents
 * typed.
 */
export interface SearchVocabulary {
  /** Districts the platform knows. Defaults to the platform list. */
  districts?: readonly string[];
  /** Neighbourhood names taken from real listings. */
  areas?: readonly string[];
  /** City and town names taken from real listings. */
  cities?: readonly string[];
  /** Property types the platform knows. Defaults to the platform list. */
  propertyTypes?: readonly string[];
}

/* -------------------------------------------------------------------------- */
/* Results                                                                     */
/* -------------------------------------------------------------------------- */

/** A question worth putting back to the customer. */
export interface Clarification {
  /** The question itself, in the customer's language. */
  question: string;
  /** Why it matters, in one line. */
  reason: string;
  /**
   * Whether the search cannot run without the answer.
   *
   * Only true when nothing at all could be understood. A missing district is
   * a question worth asking, not a reason to refuse to search.
   */
  blocking: boolean;
}

/** What the parser believes the customer asked for. */
export interface SearchInterpretation {
  /** The place the customer named, as one line of prose. */
  location?: string;
  district?: string;
  area?: string;
  city?: string;
  budget?: PropertyBudget;
  propertyType?: string;
  bedrooms?: number;
  bathrooms?: number;
  transactionType?: TransactionTypeFilter;
  amenities?: string[];
  furnishing?: string;
  paymentPeriod?: PaymentPeriod;
  availableNow?: boolean;
  verifiedOnly?: boolean;
  /** Free text left over once everything understood was removed. */
  keywords?: string[];
  /**
   * The leftover words that were not used to narrow the search.
   *
   * The free-text search is a literal substring test, so two leftover words
   * would demand a listing that contains both of them side by side. Rather
   * than hide real matches behind that phrase, the words are reported so the
   * customer can see that they were read and not acted on.
   */
  unusedWords?: string[];
}

/** The result of reading one sentence. */
export interface SearchIntent {
  /** Ready to hand to the listing search. */
  filters: PropertyFilters;
  /** What the parser understood, in structured form. */
  interpretation: SearchInterpretation;
  /** Lines describing the interpretation, ready to show the customer. */
  summary: string[];
  /** Questions worth asking back. */
  clarifications: Clarification[];
  /** Text the parser could not use. */
  unmatched: string[];
  /** True when nothing usable was found in the sentence. */
  isEmpty: boolean;
}

/* -------------------------------------------------------------------------- */
/* Phrase tables                                                               */
/* -------------------------------------------------------------------------- */

/**
 * Property type phrases.
 *
 * Ordered longest first, because "serviced apartment" has to win over
 * "apartment" and "guest house" over "house".
 */
const PROPERTY_TYPE_PHRASES: ReadonlyArray<readonly [string, string]> = [
  ['serviced apartment', 'serviced-apartment'],
  ['serviced flat', 'serviced-apartment'],
  ['commercial shop', 'commercial-shop'],
  ['retail space', 'commercial-shop'],
  ['shop space', 'commercial-shop'],
  ['industrial space', 'industrial-space'],
  ['office space', 'office-space'],
  ['guest house', 'guest-house'],
  ['guesthouse', 'guest-house'],
  ['twin house', 'townhouse'],
  ['town house', 'townhouse'],
  ['plot of land', 'land'],
  ['piece of land', 'land'],
  ['agricultural land', 'farmland'],
  ['apartments', 'apartment'],
  ['bungalows', 'bungalow'],
  ['townhouses', 'townhouse'],
  ['warehouse', 'warehouse'],
  ['workshop', 'industrial-space'],
  ['factory', 'industrial-space'],
  ['godown', 'warehouse'],
  ['apartment', 'apartment'],
  ['flat', 'flat'],
  ['house', 'house'],
  ['home', 'house'],
  ['bungalow', 'bungalow'],
  ['townhouse', 'townhouse'],
  ['hostel', 'hostel'],
  ['hotel', 'hotel'],
  ['shop', 'commercial-shop'],
  ['office', 'office-space'],
  ['industrial', 'industrial-space'],
  ['farmland', 'farmland'],
  ['farm', 'farmland'],
  ['land', 'land'],
  ['plot', 'plot'],
];

/** Transaction phrases. Longest first so "sale or rent" wins over "sale". */
const TRANSACTION_PHRASES: ReadonlyArray<readonly [string, TransactionTypeFilter]> = [
  ['sale or rent', 'sale-or-rent'],
  ['for rent', 'rent'],
  ['to rent', 'rent'],
  ['on rent', 'rent'],
  ['rental', 'rent'],
  ['rented', 'rent'],
  ['rent', 'rent'],
  ['for sale', 'sale'],
  ['to buy', 'sale'],
  ['to purchase', 'sale'],
  ['for purchase', 'sale'],
  ['purchase', 'sale'],
  ['buying', 'sale'],
  ['buy', 'sale'],
  ['sale', 'sale'],
  ['to lease', 'lease'],
  ['lease', 'lease'],
];

/** Payment period phrases, longest first. */
const PERIOD_PHRASES: ReadonlyArray<readonly [string, PaymentPeriod]> = [
  ['per month', 'monthly'],
  ['a month', 'monthly'],
  ['monthly', 'monthly'],
  ['per quarter', 'quarterly'],
  ['a quarter', 'quarterly'],
  ['quarterly', 'quarterly'],
  ['per half year', 'semi-annual'],
  ['half yearly', 'semi-annual'],
  ['semi annual', 'semi-annual'],
  ['semi-annually', 'semi-annual'],
  ['every six months', 'semi-annual'],
  ['per year', 'annual'],
  ['a year', 'annual'],
  ['annually', 'annual'],
  ['yearly', 'annual'],
];

/** Amenity phrases. Longest first so "water heater" wins over "water". */
const AMENITY_PHRASES: ReadonlyArray<readonly [string, string]> = [
  ['standby generator', 'standby-generator'],
  ['generator', 'standby-generator'],
  ['security guard', 'security-guard'],
  ['guarded', 'security-guard'],
  ['guard', 'security-guard'],
  ['pets allowed', 'pets-allowed'],
  ['pet friendly', 'pets-allowed'],
  ['pets', 'pets-allowed'],
  ['air conditioning', 'air-conditioning'],
  ['air conditioner', 'air-conditioning'],
  ['aircon', 'air-conditioning'],
  ['water heater', 'water-heater'],
  ['geyser', 'water-heater'],
  ['servants quarters', 'servants-quarters'],
  ['servant quarters', 'servants-quarters'],
  ['domestic staff quarters', 'servants-quarters'],
  ['parking space', 'parking'],
  ['car park', 'parking'],
  ['parking', 'parking'],
  ['borehole', 'borehole'],
  ['balcony', 'balcony'],
  ['gymnasium', 'gym'],
  ['gym', 'gym'],
  ['elevator', 'elevator'],
  ['lift', 'elevator'],
  ['solar panels', 'solar'],
  ['solar power', 'solar'],
  ['solar', 'solar'],
  ['internet', 'internet'],
  ['wifi', 'internet'],
  ['wi-fi', 'internet'],
  ['fibre', 'internet'],
  ['fiber', 'internet'],
  ['garden', 'garden'],
  ['tiles', 'tiles'],
  ['tiled', 'tiles'],
  ['cable tv', 'cable-tv'],
  ['dstv', 'cable-tv'],
  ['fenced', 'fenced'],
  ['compound', 'fenced'],
  ['electricity', 'electricity'],
  ['water', 'water'],
];

/** Furnishing phrases. Longest first so "semi furnished" wins over "furnished". */
const FURNISHING_PHRASES: ReadonlyArray<readonly [string, string]> = [
  ['fully furnished', 'furnished'],
  ['semi furnished', 'semi-furnished'],
  ['semi-furnished', 'semi-furnished'],
  ['partly furnished', 'semi-furnished'],
  ['unfurnished', 'unfurnished'],
  ['not furnished', 'unfurnished'],
  ['furnished', 'furnished'],
];

/**
 * Currency tokens, most specific first.
 *
 * "shillings" is checked before "dollars" because it is the word an Ugandan
 * customer reaches for, and a bare "$" is a weaker signal than the word
 * "dollars".
 */
const CURRENCY_TOKENS: ReadonlyArray<readonly [RegExp, Currency]> = [
  [/\bugx\b/iu, 'UGX'],
  [/\bush\s?shillings?\b/iu, 'UGX'],
  [/\bshillings?\b/iu, 'UGX'],
  [/\busd\b/iu, 'USD'],
  [/\bus\s*dollars?\b/iu, 'USD'],
  [/\bdollars?\b/iu, 'USD'],
  [/\beur\b/iu, 'EUR'],
  [/€/gu, 'EUR'],
  [/\bgbp\b/iu, 'GBP'],
  [/\bpounds?\b/iu, 'GBP'],
  [/£/gu, 'GBP'],
  [/\bkes\b/iu, 'KES'],
  [/\bksh\b/iu, 'KES'],
  [/\btzs\b/iu, 'TZS'],
  [/\$/gu, 'USD'],
];

/** Words that carry no search meaning. */
const STOP_WORDS = new Set([
  'a',
  'about',
  'an',
  'and',
  'any',
  'are',
  'at',
  'be',
  'between',
  'below',
  'but',
  'can',
  'do',
  'does',
  'exact',
  'exactly',
  'for',
  'from',
  'get',
  'has',
  'have',
  'help',
  'here',
  'how',
  'i',
  'in',
  'is',
  'it',
  'least',
  'less',
  'looking',
  'look',
  'max',
  'me',
  'min',
  'more',
  'most',
  'my',
  'near',
  'need',
  'needs',
  'no',
  'not',
  'of',
  'on',
  'or',
  'over',
  'please',
  'property',
  'properties',
  'show',
  'some',
  'something',
  'the',
  'to',
  'under',
  'up',
  'want',
  'wants',
  'we',
  'what',
  'with',
  'within',
  'would',
  'you',
]);

/**
 * Words that mark the budget as a ceiling.
 *
 * Checked before the floor words, so "no more than" is read as a ceiling
 * even though it contains "more than".
 */
const MAX_BOUND_WORDS: readonly string[] = [
  'no more than',
  'not more than',
  'less than',
  'lower than',
  'cheaper than',
  'up to',
  'at most',
  'maximum',
  'underneath',
  'below',
  'under',
  'max',
];

/** Words that mark the budget as a floor. */
const MIN_BOUND_WORDS: readonly string[] = [
  'not less than',
  'starting from',
  'greater than',
  'higher than',
  'at least',
  'minimum',
  'upwards of',
  'between',
  'above',
  'over',
  'more than',
  'from',
  'min',
];

/** Words that mark the budget as an exact figure. */
const EXACT_BOUND_WORDS: readonly string[] = ['exactly'];

/**
 * Words that mark the budget as approximate.
 *
 * An approximate figure is read as a ceiling. Matching only the exact amount
 * would hide almost everything, and reading it as a floor would show the
 * customer things they cannot afford.
 */
const APPROXIMATE_BOUND_WORDS: readonly string[] = ['approximately', 'roughly', 'around', 'about'];

/** Number words that can stand in for a digit. */
const NUMBER_WORDS: Readonly<Record<string, number>> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

/** Magnitudes a customer may attach to a number. */
const MAGNITUDES: Readonly<Record<string, number>> = {
  k: 1_000,
  thousand: 1_000,
  m: 1_000_000,
  million: 1_000_000,
  b: 1_000_000_000,
  bn: 1_000_000_000,
  billion: 1_000_000_000,
};

/**
 * The smallest shilling figure the parser will treat as a budget.
 *
 * Below this, a number in a property sentence is far more likely to be a plot
 * number, a room count or a date than a price. Anything this small is
 * reported as unmatched rather than turned into a filter.
 */
const MINIMUM_PLAUSIBLE_UGX = 100_000;

/** The smallest non-shilling figure the parser will treat as a budget. */
const MINIMUM_PLAUSIBLE_FOREIGN = 10;

/** How many words before the figure may carry the bound. */
const BOUND_LOOKBACK_WORDS = 4;

/**
 * Read a room count from a captured group.
 *
 * The group holds either digits or a number word, so the shape of the text
 * tells us which it is.
 */
function readCount(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (/^\d+$/.test(trimmed)) {
    const digits = Number(trimmed);
    return Number.isFinite(digits) ? digits : undefined;
  }
  return NUMBER_WORDS[trimmed];
}

/**
 * The article that reads correctly in front of a word.
 *
 * "an apartment" but "a house" — worth getting right in a sentence the
 * customer reads.
 */
function article(word: string): string {
  return /^[aeiou]/i.test(word) ? 'An' : 'A';
}

/** How a payment period is written in a sentence. */
const PERIOD_LABELS: Readonly<Record<PaymentPeriod, string>> = {
  monthly: 'month',
  quarterly: 'quarter',
  'semi-annual': 'half year',
  annual: 'year',
};

/* -------------------------------------------------------------------------- */
/* Text scanning                                                               */
/* -------------------------------------------------------------------------- */

/** A run of text the parser matched. */
interface TextMatch {
  /** Where the match starts in the text. */
  start: number;
  /** Where the match ends in the text. */
  end: number;
  /** The matched text. */
  text: string;
  /** The capture groups, index 0 being the whole match. */
  groups: string[];
}

/** Find every match of a pattern in a string. */
function findAll(text: string, pattern: RegExp): TextMatch[] {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const scanner = new RegExp(pattern.source, flags);
  const found: TextMatch[] = [];

  let match = scanner.exec(text);
  while (match !== null) {
    if (match[0].length === 0) {
      scanner.lastIndex += 1;
    } else {
      found.push({
        start: match.index,
        end: match.index + match[0].length,
        text: match[0],
        groups: [...match],
      });
    }
    match = scanner.exec(text);
  }

  return found;
}

/**
 * A working copy of the customer's sentence.
 *
 * Everything the parser understands is blanked out, so a later pass cannot
 * read the same words twice. Blanking keeps the string the same length, which
 * means every span still lines up with the original sentence.
 */
class Scanner {
  private readonly original: string;
  private working: string;

  constructor(text: string) {
    this.original = text;
    this.working = text;
  }

  /** The sentence as it was given. */
  get source(): string {
    return this.original;
  }

  /** The sentence with everything understood so far blanked out. */
  get remaining(): string {
    return this.working;
  }

  /**
   * Blank out a span.
   *
   * The replacement is spaces rather than an empty string so that word
   * boundaries in the remaining text stay where the customer put them.
   */
  private blank(start: number, end: number): void {
    this.working =
      this.working.slice(0, start) + ' '.repeat(Math.max(0, end - start)) + this.working.slice(end);
  }

  /**
   * Blank out a span of the working text.
   *
   * Used by the place matcher, which works out which spans to keep before it
   * knows which of them overlap.
   */
  blankRange(start: number, end: number): void {
    this.blank(start, end);
  }

  /**
   * Take every match of a pattern out of the working text.
   *
   * Returns the matched text so the caller can read what was said.
   */
  take(pattern: RegExp): string[] {
    const found = findAll(this.working, pattern);
    for (const match of found) {
      this.blank(match.start, match.end);
    }
    return found.map((match) => match.text);
  }
}

/**
 * Escape a literal for use inside a regular expression.
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a pattern that finds a phrase as whole words.
 *
 * The lookarounds rather than `\b` so that a place called "Ntinda" does not
 * match inside "Ntinda's" — which is a different word — but does match
 * "Ntinda," and "in Ntinda".
 */
function phrasePattern(phrase: string): RegExp {
  const escaped = escapeRegExp(phrase);
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu');
}

/* -------------------------------------------------------------------------- */
/* Amounts                                                                     */
/* -------------------------------------------------------------------------- */

/** A figure the customer named, with its position in the sentence. */
interface AmountMatch {
  amount: number;
  start: number;
  end: number;
  text: string;
}

/**
 * Read the figures in a sentence.
 *
 * The order of the alternatives matters: "1.5 million" has to be read before
 * the bare "1.5", and "800,000" before "800".
 */
function readAmounts(text: string): AmountMatch[] {
  const amounts: AmountMatch[] = [];
  const taken: Array<{ start: number; end: number }> = [];

  const isTaken = (start: number, end: number): boolean =>
    taken.some((span) => start < span.end && end > span.start);

  const record = (amount: number, start: number, end: number): void => {
    if (!Number.isFinite(amount) || amount <= 0) return;
    taken.push({ start, end });
    amounts.push({ amount, start, end, text: text.slice(start, end) });
  };

  // "a and a half million" and "half a million" have no digits to anchor on.
  for (const match of findAll(text, /\b(?:a|one)\s+and\s+a\s+half\s+million\b/giu)) {
    record(1_500_000, match.start, match.end);
  }
  for (const match of findAll(text, /\bhalf\s+a\s+million\b/giu)) {
    record(500_000, match.start, match.end);
  }
  for (const match of findAll(text, /\b(?:a|one)\s+million\b/giu)) {
    record(1_000_000, match.start, match.end);
  }

  // "8 hundred thousand" and friends.
  for (const match of findAll(text, /\b(\d+(?:\.\d+)?)\s*hundred\s+thousand\b/giu)) {
    const value = Number(match.groups[1]);
    if (Number.isFinite(value)) record(value * 100_000, match.start, match.end);
  }

  // A number with a magnitude: "1.5m", "800k", "2 million".
  for (const match of findAll(text, /\b(\d+(?:\.\d+)?)\s*(thousand|million|billion|k|m|b)\b/giu)) {
    if (isTaken(match.start, match.end)) continue;
    const value = Number(match.groups[1]);
    const magnitude = MAGNITUDES[match.groups[2]?.toLowerCase() ?? ''];
    if (!Number.isFinite(value) || magnitude === undefined) continue;
    record(value * magnitude, match.start, match.end);
  }

  // A grouped number: "800,000".
  for (const match of findAll(text, /\b\d{1,3}(?:,\d{3})+(?:\.\d+)?\b/gu)) {
    if (isTaken(match.start, match.end)) continue;
    const value = Number(match.text.replace(/,/g, ''));
    if (!Number.isFinite(value)) continue;
    record(value, match.start, match.end);
  }

  // A plain number: "800000".
  for (const match of findAll(text, /\b\d+(?:\.\d+)?\b/gu)) {
    if (isTaken(match.start, match.end)) continue;
    const value = Number(match.text);
    if (!Number.isFinite(value)) continue;
    record(value, match.start, match.end);
  }

  return amounts.sort((a, b) => a.start - b.start);
}

/** The bound a figure was given under, and the words that carried it. */
interface BoundReading {
  bound: 'max' | 'min' | 'exact';
  /** The words that carried the bound, so they can be blanked out. */
  phrase?: string;
  /** Whether the customer said "around" rather than naming a hard edge. */
  approximate?: boolean;
}

/**
 * Work out whether a figure was a ceiling, a floor or an exact amount.
 *
 * The words just before the figure decide it, and only the last few words
 * count — "I want something from the main road below 800,000" is a ceiling,
 * not a floor, even though "from" appears in the same breath.
 *
 * "Below 800,000" is a ceiling; "over 800,000" is a floor; a bare figure is
 * read as a ceiling, because a budget is what a customer can spend.
 */
function readBound(text: string, amountStart: number): BoundReading {
  const window = text.slice(0, amountStart);
  const words = window.split(/\s+/).filter((word) => word.length > 0);
  const tail = words.slice(-BOUND_LOOKBACK_WORDS).join(' ');

  const contains = (phrase: string): boolean =>
    new RegExp(`(?:^|[^\\p{L}])${escapeRegExp(phrase)}(?:[^\\p{L}]|$)`, 'u').test(tail);

  for (const word of EXACT_BOUND_WORDS) {
    if (contains(word)) return { bound: 'exact', phrase: word };
  }
  for (const word of APPROXIMATE_BOUND_WORDS) {
    if (contains(word)) return { bound: 'max', phrase: word, approximate: true };
  }
  for (const word of MAX_BOUND_WORDS) {
    if (contains(word)) return { bound: 'max', phrase: word };
  }
  for (const word of MIN_BOUND_WORDS) {
    if (contains(word)) return { bound: 'min', phrase: word };
  }

  return { bound: 'max' };
}

/**
 * Did the customer separate two figures to make a range?
 *
 * "between 500,000 and 800,000" and "from 500,000 to 800,000" both mean the
 * second figure is the ceiling. Looking at the words between the two
 * figures is more reliable than reading the bound of the second figure, which
 * still carries the words that introduced the range.
 */
function isRangeSeparator(text: string, firstEnd: number, secondStart: number): boolean {
  const between = text.slice(firstEnd, secondStart);
  return /(?:^|\s)(?:and|to|[-–—])(?:\s|$)/iu.test(between);
}

/* -------------------------------------------------------------------------- */
/* Location                                                                    */
/* -------------------------------------------------------------------------- */

/** The kinds of place the platform knows about. */
type PlaceKind = 'district' | 'city' | 'area';

/** A place the customer named. */
interface PlaceMatch {
  value: string;
  kind: PlaceKind;
  start: number;
  end: number;
}

/**
 * Find the places the customer named.
 *
 * Every candidate is matched against the sentence and the longest wins, so a
 * neighbourhood called "Kampala Central" is not swallowed by the district
 * called "Kampala". Overlapping candidates are dropped, which keeps one
 * place from being claimed twice.
 */
function findPlaces(
  scanner: Scanner,
  candidates: ReadonlyArray<{ value: string; kind: PlaceKind }>,
): PlaceMatch[] {
  const usable = candidates
    .filter((candidate) => candidate.value.trim().length >= 3)
    .sort((a, b) => b.value.length - a.value.length);

  const proposals: Array<PlaceMatch & { span: number }> = [];

  for (const candidate of usable) {
    const trimmed = candidate.value.trim();
    const matches = findAll(scanner.remaining, phrasePattern(trimmed));
    for (const match of matches) {
      proposals.push({
        value: trimmed,
        kind: candidate.kind,
        start: match.start,
        end: match.end,
        span: match.end - match.start,
      });
    }
  }

  proposals.sort((a, b) => b.span - a.span || a.start - b.start);

  const accepted: PlaceMatch[] = [];
  for (const proposal of proposals) {
    const overlaps = accepted.some(
      (kept) => proposal.start < kept.end && proposal.end > kept.start,
    );
    if (overlaps) continue;
    accepted.push(proposal);
  }

  // Blank out every accepted place so the leftover text cannot repeat it.
  for (const place of accepted) {
    scanner.blankRange(place.start, place.end);
  }

  return accepted.sort((a, b) => a.start - b.start);
}

/* -------------------------------------------------------------------------- */
/* The parser                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * Read a customer's sentence as a property search.
 *
 * @param query - What the customer typed.
 * @param vocabulary - The places and types that actually exist.
 */
export function parseSearchIntent(query: string, vocabulary: SearchVocabulary = {}): SearchIntent {
  const source = query.trim();
  const scanner = new Scanner(source.toLowerCase());

  const summary: string[] = [];
  const clarifications: Clarification[] = [];
  const unmatched: string[] = [];

  const districts = vocabulary.districts ?? DISTRICTS;
  const propertyTypes = vocabulary.propertyTypes;

  /* --- Rooms ------------------------------------------------------------ */

  let bedrooms: number | undefined;
  let bathrooms: number | undefined;

  const numberOrWord = `(\\d+|${Object.keys(NUMBER_WORDS).join('|')})`;
  const bedroomPattern = new RegExp(
    `\\b${numberOrWord}\\s*-?\\s*(?:bed\\s?rooms?|bedrm|beds?|bhk)\\b`,
    'giu',
  );
  for (const match of findAll(scanner.remaining, bedroomPattern)) {
    if (bedrooms !== undefined) break;
    const digits = readCount(match.groups[1]);
    if (digits === undefined) continue;
    bedrooms = digits;
    scanner.take(bedroomPattern);
  }

  // "bedrooms: 3" — the number comes after the word.
  const bedroomAfterPattern = /\b(?:bed\s?rooms?|bedrm|beds?)\s*[:=-]\s*(\d+)/giu;
  for (const match of findAll(scanner.remaining, bedroomAfterPattern)) {
    if (bedrooms !== undefined) break;
    bedrooms = Number(match.groups[1]);
    scanner.take(bedroomAfterPattern);
  }

  const bathroomPattern = new RegExp(
    `\\b(?:(\\d+)|(${Object.keys(NUMBER_WORDS).slice(0, 5).join('|')}))\\s*-?\\s*(?:bath\\s?rooms?|baths?)\\b`,
    'giu',
  );
  for (const match of findAll(scanner.remaining, bathroomPattern)) {
    if (bathrooms !== undefined) break;
    const digits = readCount(match.groups[1] ?? match.groups[2]);
    if (digits === undefined) continue;
    bathrooms = digits;
    scanner.take(bathroomPattern);
  }

  if (bedrooms !== undefined) {
    summary.push(
      bedrooms === 1 ? 'One bedroom or more' : `${capitalise(wordFor(bedrooms))} bedrooms or more`,
    );
  }
  if (bathrooms !== undefined) {
    summary.push(
      bathrooms === 1
        ? 'One bathroom or more'
        : `${capitalise(wordFor(bathrooms))} bathrooms or more`,
    );
  }

  /* --- Property type ---------------------------------------------------- */

  let propertyType: string | undefined;
  for (const [phrase, value] of PROPERTY_TYPE_PHRASES) {
    if (propertyType !== undefined) break;
    const matches = findAll(scanner.remaining, phrasePattern(phrase));
    if (!matches.length) continue;
    // A type the platform does not have is not a filter the search can run.
    if (propertyTypes && !propertyTypes.includes(value)) continue;
    propertyType = value;
    scanner.take(phrasePattern(phrase));
  }
  if (propertyType !== undefined) {
    const words = propertyType.replace(/-/g, ' ');
    summary.push(`${article(words)} ${words}`);
  }

  /* --- Transaction ------------------------------------------------------ */

  let transactionType: TransactionTypeFilter | undefined;
  for (const [phrase, value] of TRANSACTION_PHRASES) {
    if (transactionType !== undefined) break;
    const matches = findAll(scanner.remaining, phrasePattern(phrase));
    if (!matches.length) continue;
    transactionType = value;
    scanner.take(phrasePattern(phrase));
  }

  /* --- Payment period --------------------------------------------------- */

  let paymentPeriod: PaymentPeriod | undefined;
  let periodSpan: { start: number; end: number } | undefined;
  for (const [phrase, value] of PERIOD_PHRASES) {
    if (paymentPeriod !== undefined) break;
    const matches = findAll(scanner.remaining, phrasePattern(phrase));
    if (!matches.length) continue;
    paymentPeriod = value;
    const first = matches[0];
    if (first) periodSpan = { start: first.start, end: first.end };
    scanner.take(phrasePattern(phrase));
    break;
  }

  // A figure quoted per month, per quarter or per year can only be a rent.
  if (paymentPeriod !== undefined && transactionType === undefined) {
    transactionType = 'rent';
  }
  if (transactionType !== undefined) {
    summary.push(
      transactionType === 'sale'
        ? 'For sale'
        : transactionType === 'rent'
          ? 'To rent'
          : transactionType === 'lease'
            ? 'To lease'
            : 'For sale or to rent',
    );
  }

  /* --- Amenities, furnishing, flags ------------------------------------- */

  const amenities: string[] = [];
  for (const [phrase, value] of AMENITY_PHRASES) {
    const matches = findAll(scanner.remaining, phrasePattern(phrase));
    if (!matches.length) continue;
    if (!amenities.includes(value)) amenities.push(value);
    scanner.take(phrasePattern(phrase));
  }
  if (amenities.length) {
    summary.push(`With ${amenities.map((amenity) => amenity.replace(/-/g, ' ')).join(', ')}`);
  }

  let furnishing: string | undefined;
  for (const [phrase, value] of FURNISHING_PHRASES) {
    if (furnishing !== undefined) break;
    const matches = findAll(scanner.remaining, phrasePattern(phrase));
    if (!matches.length) continue;
    furnishing = value;
    scanner.take(phrasePattern(phrase));
  }
  if (furnishing !== undefined) {
    summary.push(furnishing.replace(/-/g, ' '));
  }

  const availableNow =
    scanner.take(
      /\b(?:available\s+now|immediately\s+available|ready\s+now|ready\s+for\s+occupation|vacant)\b/giu,
    ).length > 0;
  if (availableNow) summary.push('Available now');

  const verifiedOnly = scanner.take(/\bverified\b/giu).length > 0;
  if (verifiedOnly) summary.push('Verified listings only');

  /* --- Numbers that are not budgets ------------------------------------- */

  // Reference and contact numbers must never be read as money.
  scanner.take(/\b(?:plot|house|property|unit|shop|room)\s*(?:no\.?|number|#)\s*[a-z0-9-]+/giu);
  scanner.take(/(?:\+?256|0)\s?7\d{2}\s?\d{3}\s?\d{3}/gu);
  scanner.take(/\b07\d{9}\b/gu);
  scanner.take(
    /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/giu,
  );
  scanner.take(
    /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:st|nd|rd|th)?\b/giu,
  );
  scanner.take(/\b\d{1,2}[:.]\d{2}\s*(?:am|pm)?\b/giu);

  /* --- Currency --------------------------------------------------------- */

  // Currency words are blanked out so that "UGX" does not end up as a search
  // keyword, and remembered so the figure can be read in the right currency.
  const currencyTokens: Array<{ currency: Currency; start: number; end: number }> = [];
  for (const [pattern, currency] of CURRENCY_TOKENS) {
    for (const match of findAll(scanner.remaining, pattern)) {
      currencyTokens.push({ currency, start: match.start, end: match.end });
    }
  }
  for (const token of currencyTokens) {
    scanner.blankRange(token.start, token.end);
  }

  /* --- Budget ----------------------------------------------------------- */

  const amounts = readAmounts(scanner.remaining);
  let budget: PropertyBudget | undefined;
  let periodIsBudgetUnit = false;

  if (amounts.length > 0) {
    const first = amounts[0];
    const second = amounts[1];
    const currency = pickCurrency(currencyTokens, first ? first.start : 0);
    const minimum = currency === 'UGX' ? MINIMUM_PLAUSIBLE_UGX : MINIMUM_PLAUSIBLE_FOREIGN;

    if (first && first.amount >= minimum) {
      const firstBound = readBound(scanner.remaining, first.start);
      let amount = first.amount;
      let bound = firstBound.bound;
      const approximate = firstBound.approximate ?? false;
      let floor: number | undefined;

      // "between 500,000 and 800,000" gives two figures; the second is the
      // ceiling and the first is the floor.
      if (second && second.amount >= minimum) {
        const separated = isRangeSeparator(scanner.remaining, first.end, second.start);
        if (firstBound.bound === 'min' && separated) {
          amount = second.amount;
          bound = 'max';
          floor = first.amount;
        }
      }

      budget = { amount, currency, bound };
      if (floor !== undefined) budget = { ...budget, floor };

      // A period said next to the figure is the unit the figure was quoted
      // in; a period said on its own is the payment arrangement the customer
      // wants. "UGX 800,000 per month" is a budget; "I want to pay quarterly"
      // is a preference.
      if (paymentPeriod && periodSpan) {
        const nearFigure =
          Math.abs(periodSpan.end - first.start) <= 30 ||
          Math.abs(periodSpan.start - first.end) <= 30;
        if (nearFigure) {
          budget = { ...budget, period: paymentPeriod };
          periodIsBudgetUnit = true;
        }
      }

      if (approximate) {
        summary.push('Read as an approximate figure.');
      }

      // Blank out the bound words and every figure, so none of them end up as
      // a search keyword.
      if (firstBound.phrase) {
        scanner.take(phrasePattern(firstBound.phrase));
      }
      for (const found of amounts) {
        scanner.take(phrasePattern(found.text));
      }
    } else {
      unmatched.push(...amounts.map((found) => found.text));
      for (const found of amounts) {
        scanner.take(phrasePattern(found.text));
      }
    }
  }

  if (budget) {
    const boundText =
      budget.bound === 'max' ? 'Up to' : budget.bound === 'min' ? 'From' : 'Exactly';
    const periodText = budget.period ? ` per ${PERIOD_LABELS[budget.period]}` : '';
    if (budget.floor !== undefined && budget.bound === 'max') {
      summary.push(
        `From ${budget.currency} ${budget.floor.toLocaleString('en-UG')} to ${budget.amount.toLocaleString('en-UG')}${periodText}`,
      );
    } else {
      summary.push(
        `${boundText} ${budget.currency} ${budget.amount.toLocaleString('en-UG')}${periodText}`,
      );
    }

    if (budget.currency !== 'UGX') {
      clarifications.push({
        question: 'Do you have a budget in Ugandan shillings? Every listing is priced in UGX.',
        reason: `You gave ${budget.currency}, and the platform does not convert between currencies.`,
        blocking: false,
      });
    } else if (budget.period) {
      const monthly = Math.round(budget.amount / PAYMENT_PERIOD_MONTHS[budget.period]);
      if (Math.abs(monthly - budget.amount) > 1) {
        summary.push(`That is about ${monthly.toLocaleString('en-UG')} a month.`);
      }
    } else if (transactionType === 'sale') {
      summary.push('Read as the sale price.');
    } else {
      summary.push(
        `Read as ${budget.amount.toLocaleString('en-UG')} a month, which is how rents are quoted here, or as the sale price if you are buying.`,
      );
    }
  }

  /* --- Location --------------------------------------------------------- */

  const placeCandidates: Array<{ value: string; kind: PlaceKind }> = [
    ...districts.map((value) => ({ value, kind: 'district' as PlaceKind })),
    ...(vocabulary.cities ?? []).map((value) => ({ value, kind: 'city' as PlaceKind })),
    ...(vocabulary.areas ?? []).map((value) => ({ value, kind: 'area' as PlaceKind })),
  ];
  const places = findPlaces(scanner, placeCandidates);

  const district = places.find((place) => place.kind === 'district')?.value;
  const area = places.find((place) => place.kind === 'area')?.value;
  const city = places.find((place) => place.kind === 'city')?.value;

  // A district already covers the listings inside it. Adding a city or an area
  // that names the same place would demand a listing carry both, which would
  // hide the very listings the customer is asking for.
  const resolvedCity =
    city !== undefined && district === undefined && area === undefined ? city : undefined;

  // An area that names its district, such as "Kampala Central", tells us the
  // district as well.
  let resolvedDistrict = district;
  if (!resolvedDistrict && area) {
    const embedded = districts.find((name) =>
      new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(name)}(?:[^\\p{L}\\p{N}]|$)`, 'iu').test(
        area,
      ),
    );
    if (embedded) resolvedDistrict = embedded;
  }

  const resolvedArea =
    area !== undefined && samePlace(area, resolvedDistrict ?? '') ? undefined : area;

  const locationParts: string[] = [];
  if (resolvedArea) locationParts.push(resolvedArea);
  if (resolvedCity) locationParts.push(resolvedCity);
  if (resolvedDistrict) locationParts.push(resolvedDistrict);
  if (locationParts.length > 0) {
    summary.push(`In ${locationParts.join(', ')}`);
  } else {
    clarifications.push({
      question: 'Which area or district would you like to look in?',
      reason: 'The search is running across the whole platform until you narrow it down.',
      blocking: false,
    });
  }

  /* --- Leftover words --------------------------------------------------- */

  const leftovers = scanner.remaining
    .split(/\s+/)
    .map((word) => word.replace(/[^a-z0-9-]/g, ''))
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word) && !/^\d+$/.test(word))
    .slice(0, 6);

  /*
   * The free-text search is a literal substring test, so two leftover words
   * would demand a listing that contains both of them next to each other —
   * which is almost never what the customer meant, and would hide real
   * matches. Only a single word is used as a filter; the rest are reported
   * back so the customer can see they were read but not acted on.
   */
  const keywords = leftovers.length === 1 ? leftovers[0] : undefined;
  const unusedWords = leftovers.length > 1 ? leftovers : undefined;

  if (unusedWords) {
    summary.push(
      `I did not use the words ${unusedWords.map((word) => `"${word}"`).join(', ')} to narrow the search.`,
    );
  }

  /* --- Assemble --------------------------------------------------------- */

  const filters: PropertyFilters = {};
  if (resolvedDistrict) filters.district = resolvedDistrict;
  if (resolvedArea) filters.area = resolvedArea;
  if (resolvedCity) filters.city = resolvedCity;
  if (propertyType) filters.propertyType = propertyType;
  if (transactionType) filters.transactionType = transactionType;
  if (bedrooms !== undefined) filters.bedrooms = bedrooms;
  if (bathrooms !== undefined) filters.bathrooms = bathrooms;
  if (amenities.length > 0) filters.amenities = amenities;
  if (furnishing) filters.furnishing = furnishing as PropertyFilters['furnishing'];
  if (availableNow) filters.availableNow = true;
  if (verifiedOnly) filters.verifiedOnly = true;
  if (paymentPeriod && !periodIsBudgetUnit) filters.paymentPeriod = paymentPeriod;
  if (budget && budget.currency === 'UGX') filters.budget = budget;
  if (keywords) filters.search = keywords;

  const interpretation: SearchInterpretation = {};
  if (resolvedDistrict) interpretation.district = resolvedDistrict;
  if (resolvedArea) interpretation.area = resolvedArea;
  if (resolvedCity) interpretation.city = resolvedCity;
  if (locationParts.length > 0) interpretation.location = locationParts.join(', ');
  if (budget) interpretation.budget = budget;
  if (propertyType) interpretation.propertyType = propertyType;
  if (bedrooms !== undefined) interpretation.bedrooms = bedrooms;
  if (bathrooms !== undefined) interpretation.bathrooms = bathrooms;
  if (transactionType) interpretation.transactionType = transactionType;
  if (amenities.length > 0) interpretation.amenities = amenities;
  if (furnishing) interpretation.furnishing = furnishing;
  if (paymentPeriod) interpretation.paymentPeriod = paymentPeriod;
  if (availableNow) interpretation.availableNow = true;
  if (verifiedOnly) interpretation.verifiedOnly = true;
  if (keywords || unusedWords) interpretation.keywords = leftovers;
  if (unusedWords) interpretation.unusedWords = unusedWords;

  const isEmpty =
    budget === undefined &&
    bedrooms === undefined &&
    bathrooms === undefined &&
    propertyType === undefined &&
    transactionType === undefined &&
    !resolvedDistrict &&
    !resolvedArea &&
    !resolvedCity &&
    amenities.length === 0 &&
    furnishing === undefined &&
    !availableNow &&
    !verifiedOnly &&
    keywords === undefined;

  if (isEmpty) {
    clarifications.unshift({
      question: 'What are you looking for — a place to rent, or a place to buy?',
      reason: 'The sentence did not name a location, a budget or a type of property.',
      blocking: true,
    });
  } else if (budget && transactionType === undefined && budget.amount >= 50_000_000) {
    clarifications.push({
      question: 'Are you looking to rent, or are you looking to buy?',
      reason: 'The figure looks like a sale price, but it could be an annual rent.',
      blocking: false,
    });
  }

  return {
    filters,
    interpretation,
    summary,
    clarifications,
    unmatched,
    isEmpty,
  };
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Choose the currency a figure was quoted in.
 *
 * The token nearest before the figure wins, because "UGX 800,000 or $500"
 * holds two currencies and only one of them is the budget.
 */
function pickCurrency(
  tokens: ReadonlyArray<{ currency: Currency; start: number; end: number }>,
  amountStart: number,
): Currency {
  let best: { currency: Currency; distance: number } | undefined;

  for (const token of tokens) {
    const distance = amountStart - token.end;
    if (distance < -4 || distance > 40) continue;
    if (!best || distance < best.distance) {
      best = { currency: token.currency, distance };
    }
  }

  if (best) return best.currency;
  return tokens[0]?.currency ?? 'UGX';
}

/** Do two place names refer to the same place? */
function samePlace(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Capitalise the first letter of a word. */
function capitalise(value: string): string {
  return value.length > 0 ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/**
 * The English word for a small number, used when writing a summary line.
 *
 * Anything above ten is written as a digit, which reads better in a sentence
 * than "eleven bedrooms".
 */
function wordFor(value: number): string {
  const words: Readonly<Record<string, string>> = {
    '1': 'one',
    '2': 'two',
    '3': 'three',
    '4': 'four',
    '5': 'five',
    '6': 'six',
    '7': 'seven',
    '8': 'eight',
    '9': 'nine',
    '10': 'ten',
  };
  return words[String(value)] ?? String(value);
}
