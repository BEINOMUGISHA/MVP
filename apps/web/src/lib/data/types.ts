import type {
  Amenity,
  AvailabilityStatus,
  Currency,
  District,
  FurnishingLevel,
  Negotiability,
  PaymentPeriod,
  PropertyType,
  TransactionType,
  VerificationStatus,
} from '@webinfo-net/shared';

/**
 * Where a piece of data came from.
 *
 * `live` means the record was read from the Convex deployment. `sample` means
 * the platform has no backend configured yet and the site is rendering the
 * development fixtures. The interface says so plainly — a visitor should never
 * mistake sample data for a real listing.
 */
export type DataSource = 'live' | 'sample';

/** The public shape of an agency. */
export interface AgencySummary {
  id: string;
  name: string;
  slug: string;
  description?: string;
  logoUrl?: string;
  coverUrl?: string;
  contactEmail: string;
  contactPhone: string;
  address?: string;
  district?: District;
  isVerified: boolean;
  commissionRate: number;
  listingCount: number;
  agentCount: number;
  createdAt: number;
  updatedAt: number;
}

/** The public shape of an agent. */
export interface AgentSummary {
  id: string;
  name: string;
  slug?: string;
  title?: string;
  bio?: string;
  specialisations?: string[];
  avatarUrl?: string;
  email: string;
  phone: string;
  isVerified: boolean;
  agencyId: string;
  agencyName: string;
  agencySlug: string;
  agencyVerified: boolean;
  /** The district the agent's agency is based in. */
  district?: District;
  listingCount: number;
  createdAt: number;
}

/** A listing as it appears on a card or in a results grid. */
export interface ListingSummary {
  id: string;
  /** The canonical, shareable identifier for the listing. */
  slug: string;
  /** The agency's own reference, e.g. "WIN-KLA-00421". */
  reference?: string;
  title: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  price?: number;
  rentAmount?: number;
  currency: Currency;
  paymentPeriod?: PaymentPeriod;
  /** Whether the asking price can be negotiated. */
  negotiability: Negotiability;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  plotSizeSqm?: number;
  /** Number of parking spaces included with the property. */
  parkingSpaces: number;
  /** How furnished the property is. */
  furnishing: FurnishingLevel;
  district: District;
  /** The city or town the property sits in. */
  city?: string;
  area?: string;
  address?: string;
  amenities: Amenity[];
  imageUrls: string[];
  /** Video tours attached to the listing. */
  videoUrls: string[];
  viewCount: number;
  isFeatured: boolean;
  isVerified: boolean;
  /** How far the listing has been through verification. */
  verificationStatus: VerificationStatus;
  /** Whether the agency has withdrawn the listing from the public search. */
  isArchived: boolean;
  /** When the property can be occupied. */
  availabilityStatus: AvailabilityStatus;
  /** The date the property becomes available, when it is not available now. */
  availableFrom?: number;
  publishedAt?: number;
  createdAt: number;
  agency: AgencySummary | null;
  agent: AgentSummary | null;
}

/** A listing on its own page, with everything the detail view needs. */
export interface ListingDetail extends ListingSummary {
  description: string;
  latitude?: number;
  longitude?: number;
  inquiryCount: number;
  favoriteCount: number;
  updatedAt: number;
  expiresAt?: number;
  /** The owner of the property. */
  landlord?: { name: string; phone: string; email?: string };
}

/** A neighbourhood or district that a visitor can search within. */
export interface PopularLocation {
  name: string;
  district: District;
  listingCount: number;
  imageUrl?: string;
}

/** The headline numbers shown across the site. */
export interface PublicStats {
  listings: number;
  agencies: number;
  verifiedAgencies: number;
  agents: number;
  districts: number;
}

/** A page of search results. */
export interface ListingPage {
  items: ListingSummary[];
  total: number;
  continueCursor: string | null;
  isDone: boolean;
  source: DataSource;
}

/** Filters accepted by the listing search. */
export interface ListingFilters {
  district?: District;
  /** The city or town to narrow the search to. */
  city?: string;
  area?: string;
  propertyType?: PropertyType;
  /** Several property types at once. */
  propertyTypes?: PropertyType[];
  transactionType?: TransactionType;
  minPrice?: number;
  maxPrice?: number;
  minRent?: number;
  maxRent?: number;
  bedrooms?: number;
  bathrooms?: number;
  amenities?: Amenity[];
  /** Minimum furnishing level. */
  furnishing?: FurnishingLevel;
  /** Only listings whose documents have been verified. */
  verifiedOnly?: boolean;
  /** Only listings a visitor could move into now. */
  availableNow?: boolean;
  /** Only listings available from this date onwards. */
  availableFrom?: number;
  agencyId?: string;
  agentId?: string;
  isFeatured?: boolean;
  search?: string;
  /** Restrict the results to a map viewport. */
  bounds?: MapBounds;
  sort?:
    'newest' | 'price-asc' | 'price-desc' | 'popular' | 'featured' | 'largest' | 'most-bedrooms';
  limit?: number;
}

/** A geographic viewport used by the map search. */
export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

/** A listing as it appears on the map. */
export interface MapListing {
  id: string;
  slug?: string;
  title: string;
  latitude: number;
  longitude: number;
  price?: number;
  rentAmount?: number;
  currency: Currency;
  transactionType: TransactionType;
  propertyType: PropertyType;
  bedrooms: number;
  bathrooms: number;
  imageUrls: string[];
  isVerified: boolean;
}

/** The counts behind the filter panel. */
export interface SearchFacets {
  total: number;
  districts: Array<{ value: string; count: number }>;
  propertyTypes: Array<{ value: string; count: number }>;
  amenities: Array<{ value: string; count: number }>;
  furnishings: Array<{ value: string; count: number }>;
}

/** A listing the visitor saved. */
export interface SavedListing {
  favoriteId: string;
  savedAt: number;
  property: ListingSummary;
}

/** A listing the visitor opened recently. */
export interface RecentlyViewedListing {
  viewedAt: number;
  property: ListingSummary;
}

/** A search the visitor asked the platform to remember. */
export interface SavedSearchRecord {
  _id: string;
  name: string;
  filters: Record<string, unknown>;
  resultCount?: number;
  createdAt: number;
  updatedAt: number;
}

/** The listing type groupings shown on the homepage. */
export interface PropertyCategory {
  type: PropertyType;
  label: string;
  description: string;
  imageUrl: string;
}
