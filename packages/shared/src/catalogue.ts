import type {
  Amenity,
  AvailabilityStatus,
  Currency,
  FurnishingLevel,
  Negotiability,
  PaymentPeriod,
  PropertyType,
  TransactionType,
  VerificationStatus,
} from './constants/property.js';
import type { District } from './constants/uganda.js';
import type { InAppPaymentMethod } from './payments.js';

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
  /** Backend visibility state; public details are published. */
  status?: string;
  /** The canonical, shareable identifier for the listing. */
  slug: string;
  /** The agency's own reference, e.g. "WIN-KLA-00421". */
  reference?: string;
  title: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  price?: number;
  rentAmount?: number;
  /**
   * What the agency charges for one viewing of this listing, in shillings.
   *
   * Absent or zero means the viewing is free. A fee makes it a paid viewing:
   * the customer pays while they arrange it, and the address unlocks the
   * moment the money settles.
   */
  viewingFee?: number;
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
  /** Tiny stored previews aligned with imageUrls when available. */
  imageThumbnailUrls?: string[];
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

/**
 * The listing type groupings shown on the home screen.
 *
 * The groups are the same on the website and on the phone, and they are
 * written down once, here. A grouping an agency can find on the site is a
 * grouping it can find on the phone.
 *
 * The photograph is a path on the website, because that is where the
 * photographs are kept. A client that is not the website turns the path into
 * an address before it shows it.
 */
export const PROPERTY_CATEGORY_GROUPS: readonly PropertyCategory[] = [
  {
    type: 'house',
    label: 'Houses',
    description: 'Standalone family homes, from one-bedroom bungalows to four-bedroom houses.',
    imageUrl: '/images/categories/category-01.webp',
  },
  {
    type: 'apartment',
    label: 'Apartments & flats',
    description: 'Apartments, flats and serviced apartments in managed blocks.',
    imageUrl: '/images/categories/category-02.webp',
  },
  {
    type: 'commercial-shop',
    label: 'Commercial',
    description: 'Shops, offices, warehouses and industrial space on trading streets.',
    imageUrl: '/images/categories/category-03.webp',
  },
  {
    type: 'land',
    label: 'Land & plots',
    description: 'Land, plots and farmland with the title search already done.',
    imageUrl: '/images/categories/category-04.webp',
  },
];

/* -------------------------------------------------------------------------- */
/* Rental management                                                            */
/* -------------------------------------------------------------------------- */

/** Where a tenant stands in their tenancy. */
export type TenantStatus = 'onboarding' | 'active' | 'notice-given' | 'moved-out';

