/**
 * Listing rules: filtering, sorting and visibility.
 *
 * These functions are pure so the same logic can run in a Convex query, on
 * the server during SSR, and on the client for optimistic filtering.
 */
import type { Amenity, Property, PropertyFilters, PropertySort } from '@webinfo-net/shared';

import type { AccessContext } from './permissions.js';
import { can } from './permissions.js';

/** The number a search should compare against for a given property. */
export function comparisonPrice(property: Property): number {
  if (property.transactionType === 'sale' || property.transactionType === 'sale-or-rent') {
    return property.price ?? 0;
  }
  return property.rentAmount ?? 0;
}

/** Whether the price belongs to the sale side or the rent side of a filter. */
function isRentSide(property: Property): boolean {
  return property.transactionType === 'rent' || property.transactionType === 'lease';
}

/**
 * Apply the search filters to a set of properties.
 *
 * `minPrice`/`maxPrice` apply to sale prices and `minRent`/`maxRent` apply to
 * rents, so a combined "sale or rent" search can narrow both sides.
 */
export function filterProperties(
  properties: readonly Property[],
  filters: PropertyFilters,
): Property[] {
  const search = filters.search?.trim().toLowerCase();

  return properties.filter((property) => {
    if (filters.district && property.district !== filters.district) return false;
    if (filters.area && property.area?.toLowerCase() !== filters.area.toLowerCase()) return false;
    if (filters.propertyType && property.propertyType !== filters.propertyType) return false;
    if (
      filters.transactionType &&
      property.transactionType !== filters.transactionType &&
      property.transactionType !== 'sale-or-rent'
    ) {
      return false;
    }
    if (filters.agencyId && property.agencyId !== filters.agencyId) return false;
    if (filters.agentId && property.agentId !== filters.agentId) return false;
    if (filters.isFeatured !== undefined && property.isFeatured !== filters.isFeatured)
      return false;

    if (filters.bedrooms !== undefined && property.bedrooms < filters.bedrooms) return false;
    if (filters.bathrooms !== undefined && property.bathrooms < filters.bathrooms) return false;

    if (filters.amenities?.length) {
      const owned = new Set(property.amenities);
      if (!filters.amenities.every((amenity) => owned.has(amenity as Amenity))) return false;
    }

    const rentSide = isRentSide(property);
    const price = comparisonPrice(property);

    if (rentSide) {
      if (filters.minRent !== undefined && price < filters.minRent) return false;
      if (filters.maxRent !== undefined && price > filters.maxRent) return false;
    } else {
      if (filters.minPrice !== undefined && price < filters.minPrice) return false;
      if (filters.maxPrice !== undefined && price > filters.maxPrice) return false;
    }

    if (search) {
      const haystack =
        `${property.title} ${property.description} ${property.area ?? ''} ${property.district}`.toLowerCase();
      if (!haystack.includes(search)) return false;
    }

    return true;
  });
}

/** Sort properties for display. The sort is stable and never mutates the input. */
export function sortProperties(properties: readonly Property[], sort: PropertySort): Property[] {
  const sorted = [...properties];

  switch (sort) {
    case 'price-asc':
      sorted.sort((a, b) => comparisonPrice(a) - comparisonPrice(b));
      break;
    case 'price-desc':
      sorted.sort((a, b) => comparisonPrice(b) - comparisonPrice(a));
      break;
    case 'popular':
      sorted.sort((a, b) => b.viewCount + b.inquiryCount - (a.viewCount + a.inquiryCount));
      break;
    case 'featured':
      sorted.sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt);
      });
      break;
    case 'newest':
    default:
      sorted.sort((a, b) => b.createdAt - a.createdAt);
      break;
  }

  return sorted;
}

/**
 * Whether a property should appear in public search results.
 * Only published listings are public.
 */
export function isPublished(property: Property): boolean {
  return property.status === 'published';
}

/**
 * Whether `viewer` may see the full details of `property`.
 *
 * Public users see published listings. Agency members and platform admins can
 * always see their own listings, including drafts awaiting review.
 */
export function canViewProperty(property: Property, viewer: AccessContext | null): boolean {
  if (!viewer) return isPublished(property);
  if (viewer.role === 'platform-admin') return true;
  if (viewer.agencyProfile?.agencyId === property.agencyId) return true;
  return isPublished(property);
}

/** Whether `viewer` may edit the listing. */
export function canEditProperty(property: Property, viewer: AccessContext | null): boolean {
  if (!viewer) return false;
  return can(viewer, 'property:update', property.agencyId);
}

/** Whether `viewer` may publish or unpublish a listing. */
export function canPublishProperty(property: Property, viewer: AccessContext | null): boolean {
  if (!viewer) return false;
  return can(viewer, 'property:publish', property.agencyId);
}

/** The headline price shown on a listing card. */
export function headlinePrice(property: Property): string {
  if (property.transactionType === 'sale') {
    return property.price ? `UGX ${property.price.toLocaleString('en-UG')}` : 'Price on request';
  }
  if (property.transactionType === 'sale-or-rent') {
    return 'For Sale or Rent';
  }
  if (!property.rentAmount) return 'Rent on request';
  const period = property.paymentPeriod ?? 'monthly';
  const suffix = period === 'monthly' ? '/month' : `/${period.replace('-', ' ')}`;
  return `UGX ${property.rentAmount.toLocaleString('en-UG')}${suffix}`;
}
