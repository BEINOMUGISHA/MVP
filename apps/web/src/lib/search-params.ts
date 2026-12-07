/**
 * Reads the listing filters out of a query string.
 *
 * The parser lives in the shared package, because the phone reads the same
 * filters and a link written on one platform has to open the same results on
 * the other.
 */
export { describeFilters, describeResultSummary, parseListingFilters } from '@webinfo-net/shared';
export type { QueryParams } from '@webinfo-net/shared';