/** A tenant, as the agency sees them. */
export interface TenantRecord {
  id: string;
  agencyId: string;
  propertyId: string;
  /** The tenant's platform account, when they have one. */
  userId?: string;
  fullName: string;
  phone: string;
  email?: string;
  occupation?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  kycStatus: string;
  status: TenantStatus;
  notes?: string;
  onboardedAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** Where a lease stands in its term. */
export type LeaseStatus = 'draft' | 'active' | 'expired' | 'terminated';

/** A lease, as the agency sees it. */
export interface LeaseRecord {
  id: string;
  agencyId: string;
  propertyId: string;
  tenantId: string;
  rentAmount: number;
  paymentPeriod: PaymentPeriod;
  securityDeposit: number;
  startDate: number;
  endDate: number;
  escalationPercent: number;
  status: LeaseStatus;
  renewedFromLeaseId?: string;
  renewedToLeaseId?: string;
  terminatedAt?: number;
  terminationReason?: string;
  createdAt: number;
  updatedAt: number;
}

/** The state a rent invoice is in. */
export type RentInvoiceStatus = 'draft' | 'issued' | 'part-paid' | 'paid' | 'overdue' | 'void';

/** An invoice — what a tenant has been billed. */
export interface RentInvoiceRecord {
  id: string;
  agencyId: string;
  leaseId: string;
  tenantId: string;
  invoiceNumber: string;
  periodStart: number;
  periodEnd: number;
  amount: number;
  amountPaid: number;
  balance: number;
  currency: Currency;
  status: RentInvoiceStatus;
  dueDate: number;
  issuedAt?: number;
  paidAt?: number;
  /** The `YYYY-MM` period the invoice bills. */
  periodKey?: string;
  lateFee?: number;
  daysLate?: number;
  createdAt: number;
  updatedAt: number;
}

/** A payment — what a tenant actually paid. */
export interface RentPaymentRecord {
  id: string;
  leaseId: string;
  tenantId: string;
  amount: number;
  periodStart: number;
  periodEnd: number;
  method: string;
  reference?: string;
  status: string;
  invoiceId?: string;
  kind: string;
  lateFee?: number;
  daysLate?: number;
  periodKey?: string;
  createdAt: number;
}

/** A lease that is behind on its rent. */
export interface ArrearsRecord {
  leaseId: string;
  propertyId: string;
  tenantId: string;
  /** The rent that is late, late fees included. */
  arrears: number;
  /** Everything unpaid, late or not. */
  outstanding: number;
  periodsInArrears: number;
  oldestUnpaidPeriod: string | null;
  /** How many days late the worst period is. */
  daysLate: number;
}

/** The terms on which rent is charged. */
export interface RentScheduleRecord {
  amount: number;
  currency: Currency;
  frequency: PaymentPeriod;
  dueDayOfMonth: number;
  gracePeriodDays: number;
  lateFeeType: 'none' | 'percent' | 'flat';
  lateFeeValue: number;
  startsOn: number;
  endsOn?: number;
  isActive: boolean;
}

/** A reminder the platform owes a tenant. */
export interface RentReminderRecord {
  id: string;
  agencyId: string;
  leaseId: string;
  tenantId: string;
  invoiceId?: string;
  kind: 'due-soon' | 'due-today' | 'overdue' | 'escalation';
  channel: string;
  scheduledFor: number;
  sentAt?: number;
  status: 'scheduled' | 'sent' | 'cancelled' | 'failed';
  message: string;
  createdAt: number;
  updatedAt: number;
}

/** How serious a maintenance job is. */
export type MaintenancePriority = 'low' | 'medium' | 'high' | 'urgent';

/** Where a maintenance job has got to. */
export type MaintenanceStatus = 'open' | 'in-progress' | 'resolved' | 'cancelled';

/** A fault reported against a managed property. */
export interface MaintenanceRequestRecord {
  id: string;
  agencyId: string;
  propertyId: string;
  tenantId: string;
  title: string;
  description: string;
  category: string;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  estimatedCost?: number;
  actualCost?: number;
  resolvedAt?: number;
  assignedToUserId?: string;
  assignedAt?: number;
  reportedByUserId?: string;
  photoUrls: string[];
  scheduledFor?: number;
  resolutionNotes?: string;
  completedByUserId?: number | string;
  completedAt?: number;
  landlordId?: string;
  createdAt: number;
  updatedAt: number;
}

/** Who owns a property, and on what terms. */
export interface PropertyOwnershipRecord {
  id: string;
  agencyId: string;
  propertyId: string;
  landlordId: string;
  ownershipType: 'freehold' | 'leasehold' | 'rental' | 'other';
  /** The owner's share of the property, as a percentage. */
  sharePercent: number;
  isPrimary: boolean;
  acquiredOn?: number;
  endedOn?: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/** One property in a landlord's portfolio. */
export interface PortfolioPropertyRecord {
  propertyId: string;
  title: string;
  address: string;
  area: string | null;
  district: string | null;
  sharePercent: number;
  isPrimary: boolean;
  isOccupied: boolean;
  rentAmount: number;
  /** The rent collected in the period the report covers. */
  income: number;
  leaseId: string | null;
  leaseEndDate: number | null;
  /** The agent the property is listed with. */
  agentName: string | null;
  /** The person looking after the property for the agency. */
  managerName: string | null;
}

/**
 * One property, with the people looking after it.
 *
 * The listing agent and the property manager are different people doing
 * different jobs — the agent brings the tenant in, the manager looks after
 * the property once they are in — and a landlord is entitled to know who to
 * speak to about which.
 */
export interface PortfolioPropertyRow {
  landlordId: string;
  landlordName: string;
  propertyId: string;
  title: string;
  address: string;
  area: string | null;
  district: string | null;
  sharePercent: number;
  isOccupied: boolean;
  rentAmount: number;
  /** The rent collected in the period the report covers. */
  income: number;
  agentName: string | null;
  managerName: string | null;
}

/** A landlord's portfolio and what it earns. */
export interface LandlordPortfolioRecord {
  landlordId: string;
  landlordName: string;
  companyName?: string;
  isVerified: boolean;
  properties: PortfolioPropertyRecord[];
  totalProperties: number;
  occupiedProperties: number;
  occupancyRate: number;
  totalIncome: number;
}

/** A statement of what a landlord earned. */
export interface LandlordStatementRecord {
  id: string;
  agencyId: string;
  landlordId: string;
  propertyId?: string;
  periodStart: number;
  periodEnd: number;
  grossIncome: number;
  totalExpenses: number;
  netIncome: number;
  managementFee: number;
  currency: Currency;
  status: 'draft' | 'finalised';
  generatedAt: number;
  createdAt: number;
  updatedAt: number;
}

/** One period of the agency's income statement. */
export interface IncomeStatementLine {
  periodKey: string;
  /** What was billed in the period. */
  billed: number;
  /** What was actually collected in the period. */
  collected: number;
  invoiceCount: number;
  /** The difference between the two. */
  outstanding: number;
}

/**
 * The agency's income over a period.
 *
 * Billing and collection are reported apart, because they are different
 * facts: an invoice says what was owed, a payment says what was received.
 */
export interface IncomeStatementRecord {
  periodStart: number;
  periodEnd: number;
  lines: IncomeStatementLine[];
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  invoiceCount: number;
  paymentCount: number;
}

/** One category of the agency's spending. */
export interface ExpenseReportLine {
  category: string;
  total: number;
  count: number;
}

/** The agency's spending over a period. */
export interface ExpenseReportRecord {
  periodStart: number;
  periodEnd: number;
  lines: ExpenseReportLine[];
  totalExpenses: number;
  expenseCount: number;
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
  'requested' | 'confirmed' | 'in-progress' | 'completed' | 'cancelled' | 'no-show' | 'rescheduled';

/**
 * Whether a viewing has been paid for.
 *
 * `free` means the listing charges nothing, `paid` means the money has
 * arrived, and `unpaid` means it is still on its way — which is the state
 * that keeps the exact address and the directions behind the gate.
 */
export type ViewingPaymentState = 'free' | 'paid' | 'unpaid';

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
  /** Whether the money for this viewing has arrived. */
  paymentState?: ViewingPaymentState;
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
  mode: 'driving' | 'walking' | 'boda-boda';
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
  /** How the payer paid. Every method is one the app takes itself. */
  method: InAppPaymentMethod;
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

/* -------------------------------------------------------------------------- */
/* Agency management                                                            */
/* -------------------------------------------------------------------------- */

/** How a metric moved against the period before it. */
export interface MetricTrend {
  direction: 'up' | 'down' | 'flat';
  percentage: number;
}

/** A conversion, expressed as a share of a whole. */
export interface MetricConversion {
  percentage: number;
  numerator: number;
  denominator: number;
}

/** The agency's portfolio. */
export interface AgencyPropertySummary {
  total: number;
  available: number;
  occupied: number;
  occupancyRate: number;
  availabilityRate: number;
  published: number;
  draft: number;
  forSale: number;
  forRent: number;
}

/** The agency's team. */
export interface AgencyAgentSummary {
  total: number;
  inactive: number;
  newThisMonth: number;
  byRole: Record<string, number>;
}

/** The agency's pipeline. */
export interface AgencyLeadSummary {
  total: number;
  newLast30Days: number;
  newThisMonth: number;
  newThisWeek: number;
  active: number;
  byType: Record<string, number>;
  enquiries: number;
  openEnquiries: number;
  newEnquiriesThisMonth: number;
}

/** The agency's viewing diary. */
export interface AgencyViewingSummary {
  today: number;
  thisWeek: number;
  thisMonth: number;
  completedThisMonth: number;
  cancelledThisMonth: number;
  noShowsThisMonth: number;
  todayByStatus: Record<string, number>;
}

/** How the agency's viewing products are selling. */
export interface AgencyPassSalesSummary {
  total: number;
  thisMonth: number;
  revenueThisMonth: number;
  revenueTotal: number;
  passesThisMonth: number;
}

/** The agency's money. */
export interface AgencyRevenueSummary {
  total: number;
  previousTotal: number;
  trend: MetricTrend;
  passSales: number;
  rentCollected: number;
  commissions: number;
  outstanding: number;
  overdueInvoices: number;
  arrearsRate: number;
}

/** The agency's commission ledger. */
export interface AgencyCommissionSummary {
  pendingAmount: number;
  pendingCount: number;
  approvedAmount: number;
  paidAmount: number;
  projectedAmount: number;
  totalAmount: number;
  byStatus: Record<string, number>;
}

/** The agency's conversion funnel. */
export interface AgencyConversionSummary {
  enquiryToViewing: MetricConversion;
  viewingToOffer: MetricConversion;
  offerToAccepted: MetricConversion;
  enquiryToCustomer: MetricConversion;
  overall: MetricConversion;
}

/** Agency activity and collected revenue for one calendar month. */
export interface AgencyMonthlyTrend {
  monthKey: string;
  enquiries: number;
  viewings: number;
  revenue: number;
}

/** Everything the agency dashboard shows. */
export interface AgencyOverview {
  agency: {
    id: string;
    name: string;
    slug: string;
    isVerified: boolean;
    logoUrl?: string;
    primaryColour?: string;
    tagline?: string;
  };
  properties: AgencyPropertySummary;
  agents: AgencyAgentSummary;
  leads: AgencyLeadSummary;
  viewings: AgencyViewingSummary;
  passSales: AgencyPassSalesSummary;
  revenue: AgencyRevenueSummary;
  commissions: AgencyCommissionSummary;
  conversion: AgencyConversionSummary;
  monthlyTrends: AgencyMonthlyTrend[];
  period: {
    monthKey: string;
    conversionDays: number;
    conversionStart: number;
    conversionEnd: number;
  };
}

/** One row of the agent performance table. */
export interface AgentPerformanceRow {
  userId: string;
  fullName: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  agencyRole: string;
  scope: string;
  isActive: boolean;
  properties: number;
  enquiries: number;
  viewings: number;
  completedViewings: number;
  offers: number;
  customers: number;
  commissionEarned: number;
  conversionRate: MetricConversion;
}

/** The agency's own record. */
export interface AgencyProfile {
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
  isActive: boolean;
  commissionRate: number;
  primaryColour?: string;
  secondaryColour?: string;
  tagline?: string;
  websiteUrl?: string;
  yearEstablished?: number;
  registrationNumber?: string;
  verifiedAt?: number;
  verification?: {
    id: string;
    status: 'pending' | 'approved' | 'rejected';
    registrationNumber: string;
    reviewNotes?: string;
    submittedAt: number;
    reviewedAt?: number;
  } | null;
  createdAt: number;
  updatedAt: number;
}

/** The commission rules an agency works to. */
export interface CommissionSettings {
  agencyId: string;
  agencyRate: number;
  agentRate: number;
  appliesToSale: boolean;
  appliesToRent: boolean;
  appliesToLease: boolean;
  payoutDays: number;
  referralEnabled: boolean;
  referralRate: number;
  updatedAt: number;
}

/** One line of the payment report. */
export interface PaymentReportRow {
  id: string;
  reference: string;
  paidAt: number;
  category: 'rent' | 'viewing-package';
  customerName: string;
  propertyTitle?: string;
  agentName?: string;
  amount: number;
  currency: Currency;
  method: string;
  status: string;
}

/** The totals that sit above the payment report. */
export interface PaymentReportSummary {
  count: number;
  total: number;
  rentTotal: number;
  passTotal: number;
  failedTotal: number;
  pendingTotal: number;
  monthKey: string;
}

/** The payment report and its totals. */
export interface PaymentReport {
  summary: PaymentReportSummary;
  rows: PaymentReportRow[];
}

/** The filters a dashboard table may be narrowed by. */
export interface DashboardFilters {
  /** Free-text search across the row's searchable columns. */
  search?: string;
  /** The status or category the row is in. */
  status?: string;
  /** The agent the row belongs to. */
  agentId?: string;
  /** The month the row falls in, as `YYYY-MM`. */
  month?: string;
  /** The column the table is sorted by. */
  sortBy?: string;
  /** Which way the table is sorted. */
  sortDirection?: 'asc' | 'desc';
}

/** One member of the agency's team. */
export interface TeamMember {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  agencyRole: string;
  scope: string;
  canManageListings: boolean;
  canManageTeam: boolean;
  isActive: boolean;
  title?: string;
  joinedAt: number;
}

/** A listing in the agency's inventory. */
export interface InventoryProperty {
  id: string;
  title: string;
  reference?: string;
  status: string;
  verificationStatus: string;
  availabilityStatus: string;
  transactionType: string;
  propertyType: string;
  district: string;
  area?: string;
  rentAmount?: number;
  price?: number;
  currency: Currency;
  bedrooms: number;
  agentName?: string;
  imageUrl?: string;
  inquiryCount: number;
  viewCount: number;
  createdAt: number;
}

/** A customer record. */
export interface CustomerRecord {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  type: string;
  stage?: string;
  budgetMin?: number;
  budgetMax?: number;
  currency?: Currency;
  kycStatus: string;
  agentName?: string;
  inquiryCount: number;
  viewingCount: number;
  offerCount: number;
  lastActivityAt: number;
  createdAt: number;
}

/** A landlord record. */
export interface LandlordRecord {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  district?: District;
  nationalIdNumber?: string;
  kycStatus: string;
  propertyCount: number;
  outstandingBalance: number;
  createdAt: number;
}

/** A lead in the agency's pipeline. */
export interface LeadRecord {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  type: string;
  stage?: string;
  budgetMax?: number;
  currency?: Currency;
  kycStatus: string;
  agentName?: string;
  source: string;
  propertyTitle?: string;
  message?: string;
  status: string;
  /** Whether the lead became a customer record. */
  converted: boolean;
  createdAt: number;
}

/* -------------------------------------------------------------------------- */
/* Agent workspace                                                              */
/* -------------------------------------------------------------------------- */

/** A listing, as the agent sees it. */
export interface AgentProperty {
  id: string;
  title: string;
  status: string;
  availabilityStatus: string;
  transactionType: string;
  district: string;
  area?: string;
  rentAmount?: number;
  price?: number;
  currency: Currency;
  bedrooms: number;
  imageUrl?: string;
  inquiryCount: number;
  viewCount: number;
  publishedAt?: number;
  createdAt: number;
}

/** A customer, as the agent sees them. */
export interface AgentCustomer {
  id: string;
  fullName: string;
  email?: string;
  phone: string;
  type: string;
  stage?: string;
  budgetMin?: number;
  budgetMax?: number;
  currency?: Currency;
  kycStatus: string;
  inquiryCount: number;
  viewingCount: number;
  offerCount: number;
  lastActivityAt: number;
  createdAt: number;
}

/** An enquiry the agent has to answer. */
export interface AgentEnquiry {
  id: string;
  propertyId: string;
  propertyTitle: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  message: string;
  contactPreference: string;
  isRead: boolean;
  isResolved: boolean;
  /**
   * The agent who owns the listing the enquiry is about.
   *
   * It is the agent who is told first, so it is worth saying who that was.
   */
  agentName?: string;
  /**
   * The landlord who owns the listing, when there is one on file.
   *
   * The landlord is not told about an enquiry until the agent decides to tell
   * them, so their name is here for the agent to look at while they decide.
   */
  landlordName?: string;
  /**
   * When the agent told the landlord about this enquiry.
   *
   * Absent until they have. This is the record of the second half of the
   * conversation — the agent's half is automatic and leaves no such mark.
   */
  landlordNotifiedAt?: number;
  createdAt: number;
}

/** A viewing on the agent's diary. */
export interface AgentViewing {
  id: string;
  propertyId: string;
  propertyTitle: string;
  guestName: string;
  guestPhone: string;
  scheduledFor: number;
  slot: string;
  status: string;
  attended?: boolean;
  notes?: string;
  createdAt: number;
}

/** A follow-up task. */
export interface AgentFollowUp {
  id: string;
  bookingId: string;
  propertyTitle: string;
  guestName: string;
  note: string;
  outcome?: string;
  status: string;
  dueAt?: number;
  createdAt: number;
}

/** An offer being negotiated. */
export interface AgentOffer {
  id: string;
  propertyId: string;
  propertyTitle: string;
  customerName?: string;
  offeredBy: string;
  amount: number;
  currency: Currency;
  paymentPeriod?: string;
  status: string;
  conditions?: string;
  expiresAt?: number;
  createdAt: number;
}

/** A commission the agent has earned. */
export interface AgentCommission {
  id: string;
  propertyTitle?: string;
  type: string;
  basis: string;
  amount: number;
  currency: Currency;
  rate: number;
  status: string;
  dueDate?: number;
  paidAt?: number;
  createdAt: number;
}

/** How the agent is doing. */
export interface AgentPerformance {
  properties: number;
  enquiries: number;
  openEnquiries: number;
  viewingsThisMonth: number;
  completedViewings: number;
  offers: number;
  customers: number;
  commissionThisMonth: number;
  commissionTotal: number;
  commissionPending: number;
  conversionRate: MetricConversion;
  enquiryTrend: MetricTrend;
  viewingTrend: MetricTrend;
  agencyShare: number;
}

/** One agent's record, as their manager sees it. */
export interface AgentDetail {
  userId: string;
  fullName: string;
  email?: string;
  phone?: string;
  avatarUrl?: string;
  agencyRole: string;
  scope: string;
  isActive: boolean;
  joinedAt: number;
  properties: number;
  enquiries: number;
  openEnquiries: number;
  viewings: number;
  viewingsThisMonth: number;
  completedViewings: number;
  customers: number;
  commissions: {
    id: string;
    amount: number;
    currency: Currency;
    type: string;
    basis: string;
    rate: number;
    status: string;
    dueDate?: number;
    createdAt: number;
  }[];
  commissionEarned: number;
  commissionPending: number;
  conversionRate: MetricConversion;
}

/** Everything the agent's workspace shows. */
export interface AgentWorkspace {
  profile: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    avatarUrl?: string;
    title?: string;
    bio?: string;
    specialisations: string[];
    agencyId: string;
    agencyName: string;
    agencySlug: string;
    agencyVerified: boolean;
    agencyRole: string;
    scope: string;
    canManageListings: boolean;
    canManageTeam: boolean;
    isVerified: boolean;
    joinedAt: number;
  };
  properties: AgentProperty[];
  customers: AgentCustomer[];
  enquiries: AgentEnquiry[];
  viewings: AgentViewing[];
  followUps: AgentFollowUp[];
  offers: AgentOffer[];
  commissions: AgentCommission[];
  performance: AgentPerformance;
}

/* -------------------------------------------------------------------------- */
/* Transactions                                                                 */
/* -------------------------------------------------------------------------- */

/** The kind of deal a transaction is on. */
export type DealKind = 'rental' | 'purchase';

/** How far a deal has got. */
export type TransactionStage =
  | 'negotiating'
  | 'agreed'
  | 'documenting'
  | 'signing'
  | 'awaiting-payment'
  | 'completed'
  | 'cancelled';

/** One row of the agency's deal pipeline. */
export interface TransactionRecord {
  id: string;
  propertyId?: string;
  propertyTitle?: string;
  kind: DealKind;
  title: string;
  reference?: string;
  stage: TransactionStage;
  dealValue: number;
  currency: Currency;
  periodRent?: number;
  termMonths?: number;
  leadAgentId?: string;
  customerId?: string;
  completedAt?: number;
  cancelledAt?: number;
  cancellationReason?: string;
  createdAt: number;
  updatedAt: number;
}

/** An offer made on a listing. */
export interface NegotiationOffer {
  id: string;
  amount: number;
  currency: Currency;
  paymentPeriod?: string;
  termMonths?: number;
  depositAmount?: number;
  conditions?: string;
  offeredBy: string;
  status: string;
  sequence?: number;
  parentOfferId?: string;
  respondedByUserId?: string;
  respondedAt?: number;
  acceptedAt?: number;
  rejectionReason?: string;
  expiresAt?: number;
  createdAt: number;
}

/** One event in a negotiation's history. */
export interface NegotiationEvent {
  id: string;
  offerId?: string;
  type: string;
  amount?: number;
  currency?: Currency;
  actorUserId: string;
  actorName?: string;
  note?: string;
  createdAt: number;
}

/** The negotiation a deal came out of. */
export interface NegotiationThread {
  id: string;
  propertyId: string;
  customerId?: string;
  kind: DealKind;
  status: string;
  currentOfferId?: string;
  acceptedOfferId?: string;
  leadAgentId?: string;
  createdAt: number;
  updatedAt: number;
}

/** A document on an agreement. */
export interface AgreementDocumentRecord {
  id: string;
  agreementId: string;
  version: number;
  name: string;
  kind: string;
  status: string;
  fileName?: string;
  documentUrl?: string;
  content?: string;
  createdAt: number;
}

/** One party's signature on an agreement. */
export interface AgreementSignatureRecord {
  id: string;
  agreementId: string;
  party: string;
  order: number;
  signerName: string;
  signerEmail?: string;
  status: string;
  method: string;
  signedAt?: number;
  declinedAt?: number;
  declineReason?: string;
  createdAt: number;
}

/** The contract itself. */
export interface AgreementRecord {
  id: string;
  propertyId?: string;
  threadId?: string;
  offerId?: string;
  transactionId?: string;
  type: string;
  title: string;
  status: string;
  signatureStatus?: string;
  terms?: { label: string; value: string }[];
  version?: number;
  propertyAmount?: number;
  currency: Currency;
  documentUrl?: string;
  signedAt?: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
}

/** A payment on a deal. */
export interface TransactionPaymentRecord {
  id: string;
  transactionId: string;
  agreementId?: string;
  kind: string;
  amount: number;
  amountPaid: number;
  currency: Currency;
  status: string;
  dueDate?: number;
  paidAt?: number;
  method?: string;
  reference?: string;
  notes?: string;
  createdAt: number;
}

/** Everything the deal screen shows. */
export interface TransactionDetail {
  transaction: TransactionRecord;
  thread?: NegotiationThread | null;
  offers: NegotiationOffer[];
  events: NegotiationEvent[];
  agreement?: AgreementRecord | null;
  documents: AgreementDocumentRecord[];
  signatures: AgreementSignatureRecord[];
  payments: TransactionPaymentRecord[];
  commissions: CommissionLedgerRecord[];
}

/* -------------------------------------------------------------------------- */
/* Commissions                                                                  */
/* -------------------------------------------------------------------------- */

/** Who a share of a commission is for. */
export type CommissionBeneficiaryType =
  'platform' | 'agency' | 'lead-agent' | 'co-agent' | 'referral-partner';

/** Where a commission is in its lifecycle. */
export type CommissionStatus =
  'calculated' | 'pending-approval' | 'approved' | 'payable' | 'settled' | 'reversed';

/** One share of a commission. */
export interface CommissionBeneficiaryRecord {
  beneficiaryType: CommissionBeneficiaryType;
  shareType: 'percentage' | 'fixed';
  share: number;
  userId?: string;
  partnerId?: string;
  label?: string;
}

/** A rule: how much a kind of deal is worth, and who gets it. */
export interface CommissionRuleRecord {
  id: string;
  agencyId?: string;
  scope: 'platform' | 'agency';
  name: string;
  transactionKind: DealKind;
  basis: 'percentage-of-deal' | 'percentage-of-rent' | 'fixed';
  rate: number;
  fixedAmount?: number;
  minAmount?: number;
  maxAmount?: number;
  payoutDays: number;
  priority: number;
  isActive: boolean;
  effectiveFrom: number;
  effectiveTo?: number;
  beneficiaries: CommissionBeneficiaryRecord[];
  createdAt: number;
  updatedAt: number;
}

/** One row of the commission ledger. */
export interface CommissionLedgerRecord {
  id: string;
  agencyId: string;
  propertyId?: string;
  transactionId?: string;
  agreementId?: string;
  calculationId?: string;
  ruleId?: string;
  settlementId?: string;
  agentId?: string;
  partnerId?: string;
  type: string;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryLabel?: string;
  agentName?: string;
  partnerName?: string;
  basis: string;
  amount: number;
  rate: number;
  share?: number;
  shareType?: 'percentage' | 'fixed';
  currency: Currency;
  status: CommissionStatus;
  submittedAt?: number;
  approvedAt?: number;
  payableAt?: number;
  settledAt?: number;
  reversedAt?: number;
  reversalReason?: string;
  dueDate?: number;
  notes?: string;
  createdAt: number;
}

/** The totals a commission ledger adds up to. */
export interface CommissionTotals {
  count: number;
  totalAmount: number;
  byStatus: Record<CommissionStatus, number>;
  byBeneficiaryType: Record<CommissionBeneficiaryType, number>;
  outstandingAmount: number;
  settledAmount: number;
  reversedAmount: number;
}

/** The agency's commission dashboard. */
export interface CommissionDashboardSummary {
  totals: CommissionTotals;
  awaitingApproval: { count: number; amount: number };
  settlements: {
    draft: number;
    authorized: number;
    paid: number;
    outstandingAmount: number;
  };
}

/** A settlement statement. */
export interface SettlementRecord {
  id: string;
  agencyId: string;
  beneficiaryType: CommissionBeneficiaryType;
  agentId?: string;
  partnerId?: string;
  label?: string;
  periodStart: number;
  periodEnd: number;
  status: 'draft' | 'authorized' | 'paid' | 'void';
  lineItems: { commissionId: string; amount: number; propertyTitle?: string }[];
  totalAmount: number;
  currency: Currency;
  authorizedByUserId?: string;
  authorizedAt?: number;
  paidAt?: number;
  reference?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/** One line of a beneficiary's statement. */
export interface SettlementStatementLine {
  beneficiaryType: CommissionBeneficiaryType;
  userId?: string;
  partnerId?: string;
  label: string;
  count: number;
  amount: number;
  currency: Currency;
}

/** A beneficiary's own financial statement. */
export interface BeneficiaryStatement {
  statement: {
    lines: SettlementStatementLine[];
    totalAmount: number;
    currency: Currency;
  };
  totals: CommissionTotals;
  records: CommissionLedgerRecord[];
}

/** A referral partner the agency deals with. */
export interface ReferralPartnerRecord {
  id: string;
  agencyId: string;
  name: string;
  contactName?: string;
  email?: string;
  phone?: string;
  status: 'active' | 'paused' | 'ended';
  defaultShare?: number;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

/* -------------------------------------------------------------------------- */
/* The shapes the documents arrive in                                          */
/* -------------------------------------------------------------------------- */

/** A Convex document as it arrives over HTTP. */
export interface ConvexDoc {
  _id: string;
  _creationTime: number;
  [key: string]: unknown;
}

/** The shape a Convex agency arrives in. */
export type ConvexAgency = ConvexDoc & {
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
  listingCount?: number;
  agentCount?: number;
  createdAt: number;
  updatedAt: number;
};

/** The shape a Convex agent arrives in. */
export type ConvexAgent = ConvexDoc & {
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
  district?: District;
  listingCount?: number;
  createdAt: number;
};

/** The shape a Convex listing arrives in. */
export type ConvexListing = ConvexDoc & {
  status?: string;
  title: string;
  slug?: string;
  reference?: string;
  description?: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  price?: number;
  rentAmount?: number;
  /** What the agency charges for one viewing, in shillings. */
  viewingFee?: number;
  currency: Currency;
  paymentPeriod?: 'monthly' | 'quarterly' | 'semi-annual' | 'annual';
  negotiability: Negotiability;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  plotSizeSqm?: number;
  parkingSpaces: number;
  furnishing: FurnishingLevel;
  district: District;
  city?: string;
  area?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  availabilityStatus: AvailabilityStatus;
  availableFrom?: number;
  landlord?: { name: string; phone: string; email?: string };
  amenities: Amenity[];
  imageUrls: string[];
  imageThumbnailUrls?: string[];
  videoUrls: string[];
  viewCount: number;
  inquiryCount?: number;
  favoriteCount?: number;
  isFeatured: boolean;
  isVerified: boolean;
  verificationStatus: VerificationStatus;
  isArchived: boolean;
  publishedAt?: number;
  expiresAt?: number;
  createdAt: number;
  updatedAt: number;
  agency?: ConvexAgency | null;
  agent?: ConvexAgent | null;
};

/* -------------------------------------------------------------------------- */
/* Mapping                                                                    */
/* -------------------------------------------------------------------------- */

export function toAgencySummary(agency: ConvexAgency | AgencySummary): AgencySummary {
  const record = agency as Partial<ConvexAgency> & Partial<AgencySummary>;

  return {
    id: record.id ?? record._id ?? '',
    name: record.name ?? '',
    slug: record.slug ?? '',
    description: record.description,
    logoUrl: record.logoUrl,
    coverUrl: record.coverUrl,
    contactEmail: record.contactEmail ?? '',
    contactPhone: record.contactPhone ?? '',
    address: record.address,
    district: record.district,
    isVerified: record.isVerified ?? false,
    commissionRate: record.commissionRate ?? 0,
    listingCount: record.listingCount ?? 0,
    agentCount: record.agentCount ?? 0,
    createdAt: record.createdAt ?? 0,
    updatedAt: record.updatedAt ?? 0,
  };
}

export function toAgentSummary(agent: ConvexAgent | AgentSummary): AgentSummary {
  const record = agent as Partial<ConvexAgent> & Partial<AgentSummary>;

  return {
    id: record.id ?? record._id ?? '',
    name: record.name ?? '',
    slug: record.slug,
    title: record.title,
    bio: record.bio,
    specialisations: record.specialisations,
    avatarUrl: record.avatarUrl,
    email: record.email ?? '',
    phone: record.phone ?? '',
    isVerified: record.isVerified ?? false,
    agencyId: record.agencyId ?? '',
    agencyName: record.agencyName ?? '',
    agencySlug: record.agencySlug ?? '',
    agencyVerified: record.agencyVerified ?? false,
    district: record.district,
    listingCount: record.listingCount ?? 0,
    createdAt: record.createdAt ?? 0,
  };
}

export function toListingSummary(listing: ConvexListing): ListingSummary {
  return {
    id: listing._id,
    status: listing.status,
    // A listing created before slugs existed still needs a working URL.
    slug: listing.slug ?? listing._id,
    reference: listing.reference,
    title: listing.title,
    propertyType: listing.propertyType,
    transactionType: listing.transactionType,
    price: listing.price,
    rentAmount: listing.rentAmount,
    viewingFee: listing.viewingFee,
    currency: listing.currency ?? 'UGX',
    paymentPeriod: listing.paymentPeriod,
    negotiability: listing.negotiability ?? 'negotiable',
    bedrooms: listing.bedrooms,
    bathrooms: listing.bathrooms,
    sizeSqm: listing.sizeSqm,
    plotSizeSqm: listing.plotSizeSqm,
    parkingSpaces: listing.parkingSpaces ?? 0,
    furnishing: listing.furnishing ?? 'unfurnished',
    district: listing.district,
    city: listing.city,
    area: listing.area,
    address: listing.address,
    amenities: listing.amenities ?? [],
    imageUrls: listing.imageUrls ?? [],
    imageThumbnailUrls: listing.imageThumbnailUrls,
    videoUrls: listing.videoUrls ?? [],
    viewCount: listing.viewCount ?? 0,
    isFeatured: listing.isFeatured,
    isVerified: listing.isVerified,
    verificationStatus:
      listing.verificationStatus ?? (listing.isVerified ? 'verified' : 'unverified'),
    isArchived: listing.isArchived ?? false,
    availabilityStatus: listing.availabilityStatus ?? 'available-now',
    availableFrom: listing.availableFrom,
    publishedAt: listing.publishedAt,
    createdAt: listing.createdAt,
    agency: listing.agency ? toAgencySummary(listing.agency) : null,
    agent: listing.agent ? toAgentSummary(listing.agent) : null,
  };
}

export function toListingDetail(listing: ConvexListing): ListingDetail {
  return {
    ...toListingSummary(listing),
    description: listing.description ?? '',
    latitude: listing.latitude,
    longitude: listing.longitude,
    landlord: listing.landlord,
    inquiryCount: listing.inquiryCount ?? 0,
    favoriteCount: listing.favoriteCount ?? 0,
    updatedAt: listing.updatedAt,
    expiresAt: listing.expiresAt,
  };
}

/* -------------------------------------------------------------------------- */
/* Sorting and filtering the development fixtures                            */
/* -------------------------------------------------------------------------- */

export function matchesSampleFilters(listing: ListingDetail, filters: ListingFilters): boolean {
  if (filters.district && listing.district !== filters.district) return false;

  if (filters.city && listing.city?.toLowerCase() !== filters.city.toLowerCase()) return false;

  if (filters.area && listing.area?.toLowerCase() !== filters.area.toLowerCase()) return false;

  if (filters.propertyType && listing.propertyType !== filters.propertyType) return false;

  if (filters.propertyTypes?.length && !filters.propertyTypes.includes(listing.propertyType)) {
    return false;
  }

  if (filters.transactionType && listing.transactionType !== filters.transactionType) return false;
  if (filters.bedrooms !== undefined && listing.bedrooms < filters.bedrooms) return false;
  if (filters.bathrooms !== undefined && listing.bathrooms < filters.bathrooms) return false;
  if (filters.agencyId && listing.agency?.id !== filters.agencyId) return false;
  if (filters.agentId && listing.agent?.id !== filters.agentId) return false;
  if (filters.isFeatured !== undefined && listing.isFeatured !== filters.isFeatured) return false;
  if (filters.verifiedOnly && !listing.isVerified) return false;
  if (filters.availableNow && listing.availabilityStatus !== 'available-now') return false;

  if (filters.availableFrom !== undefined) {
    const from = listing.availableFrom ?? 0;
    if (from < filters.availableFrom) return false;
  }

  if (filters.furnishing) {
    const rank: Record<FurnishingLevel, number> = {
      unfurnished: 0,
      'semi-furnished': 1,
      furnished: 2,
    };
    if (rank[listing.furnishing] < rank[filters.furnishing]) return false;
  }

  // The price bounds whatever the listing is asking for.
  const asking = listing.transactionType === 'rent' ? listing.rentAmount : listing.price;

  if (filters.minPrice !== undefined && (asking ?? 0) < filters.minPrice) return false;
  if (filters.maxPrice !== undefined && (asking ?? 0) > filters.maxPrice) return false;

  if (filters.minRent !== undefined && (listing.rentAmount ?? 0) < filters.minRent) return false;
  if (filters.maxRent !== undefined && (listing.rentAmount ?? 0) > filters.maxRent) return false;

  if (filters.amenities && filters.amenities.length > 0) {
    const owned = new Set(listing.amenities);
    if (!filters.amenities.every((amenity) => owned.has(amenity))) return false;
  }

  if (filters.bounds) {
    if (listing.latitude === undefined || listing.longitude === undefined) return false;
    const { north, south, east, west } = filters.bounds;
    if (listing.latitude > north || listing.latitude < south) return false;
    if (listing.longitude > east || listing.longitude < west) return false;
  }

  if (filters.search) {
    const needle = filters.search.toLowerCase();
    const haystack = [
      listing.title,
      listing.description,
      listing.area,
      listing.city,
      listing.address,
      listing.reference,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(needle)) return false;
  }

  return true;
}

export function sortSampleListings(
  items: ListingDetail[],
  sort: ListingFilters['sort'],
): ListingDetail[] {
  const sorted = [...items];
  const priceOf = (listing: ListingDetail) =>
    listing.transactionType === 'rent' ? (listing.rentAmount ?? 0) : (listing.price ?? 0);

  switch (sort) {
    case 'price-asc':
      return sorted.sort((a, b) => priceOf(a) - priceOf(b));
    case 'price-desc':
      return sorted.sort((a, b) => priceOf(b) - priceOf(a));
    case 'popular':
      return sorted.sort(
        (a, b) => b.viewCount + b.favoriteCount * 3 - (a.viewCount + a.favoriteCount * 3),
      );
    case 'featured':
      return sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    case 'largest':
      return sorted.sort((a, b) => (b.sizeSqm ?? 0) - (a.sizeSqm ?? 0));
    case 'most-bedrooms':
      return sorted.sort((a, b) => b.bedrooms - a.bedrooms || b.bathrooms - a.bathrooms);
    case 'newest':
    default:
      return sorted.sort((a, b) => (b.publishedAt ?? b.createdAt) - (a.publishedAt ?? a.createdAt));
  }
}
