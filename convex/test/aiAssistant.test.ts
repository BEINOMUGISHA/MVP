/**
 * The assistant's own rules.
 *
 * Every test here runs against records that look like the ones the platform
 * actually holds — a listing with the price the agency typed, a customer with
 * the budget they gave — because a rule that only works against made-up
 * shapes is not a rule that works.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  buildGrounding,
  checkBudget,
  composeLeadQualification,
  composePropertyDescription,
  composeSearchAnswer,
  composeSupportAnswer,
  estimateCostUsd,
  filterProperties,
  parseAnalyticsIntent,
  parseSearchIntent,
  qualifyLead,
  suggestFollowUps,
  verifyGroundedText,
} from '@webinfo-net/business-logic';
import type { CustomerRecord, Inquiry, Property } from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* The records the tests run against                                            */
/* -------------------------------------------------------------------------- */

/**
 * A listing of the kind the platform holds.
 *
 * The defaults are a two-bedroom apartment in Ntinda, Kampala, let at
 * 800,000 a month — the listing the platform's own examples talk about.
 */
function makeProperty(overrides: Partial<Property> = {}): Property {
  return {
    _id: 'property-1',
    _creationTime: 1,
    agencyId: 'agency-1',
    agentId: 'agent-1',
    slug: 'two-bedroom-apartment-in-ntinda',
    reference: 'WIN-KLA-00001',
    description: 'A two-bedroom apartment in Ntinda with parking.',
    title: 'Two-bedroom apartment in Ntinda',
    propertyType: 'apartment',
    transactionType: 'rent',
    status: 'published',
    rentAmount: 800_000,
    currency: 'UGX',
    paymentPeriod: 'monthly',
    negotiability: 'negotiable',
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 90,
    parkingSpaces: 1,
    furnishing: 'semi-furnished',
    district: 'Kampala',
    city: 'Kampala',
    area: 'Ntinda',
    availabilityStatus: 'available-now',
    amenities: ['parking', 'borehole'],
    imageUrls: [],
    videoUrls: [],
    viewCount: 0,
    inquiryCount: 0,
    favoriteCount: 0,
    isFeatured: false,
    isVerified: true,
    verificationStatus: 'verified',
    isArchived: false,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

/** The places the vocabulary the parser is given. */
const VOCABULARY = {
  areas: ['Ntinda', 'Kansanga', 'Kololo', 'Nakasero'],
  cities: ['Kampala', 'Entebbe', 'Jinja', 'Mbarara'],
};

/* -------------------------------------------------------------------------- */
/* Reading a sentence                                                          */
/* -------------------------------------------------------------------------- */

describe('reading what a customer wrote', () => {
  test('it reads the place, the rooms and the budget from one sentence', () => {
    const intent = parseSearchIntent(
      'I need a two-bedroom apartment in Ntinda below UGX 800,000.',
      VOCABULARY,
    );

    assert.equal(intent.filters.area, 'Ntinda');
    assert.equal(intent.filters.propertyType, 'apartment');
    assert.equal(intent.filters.bedrooms, 2);
    assert.deepEqual(intent.filters.budget, {
      amount: 800_000,
      currency: 'UGX',
      bound: 'max',
    });
    assert.equal(intent.isEmpty, false);
  });

  test('it reads a budget written the way people write it', () => {
    const cases: Array<[string, number]> = [
      ['below 800,000', 800_000],
      ['below 800k', 800_000],
      ['under 1.5 million', 1_500_000],
      ['not more than 800 thousand', 800_000],
      ['no more than 2m', 2_000_000],
      ['up to 900000', 900_000],
    ];

    for (const [phrase, amount] of cases) {
      const intent = parseSearchIntent(`a house in Kampala ${phrase}`, VOCABULARY);
      assert.equal(intent.filters.budget?.amount, amount, `failed on "${phrase}"`);
      assert.equal(intent.filters.budget?.bound, 'max', `failed on "${phrase}"`);
    }
  });

  test('it reads a range as both ends', () => {
    const intent = parseSearchIntent(
      'land for sale in Mbarara between 100 million and 200 million',
      VOCABULARY,
    );

    assert.equal(intent.filters.budget?.amount, 200_000_000);
    assert.equal(intent.filters.budget?.floor, 100_000_000);
    assert.equal(intent.filters.transactionType, 'sale');
    assert.equal(intent.filters.district, 'Mbarara');
  });

  test('it tells a rent apart from a sale', () => {
    assert.equal(
      parseSearchIntent('3 bedroom house for rent in Kampala', VOCABULARY).filters.transactionType,
      'rent',
    );
    assert.equal(
      parseSearchIntent('3 bedroom house for sale in Kampala', VOCABULARY).filters.transactionType,
      'sale',
    );
    assert.equal(
      parseSearchIntent('3 bedroom house to buy in Kampala', VOCABULARY).filters.transactionType,
      'sale',
    );
  });

  test('it treats a figure quoted per month as a rent', () => {
    const intent = parseSearchIntent('a 2 BHK in Kololo at 1.5 million per month', VOCABULARY);

    assert.equal(intent.filters.bedrooms, 2);
    assert.equal(intent.filters.area, 'Kololo');
    assert.equal(intent.filters.transactionType, 'rent');
    assert.equal(intent.filters.budget?.amount, 1_500_000);
    assert.equal(intent.filters.budget?.period, 'monthly');
  });

  test('it reads the amenities and the furnishing', () => {
    const intent = parseSearchIntent(
      'two bedroom apartment with parking and borehole, fully furnished, in Ntinda',
      VOCABULARY,
    );

    assert.deepEqual(intent.filters.amenities?.sort(), ['borehole', 'parking']);
    assert.equal(intent.filters.furnishing, 'furnished');
  });

  test('it reads verified and available now', () => {
    const intent = parseSearchIntent('verified 2 bedroom in Kampala available now', VOCABULARY);

    assert.equal(intent.filters.verifiedOnly, true);
    assert.equal(intent.filters.availableNow, true);
  });

  test('it never invents a place that is not in the vocabulary', () => {
    const intent = parseSearchIntent('a house in Nakatomi', VOCABULARY);

    assert.equal(intent.filters.area, undefined);
    assert.equal(intent.filters.district, undefined);
    assert.ok(
      intent.clarifications.some((clarification) => clarification.question.includes('area')),
      'the customer should be asked where to look',
    );
  });

  test('it does not read a plot number as a budget', () => {
    const intent = parseSearchIntent('a plot in Wakiso, plot number 25', VOCABULARY);

    assert.equal(intent.filters.budget, undefined);
    assert.ok(intent.unmatched.includes('25'));
  });

  test('it does not read a phone number as a budget', () => {
    const intent = parseSearchIntent('call me on 0755123456 about a house in Kampala', VOCABULARY);

    assert.equal(intent.filters.budget, undefined);
  });

  test('it leaves the words it understood out of the free-text search', () => {
    const intent = parseSearchIntent(
      'I need a two-bedroom apartment in Ntinda below UGX 800,000',
      VOCABULARY,
    );

    assert.equal(intent.filters.search, undefined);
  });

  test('it does not turn several unused words into one impossible phrase', () => {
    const intent = parseSearchIntent('I want a spacious bright apartment in Ntinda', VOCABULARY);

    assert.equal(
      intent.filters.search,
      undefined,
      'a literal two-word search would demand the words side by side',
    );
  });

  test('it reports the words it did not use', () => {
    const intent = parseSearchIntent('I want a spacious bright apartment in Ntinda', VOCABULARY);

    assert.ok(
      intent.summary.some((line) => line.includes('spacious') && line.includes('bright')),
      'the customer should be told which words were ignored',
    );
  });

  test('it names the unused words where the screen can show them', () => {
    const intent = parseSearchIntent('I want a spacious bright apartment in Ntinda', VOCABULARY);

    assert.deepEqual(intent.interpretation.unusedWords, ['spacious', 'bright']);
  });

  test('it names no unused words when there was only one', () => {
    const intent = parseSearchIntent('I need a two-bedroom apartment in Ntinda, cosy', VOCABULARY);

    assert.equal(intent.interpretation.unusedWords, undefined);
  });

  test('it uses a single unused word as the free-text search', () => {
    const intent = parseSearchIntent('I need a two-bedroom apartment in Ntinda, cosy', VOCABULARY);

    assert.equal(intent.filters.search, 'cosy');
  });

  test('it says when the budget is in a currency it cannot compare', () => {
    const intent = parseSearchIntent('a house in Kampala below $500', VOCABULARY);

    assert.equal(intent.filters.budget, undefined);
    assert.ok(
      intent.clarifications.some((clarification) => clarification.reason.includes('USD')),
      'the customer should be told the listings are in UGX',
    );
  });

  test('it says what it read, so the customer can check it', () => {
    const intent = parseSearchIntent(
      'I need a two-bedroom apartment in Ntinda below UGX 800,000.',
      VOCABULARY,
    );

    assert.ok(intent.summary.some((line) => line.includes('Ntinda')));
    assert.ok(intent.summary.some((line) => line.includes('800,000')));
    assert.ok(intent.summary.some((line) => /bedroom/i.test(line)));
  });
});

/* -------------------------------------------------------------------------- */
/* Matching the records                                                        */
/* -------------------------------------------------------------------------- */

describe('matching the listings', () => {
  const records: Property[] = [
    makeProperty({ _id: 'a', rentAmount: 800_000, paymentPeriod: 'monthly' }),
    makeProperty({
      _id: 'b',
      rentAmount: 9_600_000,
      paymentPeriod: 'annual',
      bedrooms: 3,
    }),
    makeProperty({ _id: 'c', rentAmount: 1_500_000, paymentPeriod: 'monthly' }),
    makeProperty({
      _id: 'd',
      propertyType: 'land',
      transactionType: 'sale',
      price: 500_000_000,
      rentAmount: undefined,
      bedrooms: 0,
      bathrooms: 0,
      sizeSqm: undefined,
    }),
  ];

  test('a budget of 800,000 a month matches a monthly rent of 800,000', () => {
    const intent = parseSearchIntent('two bedroom apartment in Ntinda below 800000', VOCABULARY);
    const matched = filterProperties(records, intent.filters);

    assert.ok(matched.some((record) => record._id === 'a'));
  });

  test('a budget of 800,000 a month matches a yearly rent of 9,600,000', () => {
    // The customer can afford 800,000 a month. The listing asks 9,600,000 a
    // year, which is the same money brought down to a month.
    const intent = parseSearchIntent('two bedroom apartment in Ntinda below 800000', VOCABULARY);
    const matched = filterProperties(records, intent.filters);

    assert.ok(
      matched.some((record) => record._id === 'b'),
      'a yearly quote within the monthly budget should match',
    );
  });

  test('a budget of 800,000 a month does not match a 1,500,000 monthly rent', () => {
    const intent = parseSearchIntent('two bedroom apartment in Ntinda below 800000', VOCABULARY);
    const matched = filterProperties(records, intent.filters);

    assert.equal(
      matched.some((record) => record._id === 'c'),
      false,
      'a listing above the budget must not match',
    );
  });

  test('a budget never matches a listing in another area', () => {
    const intent = parseSearchIntent('two bedroom apartment in Kansanga below 800000', VOCABULARY);
    const matched = filterProperties(records, intent.filters);

    assert.equal(matched.length, 0);
  });

  test('a sale budget is compared against the asking price', () => {
    const intent = parseSearchIntent('land for sale in Ntinda below 600 million', VOCABULARY);
    const matched = filterProperties(records, intent.filters);

    assert.ok(matched.some((record) => record._id === 'd'));
  });

  test('the answer it writes names the listings that matched', () => {
    const intent = parseSearchIntent('two bedroom apartment in Ntinda below 800000', VOCABULARY);
    const matched = filterProperties(records, intent.filters);
    const answer = composeSearchAnswer(intent, matched, matched.length);

    assert.ok(answer.text.includes('800,000'));
    assert.ok(answer.text.includes('Ntinda'));
  });

  test('when nothing matches it says so and says what to change', () => {
    const intent = parseSearchIntent('two bedroom apartment in Kansanga below 800000', VOCABULARY);
    const answer = composeSearchAnswer(intent, [], 0);

    assert.ok(/could not find/i.test(answer.text));
    assert.ok(answer.text.toLowerCase().includes('relax'));
  });
});

/* -------------------------------------------------------------------------- */
/* Never inventing                                                             */
/* -------------------------------------------------------------------------- */

describe('checking a written answer against the records', () => {
  const records = [makeProperty()];
  const grounding = buildGrounding(records, [800_000], {
    areas: VOCABULARY.areas,
    cities: VOCABULARY.cities,
  });

  test('it accepts an answer that states the real figures', () => {
    const verdict = verifyGroundedText(
      'The Ntinda apartment is UGX 800,000 a month for 2 bedrooms and 2 bathrooms.',
      grounding,
    );

    assert.equal(verdict.grounded, true, verdict.reason);
  });

  test('it rejects an answer that states a price no listing asks', () => {
    const verdict = verifyGroundedText('The Ntinda apartment is UGX 650,000 a month.', grounding);

    assert.equal(verdict.grounded, false);
    assert.deepEqual(verdict.unsupportedPrices, [650_000]);
  });

  test('it rejects an answer that states a room count no listing has', () => {
    const verdict = verifyGroundedText('It has 5 bedrooms.', grounding);

    assert.equal(verdict.grounded, false);
    assert.deepEqual(verdict.unsupportedRoomCounts, [5]);
  });

  test('it rejects an answer that names a place no listing sits in', () => {
    const verdict = verifyGroundedText('There is one in Kansanga at UGX 800,000.', grounding);

    assert.equal(verdict.grounded, false);
    assert.ok(verdict.unsupportedPlaces.includes('Kansanga'));
  });

  test("it allows the customer's own figure to be echoed back", () => {
    const verdict = verifyGroundedText(
      'You asked for UGX 800,000 and there is one Ntinda apartment at UGX 800,000.',
      grounding,
    );

    assert.equal(verdict.grounded, true, verdict.reason);
  });

  test('it allows an ordinary count of results', () => {
    const verdict = verifyGroundedText('I found 3 matching listings.', grounding);

    assert.equal(verdict.grounded, true, verdict.reason);
  });

  test('it accepts an answer that states the real availability', () => {
    const verdict = verifyGroundedText('It is available now.', grounding);

    assert.equal(verdict.grounded, true, verdict.reason);
  });

  test('it rejects an answer that calls a let-agreed place available', () => {
    const letAgreed = buildGrounding([makeProperty({ availabilityStatus: 'let-agreed' })], [], {
      areas: VOCABULARY.areas,
      cities: VOCABULARY.cities,
    });

    const verdict = verifyGroundedText('It is available now.', letAgreed);

    assert.equal(verdict.grounded, false);
    assert.ok(verdict.unsupportedAvailability.includes('available-now'));
  });

  test('it rejects an answer that calls an occupied place vacant', () => {
    const occupied = buildGrounding([makeProperty({ availabilityStatus: 'occupied' })], [], {
      areas: VOCABULARY.areas,
      cities: VOCABULARY.cities,
    });

    const verdict = verifyGroundedText('The unit is vacant and ready to move in.', occupied);

    assert.equal(verdict.grounded, false);
    assert.ok(verdict.unsupportedAvailability.includes('available-now'));
  });

  test('it accepts an answer that states the real occupied status', () => {
    const occupied = buildGrounding([makeProperty({ availabilityStatus: 'occupied' })], [], {
      areas: VOCABULARY.areas,
      cities: VOCABULARY.cities,
    });

    const verdict = verifyGroundedText('It is currently occupied.', occupied);

    assert.equal(verdict.grounded, true, verdict.reason);
  });

  test('it gives the same answer when it is asked twice', () => {
    const letAgreed = buildGrounding([makeProperty({ availabilityStatus: 'let-agreed' })], [], {
      areas: VOCABULARY.areas,
      cities: VOCABULARY.cities,
    });

    const first = verifyGroundedText('It is available now.', letAgreed);
    const second = verifyGroundedText('It is available now.', letAgreed);

    assert.deepEqual(second.unsupportedAvailability, first.unsupportedAvailability);
    assert.equal(second.grounded, first.grounded);
  });
});

/* -------------------------------------------------------------------------- */
/* Writing a description                                                       */
/* -------------------------------------------------------------------------- */

describe('writing a description', () => {
  test('it says what the record says and nothing else', () => {
    const record = makeProperty();
    const draft = composePropertyDescription(record);

    assert.ok(draft.text.includes('Ntinda'));
    assert.ok(draft.text.includes('800,000'));
    assert.ok(draft.text.includes('2 bedrooms'));
    assert.ok(draft.text.includes('parking'));
    assert.equal(
      /stunning|perfect|beautiful|ideal/i.test(draft.text),
      false,
      'a description must not add a selling point the record does not make',
    );
  });

  test('it gives the monthly figure for a yearly rent', () => {
    const draft = composePropertyDescription(
      makeProperty({ rentAmount: 9_600_000, paymentPeriod: 'annual' }),
    );

    assert.ok(draft.text.includes('800,000 a month'));
  });
});

/* -------------------------------------------------------------------------- */
/* Qualifying a lead                                                           */
/* -------------------------------------------------------------------------- */

describe('qualifying a lead', () => {
  const customer = {
    _id: 'customer-1',
    _creationTime: 1,
    agencyId: 'agency-1',
    userId: 'user-1',
    fullName: 'Beinomugisha Innocent',
    phone: '0772123456',
    email: 'someone@example.com',
    type: 'tenant',
    stage: 'new',
    budgetMin: 700_000,
    budgetMax: 900_000,
    preferredDistricts: ['Kampala'],
    preferredPropertyTypes: ['apartment'],
    requirements: 'Two bedrooms, parking.',
    source: 'website',
    createdAt: 1,
    updatedAt: 1,
  } as unknown as CustomerRecord;

  const inquiry = {
    _id: 'inquiry-1',
    _creationTime: 1,
    propertyId: 'property-1',
    agencyId: 'agency-1',
    agentId: 'agent-1',
    message: 'Is this still available?',
    contactPreference: 'phone',
    isRead: false,
    isResolved: false,
    createdAt: Date.now() - 2 * 24 * 60 * 60 * 1000,
    updatedAt: 1,
  } as unknown as Inquiry;

  test('a lead with a budget and an enquiry scores higher than one with nothing', () => {
    const strong = qualifyLead({
      customer,
      inquiries: [inquiry],
      viewings: [],
      publishedListings: 4,
      now: Date.now(),
    });

    const weak = qualifyLead({
      customer: {
        ...customer,
        budgetMin: undefined,
        budgetMax: undefined,
        phone: undefined,
      } as unknown as CustomerRecord,
      inquiries: [],
      viewings: [],
      publishedListings: 4,
      now: Date.now(),
    });

    assert.ok(strong.score > weak.score);
    assert.ok(strong.reasons.some((reason) => reason.includes('budget')));
    assert.ok(strong.gaps.length === 0, 'a complete lead has no gaps');
  });

  test('it says what is missing from a lead', () => {
    const qualification = qualifyLead({
      customer: { ...customer, budgetMin: undefined, budgetMax: undefined },
      inquiries: [],
      viewings: [],
      publishedListings: 0,
      now: Date.now(),
    });

    assert.ok(qualification.gaps.some((gap) => gap.includes('budget')));
    assert.ok(qualification.gaps.some((gap) => gap.includes('no published listings')));
  });

  test('it writes the qualification out', () => {
    const qualification = qualifyLead({
      customer,
      inquiries: [inquiry],
      viewings: [],
      publishedListings: 4,
      now: Date.now(),
    });

    const text = composeLeadQualification(qualification);

    assert.ok(text.includes('out of 100'));
    assert.ok(text.includes('What to do next'));
  });
});

/* -------------------------------------------------------------------------- */
/* Following up                                                                 */
/* -------------------------------------------------------------------------- */

describe('suggesting what to follow up', () => {
  test('it puts an unanswered enquiry above a renewal that is months away', () => {
    const now = Date.now();
    const suggestions = suggestFollowUps({
      viewingsAwaitingFeedback: [],
      openEnquiries: [
        {
          _id: 'inquiry-1',
          _creationTime: 1,
          propertyId: 'property-1',
          agencyId: 'agency-1',
          agentId: 'agent-1',
          message: 'Is this available?',
          contactPreference: 'phone',
          isRead: false,
          isResolved: false,
          createdAt: now - 3 * 24 * 60 * 60 * 1000,
          updatedAt: 1,
        } as unknown as Inquiry,
      ],
      rentDue: [],
      leasesEnding: [],
      unconfirmedPayments: [],
      subscriptionsRenewing: [
        { id: 'subscription-1', label: 'Growth plan', renewsAt: now + 20 * 24 * 60 * 60 * 1000 },
      ],
      now,
    });

    assert.equal(suggestions[0]?.kind, 'enquiry-response');
    assert.equal(suggestions[0]?.priority, 'high');
    assert.ok(suggestions.every((suggestion) => suggestion.requiresApproval));
  });

  test('it finds the lease that is running out', () => {
    const now = Date.now();
    const suggestions = suggestFollowUps({
      viewingsAwaitingFeedback: [],
      openEnquiries: [],
      rentDue: [],
      leasesEnding: [
        { id: 'lease-1', label: 'Ntinda apartment', endsAt: now + 10 * 24 * 60 * 60 * 1000 },
      ],
      unconfirmedPayments: [],
      subscriptionsRenewing: [],
      now,
    });

    assert.equal(suggestions[0]?.kind, 'lease-expiry');
    assert.equal(suggestions[0]?.priority, 'high');
  });
});

/* -------------------------------------------------------------------------- */
/* Questions about the numbers                                                  */
/* -------------------------------------------------------------------------- */

describe("reading a question about the agency's figures", () => {
  test('it works out which figure is being asked for', () => {
    assert.equal(
      parseAnalyticsIntent('how many enquiries did we get last month?').metric,
      'inquiry-count',
    );
    assert.equal(parseAnalyticsIntent('what is our average rent?').metric, 'average-rent');
    assert.equal(parseAnalyticsIntent('how much rent did we collect?').metric, 'rent-collected');
    assert.equal(parseAnalyticsIntent('what is the occupancy rate?').metric, 'occupancy');
    assert.equal(parseAnalyticsIntent('which area is busiest?').metric, 'top-areas');
  });

  test('it works out the period', () => {
    assert.equal(parseAnalyticsIntent('enquiries this week').period, 'week');
    assert.equal(parseAnalyticsIntent('enquiries last month').period, 'month');
    assert.equal(parseAnalyticsIntent('enquiries').period, 'all');
  });

  test('it works out the district', () => {
    assert.equal(parseAnalyticsIntent('how many listings in Wakiso?').district, 'Wakiso');
  });

  test('it admits when it cannot tell', () => {
    const intent = parseAnalyticsIntent('what do you think?');

    assert.equal(intent.isEmpty, true);
    assert.equal(intent.metric, undefined);
  });
});

/* -------------------------------------------------------------------------- */
/* Support                                                                      */
/* -------------------------------------------------------------------------- */

describe('answering a support question', () => {
  const policies = [
    {
      question: 'How do I book a viewing?',
      answer: 'Viewings are booked through the listing page.',
    },
  ];

  test('it answers from the written policy', () => {
    const answer = composeSupportAnswer('How do I book a viewing?', { policies });

    assert.ok(answer.includes('listing page'));
  });

  test('it says so rather than guessing when there is no policy', () => {
    const answer = composeSupportAnswer('Do you sell goats?', { policies });

    assert.ok(/do not have a written answer/i.test(answer));
  });
});

/* -------------------------------------------------------------------------- */
/* Cost controls                                                                */
/* -------------------------------------------------------------------------- */

describe('the cost controls', () => {
  const budget = {
    dailyLimitUsd: 5,
    monthlyLimitUsd: 50,
    perCallLimitUsd: 0.25,
    maxOutputTokens: 1200,
    paused: false,
  };

  test('a call that fits the budget is allowed', () => {
    const decision = checkBudget(budget, 1, 10, 0.05);

    assert.equal(decision.allowed, true);
  });

  test('a call that would break the daily limit is refused', () => {
    const decision = checkBudget(budget, 4.98, 10, 0.05);

    assert.equal(decision.allowed, false);
    assert.ok(decision.allowed === false && 'reason' in decision);
  });

  test('a call that would break the monthly limit is refused', () => {
    const decision = checkBudget(budget, 1, 49.98, 0.05);

    assert.equal(decision.allowed, false);
  });

  test('a call that costs more than a single call may is refused', () => {
    const decision = checkBudget(budget, 0, 0, 5);

    assert.equal(decision.allowed, false);
  });

  test('nothing is allowed while model use is paused', () => {
    const decision = checkBudget({ ...budget, paused: true }, 0, 0, 0.01);

    assert.equal(decision.allowed, false);
  });

  test('the cost of a call is worked out from the tokens it used', () => {
    const cost = estimateCostUsd(
      { inputPerMillionUsd: 3, outputPerMillionUsd: 15 },
      { inputTokens: 1_000_000, outputTokens: 1_000_000 },
    );

    assert.equal(cost, 18);
  });
});
