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
  /** How far the pin was moved from the true position, in metres. */
  radiusMeters?: number;
  /** The map is public, so the pin is never the true position. */
  precision?: MapPrecision;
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

/* -------------------------------------------------------------------------- */
/* Viewing passes                                                               */
/* -------------------------------------------------------------------------- */

/** The commercial kinds of package an administrator may configure. */
export type PassPackageType =
  | 'three-property'
  | 'five-property'
  | 'ten-property'
  | 'custom'
  | 'promotional'
  | 'agency'
  | 'platform-wide';

/** Where a package may be used. */
export type PassPackageScope = 'agency' | 'participating' | 'platform-wide';

/** A package on sale, as the interface shows it. */
export interface PassPackage {
  id: string;
  agencyId: string;
  packageType: PassPackageType;
  scope: PassPackageScope;
  name: string;
  description?: string;
  price: number;
  currency: Currency;
  credits: number;
  validityDays: number;
  participatingAgencyIds: string[];
  eligiblePropertyIds: string[];
  cancellationPolicy?: string;
  reschedulingPolicy?: string;
  refundPolicy?: string;
  promoLabel?: string;
  isActive: boolean;
  isPublished: boolean;
  createdAt: number;
  updatedAt: number;
  /** How many passes this package has sold. */
  soldCount?: number;
  /** How many credits those passes are worth. */
  creditsSold?: number;
}

/** The state of a pass entitlement. */
export type PassStatus = 'active' | 'exhausted' | 'expired' | 'revoked';

/** One pass inside the customer's wallet. */
export interface WalletPass {
  id: string;
  agencyId: string;
  packageId?: string;
  packageName: string;
  packageType: PassPackageType;
  scope: PassPackageScope;
  promoLabel?: string;
  price: number;
  currency: Currency;
  creditsTotal: number;
  creditsAvailable: number;
  creditsReserved: number;
  creditsConsumed: number;
  status: PassStatus;
  /** The status as the customer experiences it, after the clock is applied. */
  effectiveStatus: PassStatus;
  issuedAt: number;
  expiresAt: number;
  daysRemaining: number;
  cancellationPolicy?: string;
  reschedulingPolicy?: string;
  refundPolicy?: string;
  participatingAgencyIds: string[];
  eligiblePropertyIds: string[];
}

/** Why a credit moved. */
export type CreditReason =
  'issue' | 'reserve' | 'release' | 'consume' | 'refund' | 'expire' | 'adjustment';

/** One movement on the credit ledger. */
export interface CreditTransaction {
  id: string;
  entitlementId: string;
  bookingId?: string;
  paymentId?: string;
  availableDelta: number;
  reservedDelta: number;
  consumedDelta: number;
  availableAfter: number;
  reservedAfter: number;
  consumedAfter: number;
  reason: CreditReason;
  reference?: string;
  createdAt: number;
}

/** A booking the customer's credits are reserved against. */
export interface WalletBooking {
  id: string;
  propertyId: string;
  entitlementId?: string;
  creditState: 'reserved' | 'consumed' | 'released' | 'none';
  scheduledFor: number;
  slot: 'morning' | 'afternoon' | 'evening';
  status: 'requested' | 'confirmed' | 'completed' | 'cancelled' | 'no-show';
  createdAt: number;
}

/**
 * The state a viewing booking is in.
 *
 * `requested` is waiting for the agent, `confirmed` is agreed, `in-progress`
 * is under way, `rescheduled` has been moved and waits to be agreed again,
 * and the last three are the endings.
 */
export type ViewingStatus =
  | 'requested'
  | 'confirmed'
  | 'in-progress'
  | 'completed'
  | 'cancelled'
  | 'no-show'
  | 'rescheduled';

/** A slot a customer may choose. */
export interface ViewingSlotOption {
  id: string;
  start: number;
  end: number;
  label: string;
  period: 'morning' | 'afternoon' | 'evening';
  agentId: string;
  available: boolean;
  /** The booking that holds the slot, when it is taken. */
  bookingId?: string;
}

/** The slots an agent offers on one date. */
export interface ViewingSlotDay {
  date: string;
  agentId: string;
  agentName: string | null;
  slots: ViewingSlotOption[];
}

