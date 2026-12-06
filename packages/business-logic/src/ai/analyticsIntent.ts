/**
 * Turning an agency's question into a question the database can answer.
 *
 * "How much rent did we collect last month, and which area is busiest?" is a
 * question about records, not about language. This module works out which
 * figures the question is asking for and over what period, and the backend
 * then computes those figures from the records themselves.
 *
 * The point of separating the two is honesty. A model that is handed the
 * question and the figures can write a sentence about them. A model that is
 * asked to answer the question directly will sometimes produce a number that
 * was never in the database. Here the numbers are computed first and the
 * wording comes afterwards.
 */

import { DISTRICTS } from '@webinfo-net/shared';

/* -------------------------------------------------------------------------- */
/* Metrics                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The figures the platform can report.
 *
 * Each one is computed by a function in the backend that reads the records.
 * Nothing is estimated.
 */
export type AnalyticsMetric =
  | 'inquiry-count'
  | 'listing-count'
  | 'viewing-count'
  | 'average-rent'
  | 'average-price'
  | 'total-portfolio-value'
  | 'rent-collected'
  | 'rent-arrears'
  | 'occupancy'
  | 'lead-pipeline'
  | 'top-areas';

/** A human-readable name for a metric. */
export function metricLabel(metric: AnalyticsMetric): string {
  switch (metric) {
    case 'inquiry-count':
      return 'Enquiries';
    case 'listing-count':
      return 'Published listings';
    case 'viewing-count':
      return 'Viewings';
    case 'average-rent':
      return 'Average rent';
    case 'average-price':
      return 'Average asking price';
    case 'total-portfolio-value':
      return 'Total portfolio value';
    case 'rent-collected':
      return 'Rent collected';
    case 'rent-arrears':
      return 'Rent in arrears';
    case 'occupancy':
      return 'Occupancy';
    case 'lead-pipeline':
      return 'Lead pipeline';
    case 'top-areas':
      return 'Busiest areas';
  }
}

/** The period a question is about. */
export type AnalyticsPeriod = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'all';

/** How long a period lasts, in days. */
export const PERIOD_DAYS: Readonly<Record<AnalyticsPeriod, number | undefined>> = {
  today: 1,
  week: 7,
  month: 30,
  quarter: 91,
  year: 365,
  all: undefined,
};

/**
 * The metric phrases, most specific first.
 *
 * The first match wins, so "how many properties are listed" is a listing
 * count rather than a portfolio value.
 */
const METRIC_PHRASES: ReadonlyArray<readonly [string, AnalyticsMetric]> = [
  ['rent in arrears', 'rent-arrears'],
  ['outstanding rent', 'rent-arrears'],
  ['rent arrears', 'rent-arrears'],
  ['unpaid rent', 'rent-arrears'],
  ['how much rent', 'rent-collected'],
  ['rent collected', 'rent-collected'],
  ['income from rent', 'rent-collected'],
  ['rental income', 'rent-collected'],
  ['portfolio value', 'total-portfolio-value'],
  ['total value', 'total-portfolio-value'],
  ['average asking price', 'average-price'],
  ['average price', 'average-price'],
  ['typical price', 'average-price'],
  ['average rent', 'average-rent'],
  ['typical rent', 'average-rent'],
  ['how much is rent', 'average-rent'],
  ['what is rent', 'average-rent'],
  ['lead pipeline', 'lead-pipeline'],
  ['sales pipeline', 'lead-pipeline'],
  ['how many leads', 'lead-pipeline'],
  ['occupancy rate', 'occupancy'],
  ['occupancy', 'occupancy'],
  ['how many viewings', 'viewing-count'],
  ['viewing count', 'viewing-count'],
  ['showarounds', 'viewing-count'],
  ['how many enquiries', 'inquiry-count'],
  ['how many inquiries', 'inquiry-count'],
  ['number of enquiries', 'inquiry-count'],
  ['number of inquiries', 'inquiry-count'],
  ['how many properties', 'listing-count'],
  ['number of listings', 'listing-count'],
  ['how many listings', 'listing-count'],
  ['inventory', 'listing-count'],
  ['busiest area', 'top-areas'],
  ['most popular area', 'top-areas'],
  ['top area', 'top-areas'],
  ['which area', 'top-areas'],
];

/** The period phrases, most specific first. */
const PERIOD_PHRASES: ReadonlyArray<readonly [string, AnalyticsPeriod]> = [
  ['today', 'today'],
  ['this week', 'week'],
  ['last week', 'week'],
  ['past week', 'week'],
  ['this month', 'month'],
  ['last month', 'month'],
  ['past month', 'month'],
  ['this quarter', 'quarter'],
  ['last quarter', 'quarter'],
  ['past quarter', 'quarter'],
  ['this year', 'year'],
  ['last year', 'year'],
  ['past year', 'year'],
  ['year to date', 'year'],
  ['all time', 'all'],
  ['ever', 'all'],
];

/* -------------------------------------------------------------------------- */
/* Results                                                                     */
/* -------------------------------------------------------------------------- */

/** What a question turned out to be asking for. */
export interface AnalyticsIntent {
  /** The figure the question is about. */
  metric?: AnalyticsMetric;
  /** The period it is about. */
  period: AnalyticsPeriod;
  /** A district the question narrowed to. */
  district?: string;
  /** The question itself, kept for the wording. */
  question: string;
  /** Whether anything usable was found. */
  isEmpty: boolean;
  /** Where the metric came from, for the audit trail. */
  matchedPhrase?: string;
}

/**
 * Read an agency's question as a request for figures.
 *
 * @param question - What the agency asked.
 */
export function parseAnalyticsIntent(question: string): AnalyticsIntent {
  const lower = question.toLowerCase();
  const intent: AnalyticsIntent = { period: 'all', question, isEmpty: true };

  for (const [phrase, metric] of METRIC_PHRASES) {
    if (!lower.includes(phrase)) continue;
    intent.metric = metric;
    intent.matchedPhrase = phrase;
    break;
  }

  for (const [phrase, period] of PERIOD_PHRASES) {
    if (!lower.includes(phrase)) continue;
    intent.period = period;
    break;
  }

  for (const district of DISTRICTS) {
    if (!lower.includes(district.toLowerCase())) continue;
    intent.district = district;
    break;
  }

  intent.isEmpty = intent.metric === undefined;
  return intent;
}

/**
 * Write an answer about a figure.
 *
 * The figure is computed by the backend; this only puts it into a sentence.
 */
export function composeAnalyticsAnswer(
  intent: AnalyticsIntent,
  facts: { value: string; detail?: string[] },
): string {
  if (!intent.metric) {
    return [
      'I could not work out which figure you were asking for.',
      '',
      'Ask about enquiries, listings, viewings, average rent, average asking price, rent collected, arrears, occupancy, the lead pipeline or the busiest areas.',
    ].join('\n');
  }

  const label = metricLabel(intent.metric);
  const periodText =
    intent.period === 'all' ? '' : ` for the ${intent.period === 'today' ? 'day' : intent.period}`;

  const lines: string[] = [`${label}${periodText}: ${facts.value}.`];

  if (facts.detail && facts.detail.length > 0) {
    lines.push('');
    for (const detail of facts.detail) lines.push(`- ${detail}`);
  }

  return lines.join('\n');
}