/** A viewing booking, in full. */
export interface ViewingBooking {
  id: string;
  agencyId: string;
  propertyId: string;
  entitlementId?: string;
  creditState: 'reserved' | 'consumed' | 'released' | 'none';
  agentId?: string;
  userId?: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  scheduledFor: number;
  slotStart: number;
  slotEnd: number;
  slot: 'morning' | 'afternoon' | 'evening';
  status: ViewingStatus;
  notes?: string;
  /** When the agent agreed to the slot. */
  agentConfirmedAt?: number;
  /** When the customer acknowledged the appointment. */
  confirmedAt?: number;
  cancelledAt?: number;
  cancellationReason?: string;
  startedAt?: number;
  rescheduledAt?: number;
  previousScheduledFor?: number;
  attendanceRecordedAt?: number;
  attended?: boolean;
  createdAt: number;
  updatedAt: number;
}

/** The listing a viewing is for. */
export interface ViewingProperty {
  id: string;
  title: string;
  slug?: string;
  district?: string;
  imageUrl?: string | null;
  address?: string | null;
  rentAmount?: number | null;
}

/** The agent hosting a viewing. */
export interface ViewingAgent {
  id: string;
  fullName: string;
  phone?: string;
  email?: string;
  avatarUrl?: string | null;
}

/** What a customer said after a viewing. */
export interface ViewingFeedback {
  id: string;
  rating: number;
  sentiment: 'positive' | 'neutral' | 'negative';
  comment?: string | null;
  nextStep?: 'interested' | 'more-info' | 'offer' | 'declined' | null;
  createdAt: number;
}

/** A booking with the property, the agent and any feedback. */
export interface ViewingSummary extends ViewingBooking {
  property: ViewingProperty | null;
  agent: ViewingAgent | null;
  feedback: ViewingFeedback | null;
}

/** Where an agent meets a customer. */
export interface ViewingMeetingPoint {
  id: string;
  label: string;
  instructions?: string | null;
  latitude: number;
  longitude: number;
}

/** A task an agent owns after a viewing. */
export interface ViewingFollowUp {
  id: string;
  note: string;
  outcome?: string | null;
  status: 'pending' | 'done';
  dueAt?: number | null;
  createdAt: number;
}

/** One viewing, with everything around it. */
export interface ViewingDetail extends ViewingBooking {
  property: ViewingProperty | null;
  agent: ViewingAgent | null;
  customer: { id: string; fullName: string; phone: string; email: string } | null;
  meetingPoint: ViewingMeetingPoint | null;
  followUps: ViewingFollowUp[];
  /** What the customer said, when they have said something. */
  feedback: ViewingFeedback | null;
}

/** One agent's day. */
export interface AgentSchedule {
  date: string;
  windows: { startMinute: number; endMinute: number; slotMinutes: number }[];
  slots: {
    start: number;
    end: number;
    label: string;
    period: 'morning' | 'afternoon' | 'evening';
    taken: boolean;
  }[];
  viewings: ViewingSummary[];
  followUps: { id: string; bookingId: string; note: string; dueAt?: number | null }[];
}

/** How precise a point on the map may be. */
export type MapPrecision = 'exact' | 'approximate';

/** A point on the map. */
export interface MapPoint {
  latitude: number;
  longitude: number;
  precision: MapPrecision;
  /** How far the point was moved from the true location, in metres. */
  radiusMeters?: number;
  address?: string;
  district?: string;
}

/** The map view of a listing. */
export interface MapLocation {
  available: boolean;
  precision: MapPrecision;
  /** Why the viewer is seeing what they are seeing. */
  reason: string;
  location: MapPoint | null;
  address: string | null;
  district: string | null;
  city: string | null;
  title: string | null;
  meetingPoint: (MapPoint & { label: string; instructions: string | null }) | null;
  navigation: { deepLink: string; webUrl: string } | null;
  directionsUrl: string | null;
}

/** One step of a route. */
export interface RouteStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
}

/** A route to a viewing. */
export interface RouteSummary {
  mode: 'driving' | 'walking';
  distanceMeters: number;
  durationSeconds: number;
  /** The encoded path the map draws. */
  polyline?: string;
  steps: RouteStep[];
}

/** A payment that bought a pass. */
export interface WalletPayment {
  id: string;
  packageId: string;
  paymentReference: string;
  amount: number;
  currency: Currency;
  method: 'mobile-money' | 'card' | 'bank-transfer' | 'cash';
  status: 'pending' | 'verified' | 'failed' | 'refunded';
  verifiedAt?: number;
  entitlementId?: string;
  createdAt: number;
}

/**
 * The customer's wallet.
 *
 * The four credit numbers always add up: the total is the available credits
 * plus the reserved ones plus the consumed ones.
 */
export interface PassWallet {
  totalCredits: number;
  availableCredits: number;
  reservedCredits: number;
  consumedCredits: number;
  passCount: number;
  activePassCount: number;
  status: 'none' | 'active' | 'spent';
  expiresAt: number | null;
  passes: WalletPass[];
  transactions: CreditTransaction[];
  bookings: WalletBooking[];
  payments: WalletPayment[];
}

/** An agency an administrator may include in a package. */
export interface PassAgencyOption {
  id: string;
  name: string;
  slug: string;
  district?: string;
}

/** A listing an administrator may include in a package. */
export interface PassPropertyOption {
  id: string;
  title: string;
  agencyId: string;
  status: string;
}

/* -------------------------------------------------------------------------- */
/* The payment gateway                                                           */
/* -------------------------------------------------------------------------- */

/** The state of a payment in the gateway. */
export type GatewayPaymentStatus =
  | 'pending'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'refunded'
  | 'partially-refunded'
  | 'reversed';

/** What a payment is for. */
export type GatewayPaymentPurpose =
  | 'viewing-pass'
  | 'rent'
  | 'agency-subscription'
  | 'property-management-fee'
  | 'authorized-transaction';

/** Whether a provider is running against real money. */
export type GatewayProviderMode = 'live' | 'sandbox' | 'disabled';

/**
 * A provider and how it is running.
 *
 * This carries no credential. It carries the *names* of the environment
 * variables that are missing, so an operator knows what to configure.
 */
export interface GatewayProvider {
  key: string;
  label: string;
  mode: GatewayProviderMode;
  capabilities: {
    refunds: boolean;
    reversals: boolean;
    callbacks: boolean;
    statusChecks: boolean;
    methods: string[];
  };
  available: boolean;
  note?: string;
}

/** A payment, as the dashboard shows it. */
export interface GatewayPayment {
  id: string;
  reference: string;
  purpose: GatewayPaymentPurpose;
  provider: string;
  method: string;
  mode: 'live' | 'sandbox';
  status: GatewayPaymentStatus;
  amount: number;
  currency: Currency;
  payerName?: string;
  payerPhone?: string;
  failureReason?: string;
  refundedAmount: number;
  reconciled: boolean;
  reconciledAt?: number;
  settledAt?: number;
  createdAt: number;
}

/** A disagreement between the platform's books and the provider's. */
export interface GatewayDiscrepancy {
  kind: 'missing-settlement' | 'amount-mismatch' | 'duplicate-settlement' | 'unexpected-settlement';
  reference: string;
  provider: string;
  expectedAmount?: number;
  actualAmount?: number;
  message: string;
}

/** The reconciliation figures. */
export interface GatewayReconciliationTotals {
  transactionCount: number;
  settledCount: number;
  settledAmount: number;
  refundedAmount: number;
  settlementCount: number;
  settlementAmount: number;
  reconciledCount: number;
  outstandingCount: number;
}

/** One provider's books, in figures. */
export interface GatewayProviderReconciliation {
  transactionCount: number;
  settledAmount: number;
  settlementAmount: number;
  discrepancyCount: number;
}

/** The whole reconciliation, as the dashboard reads it. */
export interface GatewayReconciliation {
  totals: GatewayReconciliationTotals;
  byProvider: Record<string, GatewayProviderReconciliation>;
  byStatus: Record<string, { count: number; amount: number }>;
  discrepancies: GatewayDiscrepancy[];
  providers: GatewayProvider[];
  generatedAt: number;
}

/** A refund an administrator still has to complete. */
export interface GatewayPendingRefund {
  id: string;
  reference: string;
  refundReference: string;
  provider: string;
  amount: number;
  currency: Currency;
  kind: 'refund' | 'reversal';
  reason?: string;
  initiatedAt: number;
}
