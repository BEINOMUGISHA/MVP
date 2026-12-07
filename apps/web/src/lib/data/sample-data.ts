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
} from '@webinfo-net/shared';

import type {
  AgencySummary,
  AgentSummary,
  ListingDetail,
  PopularLocation,
  PropertyCategory,
  PublicStats,
} from './types';

/**
 * DEVELOPMENT FIXTURES — not production listings.
 *
 * These records exist so the public site can be built, reviewed and tested
 * before a Convex deployment is available. They are realistic enough to
 * exercise the layouts (Kampala neighbourhoods, realistic shilling prices,
 * plausible amenity sets) but every one of them is invented.
 *
 * The interface labels anything sourced from this file: listings carry
 * `isVerified: false`, and every page that renders them shows a notice that
 * the site is running on sample data. When `NEXT_PUBLIC_CONVEX_URL` is set,
 * the repository serves live records instead and none of this is shown.
 */

const DAY = 24 * 60 * 60 * 1000;

/** Anchor for relative timestamps, evaluated once per server process. */
const NOW = Date.now();

const daysAgo = (days: number) => NOW - days * DAY;

interface SampleAgency extends Omit<AgencySummary, 'listingCount' | 'agentCount'> {
  listingCount: number;
  agentCount: number;
}

export const SAMPLE_AGENCIES: SampleAgency[] = [
  {
    id: 'agency-beinom',
    name: 'Beinom Properties',
    slug: 'beinom-properties',
    description:
      'A family-run Kampala agency focused on residential rentals in Ntinda, Kireka and Kasangati. We have managed more than 400 tenancies since 2014 and answer every call from an agent, not a call centre.',
    coverUrl: '/images/agencies/agency-01.webp',
    logoUrl: '/images/agencies/agency-01.webp',
    contactEmail: 'hello@beinomproperties.ug',
    contactPhone: '+256772184500',
    address: 'Plot 14, Ntinda Shopping Complex, Kampala',
    district: 'Kampala',
    isVerified: true,
    commissionRate: 5,
    listingCount: 6,
    agentCount: 3,
    createdAt: daysAgo(2190),
    updatedAt: daysAgo(3),
  },
  {
    id: 'agency-kampala-living',
    name: 'Kampala Living',
    slug: 'kampala-living',
    description:
      'Serviced apartments and short-let apartments across Kololo, Nakasero and Makindye. Transparent pricing, utilities included where stated, and a maintenance team that responds within a day.',
    coverUrl: '/images/agencies/agency-02.webp',
    logoUrl: '/images/agencies/agency-02.webp',
    contactEmail: 'reservations@kampalaliving.ug',
    contactPhone: '+256414772900',
    address: 'Crown Towers, Plot 8, Kintu Road, Kampala',
    district: 'Kampala',
    isVerified: true,
    commissionRate: 6,
    listingCount: 5,
    agentCount: 3,
    createdAt: daysAgo(1640),
    updatedAt: daysAgo(6),
  },
  {
    id: 'agency-mengo',
    name: 'Mengo Estates',
    slug: 'mengo-estates',
    description:
      'Commercial property specialists — shops, offices and warehouses on Kampala’s main trading streets and the ring road. Valuations, rent collection and lease administration under one roof.',
    coverUrl: '/images/agencies/agency-03.webp',
    logoUrl: '/images/agencies/agency-03.webp',
    contactEmail: 'commercial@mengoestates.ug',
    contactPhone: '+256772630118',
    address: 'Nakasero Road, opposite the Municipal Market, Kampala',
    district: 'Kampala',
    isVerified: true,
    commissionRate: 4.5,
    listingCount: 5,
    agentCount: 2,
    createdAt: daysAgo(2600),
    updatedAt: daysAgo(11),
  },
  {
    id: 'agency-nakato',
    name: 'Nakato Realty',
    slug: 'nakato-realty',
    description:
      'Residential sales and long leases in Wakiso and the Kampala northern suburbs. Every title we handle is searched at the Lands Commission before a client is asked to pay a deposit.',
    coverUrl: '/images/agencies/agency-04.webp',
    logoUrl: '/images/agencies/agency-04.webp',
    contactEmail: 'info@nakatorealty.ug',
    contactPhone: '+256751440236',
    address: 'Kira Road, Bugolobi, Kampala',
    district: 'Kampala',
    isVerified: true,
    commissionRate: 5,
    listingCount: 4,
    agentCount: 2,
    createdAt: daysAgo(1180),
    updatedAt: daysAgo(9),
  },
  {
    id: 'agency-munyonyo',
    name: 'Munyonyo Property Group',
    slug: 'munyonyo-property-group',
    description:
      'Lakeside homes, holiday lets and off-plan developments in Munyonyo, Kisaizi and Entebbe. We work with developers from the first site visit to the final key handover.',
    coverUrl: '/images/agencies/agency-01.webp',
    logoUrl: '/images/agencies/agency-01.webp',
    contactEmail: 'hello@munyonyoproperty.ug',
    contactPhone: '+256704881277',
    address: 'Munyonyo Road, near the Kampala Yacht Club, Entebbe',
    district: 'Wakiso',
    isVerified: false,
    commissionRate: 5.5,
    listingCount: 3,
    agentCount: 2,
    createdAt: daysAgo(740),
    updatedAt: daysAgo(21),
  },
  {
    id: 'agency-highlands',
    name: 'Highlands Property Partners',
    slug: 'highlands-property-partners',
    description:
      'Land, plots and farmland in Wakiso, Nakaseke and Hoima. Title searches, boundary surveys and the paperwork that turns a piece of land into a sale you can be proud of.',
    coverUrl: '/images/agencies/agency-02.webp',
    logoUrl: '/images/agencies/agency-02.webp',
    contactEmail: 'land@highlandsproperty.ug',
    contactPhone: '+256787220164',
    address: 'Kampala Road, Hoima',
    district: 'Hoima',
    isVerified: true,
    commissionRate: 4,
    listingCount: 4,
    agentCount: 2,
    createdAt: daysAgo(1950),
    updatedAt: daysAgo(14),
  },
];

export const SAMPLE_AGENTS: AgentSummary[] = [
  {
    id: 'agent-natasha',
    name: 'Natasha Namujjo',
    slug: 'natasha-namujjo',
    title: 'Head of Lettings',
    bio: 'I have matched more than 300 tenants with homes in Ntinda and Kireka since 2016, and I still walk every property myself before I put it on the market.',
    specialisations: ['Residential rentals', 'Ntinda', 'Kireka'],
    email: 'natasha@beinomproperties.ug',
    phone: '+256772184500',
    isVerified: true,
    agencyId: 'agency-beinom',
    agencyName: 'Beinom Properties',
    agencySlug: 'beinom-properties',
    agencyVerified: true,
    listingCount: 3,
    createdAt: daysAgo(2190),
  },
  {
    id: 'agent-daniel',
    name: 'Daniel Okello',
    slug: 'daniel-okello',
    title: 'Senior Consultant',
    bio: 'Commercial leasing and sales specialist. If a shop or an office is what you need, I will tell you honestly whether the location is worth the rent.',
    specialisations: ['Commercial', 'Shops', 'Offices'],
    email: 'daniel@mengoestates.ug',
    phone: '+256772630118',
    isVerified: true,
    agencyId: 'agency-mengo',
    agencyName: 'Mengo Estates',
    agencySlug: 'mengo-estates',
    agencyVerified: true,
    listingCount: 3,
    createdAt: daysAgo(2600),
  },
  {
    id: 'agent-grace',
    name: 'Grace Achieng',
    slug: 'grace-achieng',
    title: 'Serviced Apartment Manager',
    bio: 'I look after the Kampala Living portfolio — guest arrivals, maintenance and the small details that decide whether someone comes back.',
    specialisations: ['Serviced apartments', 'Short lets', 'Kololo'],
    email: 'grace@kampalaliving.ug',
    phone: '+256414772900',
    isVerified: true,
    agencyId: 'agency-kampala-living',
    agencyName: 'Kampala Living',
    agencySlug: 'kampala-living',
    agencyVerified: true,
    listingCount: 2,
    createdAt: daysAgo(1640),
  },
  {
    id: 'agent-isaac',
    name: 'Isaac Wandera',
    slug: 'isaac-wandera',
    title: 'Land and Title Consultant',
    bio: 'Fifteen years in land administration, the last six with the Lands Commission. I search the title myself before anyone pays a deposit.',
    specialisations: ['Land', 'Title searches', 'Wakiso'],
    email: 'isaac@highlandsproperty.ug',
    phone: '+256787220164',
    isVerified: true,
    agencyId: 'agency-highlands',
    agencyName: 'Highlands Property Partners',
    agencySlug: 'highlands-property-partners',
    agencyVerified: true,
    listingCount: 3,
    createdAt: daysAgo(1950),
  },
  {
    id: 'agent-peter',
    name: 'Peter Mukasa',
    slug: 'peter-mukasa',
    title: 'Sales Consultant',
    bio: 'Residential sales in Kampala and the northern suburbs. I handle everything from the first viewing through to the title transfer.',
    specialisations: ['Residential sales', 'Kawempe', 'Kasangati'],
    email: 'peter@nakatorealty.ug',
    phone: '+256751440236',
    isVerified: true,
    agencyId: 'agency-nakato',
    agencyName: 'Nakato Realty',
    agencySlug: 'nakato-realty',
    agencyVerified: true,
    listingCount: 2,
    createdAt: daysAgo(1180),
  },
  {
    id: 'agent-beatrice',
    name: 'Beatrice Kirabo',
    slug: 'beatrice-kirabo',
    title: 'Viewing Coordinator',
    bio: 'I schedule the viewings. You will get a confirmed pass and a time slot, not a promise that someone will call you back.',
    specialisations: ['Viewings', 'Kampala'],
    email: 'beatrice@beinomproperties.ug',
    phone: '+256773118902',
    isVerified: false,
    agencyId: 'agency-beinom',
    agencyName: 'Beinom Properties',
    agencySlug: 'beinom-properties',
    agencyVerified: true,
    listingCount: 0,
    createdAt: daysAgo(900),
  },
  {
    id: 'agent-samuel',
    name: 'Samuel Kato',
    slug: 'samuel-kato',
    title: 'Commercial Manager',
    bio: 'Warehouses, industrial space and the logistics corridors along the ring road. I work with landlords who want their space occupied and tenants who want a sane clause.',
    specialisations: ['Industrial', 'Warehouse', 'Ring road'],
    email: 'samuel@mengoestates.ug',
    phone: '+256752208914',
    isVerified: true,
    agencyId: 'agency-mengo',
    agencyName: 'Mengo Estates',
    agencySlug: 'mengo-estates',
    agencyVerified: true,
    listingCount: 2,
    createdAt: daysAgo(2100),
  },
  {
    id: 'agent-fiona',
    name: 'Fiona Nakintu',
    slug: 'fiona-nakintu',
    title: 'Lakeside Properties Advisor',
    bio: 'Homes around the lake — Munyonyo, Kisaizi, Entebbe. I help buyers understand what the water does to a maintenance bill before they sign.',
    specialisations: ['Waterfront', 'Munyonyo', 'Entebbe'],
    email: 'fiona@munyonyoproperty.ug',
    phone: '+256704881277',
    isVerified: false,
    agencyId: 'agency-munyonyo',
    agencyName: 'Munyonyo Property Group',
    agencySlug: 'munyonyo-property-group',
    agencyVerified: false,
    listingCount: 2,
    createdAt: daysAgo(740),
  },
  {
    id: 'agent-ernest',
    name: 'Ernest Byaruhanga',
    slug: 'ernest-byaruhanga',
    title: 'Director',
    bio: 'Twenty years in Ugandan property. I still do the site visits because a boundary marker is easier to argue about in person than on paper.',
    specialisations: ['Land', 'Farmland', 'Hoima'],
    email: 'ernest@highlandsproperty.ug',
    phone: '+256703399127',
    isVerified: true,
    agencyId: 'agency-highlands',
    agencyName: 'Highlands Property Partners',
    agencySlug: 'highlands-property-partners',
    agencyVerified: true,
    listingCount: 1,
    createdAt: daysAgo(1950),
  },
  {
    id: 'agent-linda',
    name: 'Linda Katusiime',
    slug: 'linda-katusiime',
    title: 'Apartment Consultant',
    bio: 'Apartments and townhouses for rent and sale across Kololo and Nakasero. I deal in the fine print — service charges, levies and parking allocation.',
    specialisations: ['Apartments', 'Kololo', 'Nakasero'],
    email: 'linda@kampalaliving.ug',
    phone: '+256772118340',
    isVerified: true,
    agencyId: 'agency-kampala-living',
    agencyName: 'Kampala Living',
    agencySlug: 'kampala-living',
    agencyVerified: true,
    listingCount: 3,
    createdAt: daysAgo(1500),
  },
];

// An agent is based wherever their agency is based.
for (const agent of SAMPLE_AGENTS) {
  const parent = SAMPLE_AGENCIES.find((item) => item.id === agent.agencyId);
  agent.district = parent?.district;
}

function agency(slug: string): AgencySummary {
  const found = SAMPLE_AGENCIES.find((item) => item.slug === slug);
  if (!found) throw new Error(`Unknown sample agency: ${slug}`);
  return found;
}

function agent(id: string): AgentSummary {
  const found = SAMPLE_AGENTS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown sample agent: ${id}`);
  return found;
}

interface SampleListing {
  slug: string;
  title: string;
  description: string;
  propertyType: PropertyType;
  transactionType: TransactionType;
  price?: number;
  rentAmount?: number;
  paymentPeriod?: PaymentPeriod;
  currency?: Currency;
  negotiability?: Negotiability;
  bedrooms: number;
  bathrooms: number;
  sizeSqm?: number;
  plotSizeSqm?: number;
  parkingSpaces?: number;
  furnishing?: FurnishingLevel;
  district: District;
  city?: string;
  area: string;
  address: string;
  latitude: number;
  longitude: number;
  availabilityStatus?: AvailabilityStatus;
  landlord?: { name: string; phone: string; email?: string };
  amenities: Amenity[];
  images: string[];
  videos?: string[];
  viewCount: number;
  isFeatured: boolean;
  publishedDaysAgo: number;
  agencySlug: string;
  agentId: string;
}

const SAMPLE_LISTINGS: SampleListing[] = [
  {
    slug: '3-bedroom-house-for-rent-ntinda-kampala',
    title: '3 Bedroom House for Rent in Ntinda',
    description:
      'A well-kept family house on a quiet road in Ntinda, five minutes from the Ntinda Shopping Complex. The compound is fully fenced with a locked gate, there is water from the municipal mains plus a borehole for backup, and a covered parking space for one car. The compound is shared with two other houses, and the owner lives on site, which means someone is always around. The kitchen has been refitted with a granite worktop and there is enough room for a table and chairs. Pets are welcome, and the neighbourhood has both a primary school and a pharmacy within walking distance.',
    propertyType: 'house',
    transactionType: 'rent',
    rentAmount: 1_200_000,
    paymentPeriod: 'monthly',
    bedrooms: 3,
    bathrooms: 2,
    sizeSqm: 180,
    district: 'Kampala',
    area: 'Ntinda',
    address: 'Plot 42, off Ntinda Road, Kampala',
    latitude: 0.3476,
    longitude: 32.6031,
    amenities: [
      'fenced',
      'parking',
      'borehole',
      'water',
      'electricity',
      'garden',
      'servants-quarters',
    ],
    images: [
      '/images/properties/property-01.webp',
      '/images/properties/property-04.webp',
      '/images/properties/property-13.webp',
    ],
    viewCount: 1284,
    isFeatured: true,
    publishedDaysAgo: 2,
    agencySlug: 'beinom-properties',
    agentId: 'agent-natasha',
  },
  {
    slug: '2-bedroom-serviced-apartment-kololo-kampala',
    title: '2 Bedroom Serviced Apartment in Kololo',
    description:
      'A bright, fully furnished two-bedroom apartment in a managed block in Kololo, five minutes from the ACAC and with fibre already installed. Water, electricity and weekly cleaning are included in the rent, so there is no bill shock at the end of the month. The building has a lift, a standby generator, a gym on the third floor and secure parking for one vehicle. The building is managed on site by Kampala Living, which means maintenance requests are handled by someone in the building rather than a phone line.',
    propertyType: 'serviced-apartment',
    transactionType: 'rent',
    rentAmount: 2_450_000,
    paymentPeriod: 'monthly',
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 96,
    district: 'Kampala',
    area: 'Kololo',
    address: 'Crown Towers, Kintu Road, Kololo, Kampala',
    latitude: 0.3047,
    longitude: 32.5919,
    amenities: [
      'gym',
      'elevator',
      'standby-generator',
      'security-guard',
      'parking',
      'air-conditioning',
      'internet',
      'water',
      'electricity',
    ],
    images: [
      '/images/properties/property-02.webp',
      '/images/properties/property-14.webp',
      '/images/properties/property-15.webp',
    ],
    viewCount: 2140,
    isFeatured: true,
    publishedDaysAgo: 1,
    agencySlug: 'kampala-living',
    agentId: 'agent-linda',
  },
  {
    slug: 'commercial-shop-for-sale-kisementi-kampala',
    title: 'Commercial Shop for Sale in Kisementi',
    description:
      'A freehold commercial shop on the Kisementi main road, currently trading as a pharmacy but open to any use. The unit measures about 220 square metres across a ground floor and a mezzanine, with a stockroom and a rear door for deliveries. It sits directly on the road with parking for three vehicles at the front and a generator that comes with the building. Title is a freehold registered at the Lands Commission and the search has been done — the copy is available on request before you commit to anything.',
    propertyType: 'commercial-shop',
    transactionType: 'sale',
    price: 285_000_000,
    bedrooms: 0,
    bathrooms: 1,
    sizeSqm: 220,
    district: 'Kampala',
    area: 'Kisementi',
    address: 'Kisementi Main Road, opposite the petrol station, Kampala',
    latitude: 0.3489,
    longitude: 32.5736,
    amenities: ['parking', 'electricity', 'water', 'security-guard'],
    images: ['/images/properties/property-03.webp', '/images/properties/property-23.webp'],
    viewCount: 986,
    isFeatured: true,
    publishedDaysAgo: 5,
    agencySlug: 'mengo-estates',
    agentId: 'agent-daniel',
  },
  {
    slug: '4-bedroom-bungalow-for-rent-bugolobi-kampala',
    title: '4 Bedroom Bungalow for Rent in Bugolobi',
    description:
      'A spacious single-storey bungalow in Bugolobi on a crescent of similar homes. Four bedrooms, all with fitted wardrobes, a large family room and a separate dining area. The compound is walled and gated, with a borehole, a solar backup system and a covered porch that catches the breeze. The servants quarters are separate from the main house. The owner is moving to Entebbe and the property is being let unfurnished, though the fridge, cooker and washing machine can be left behind at no extra charge.',
    propertyType: 'bungalow',
    transactionType: 'rent',
    rentAmount: 3_200_000,
    paymentPeriod: 'monthly',
    bedrooms: 4,
    bathrooms: 3,
    sizeSqm: 260,
    district: 'Kampala',
    area: 'Bugolobi',
    address: 'Plot 7, Kira Road, Bugolobi, Kampala',
    latitude: 0.3379,
    longitude: 32.6108,
    amenities: [
      'fenced',
      'borehole',
      'solar',
      'parking',
      'servants-quarters',
      'tiles',
      'garden',
      'security-guard',
    ],
    images: [
      '/images/properties/property-06.webp',
      '/images/properties/property-16.webp',
      '/images/properties/property-11.webp',
    ],
    viewCount: 1633,
    isFeatured: false,
    publishedDaysAgo: 4,
    agencySlug: 'nakato-realty',
    agentId: 'agent-peter',
  },
  {
    slug: '1-bedroom-flat-for-rent-nakasero-kampala',
    title: '1 Bedroom Flat for Rent in Nakasero',
    description:
      'A neat one-bedroom flat on the third floor of a small, well-kept block in Nakasero, with a lift and secure parking. The living room opens onto a small private balcony with a view over the rooftops towards the lake. The kitchen has a fitted cooker, fridge and a washing machine under the counter. Service charge is included in the monthly rent, which is rarer than it should be in this part of Kampala.',
    propertyType: 'flat',
    transactionType: 'rent',
    rentAmount: 1_450_000,
    paymentPeriod: 'monthly',
    bedrooms: 1,
    bathrooms: 1,
    sizeSqm: 62,
    district: 'Kampala',
    area: 'Nakasero',
    address: 'Plot 22, Nakasero Road, Kampala',
    latitude: 0.3166,
    longitude: 32.5966,
    amenities: [
      'elevator',
      'security-guard',
      'parking',
      'balcony',
      'water',
      'electricity',
      'internet',
    ],
    images: ['/images/properties/property-05.webp', '/images/properties/property-15.webp'],
    viewCount: 742,
    isFeatured: false,
    publishedDaysAgo: 3,
    agencySlug: 'kampala-living',
    agentId: 'agent-linda',
  },
  {
    slug: '5-acre-land-for-sale-wakiso-hoima-road',
    title: '5 Acre Land for Sale off Hoima Road',
    description:
      'Five acres of fertile red soil with a clean title, on the Hoima Road about 30 kilometres from Kampala. The parcel is level, has a borehole with plenty of water and is bordered on one side by a seasonal stream. Access is by a graded road that stays passable in the rains. It has been used for maize and beans and is cleared and ready for development. The title is a freehold registered at the Lands Commission in Hoima, and the survey and search documents are available for inspection.',
    propertyType: 'land',
    transactionType: 'sale',
    price: 145_000_000,
    bedrooms: 0,
    bathrooms: 0,
    plotSizeSqm: 20_230,
    district: 'Wakiso',
    area: 'Hoima Road',
    address: 'Plot 62, Hoima Road, Wakiso District',
    latitude: 0.5856,
    longitude: 32.3314,
    amenities: ['water', 'borehole'],
    images: ['/images/properties/property-21.webp', '/images/properties/property-22.webp'],
    viewCount: 1502,
    isFeatured: true,
    publishedDaysAgo: 7,
    agencySlug: 'highlands-property-partners',
    agentId: 'agent-isaac',
  },
  {
    slug: 'office-space-for-rent-kololo-kampala',
    title: 'Office Space for Rent in Kololo',
    description:
      'An open-plan office suite of about 320 square metres on the ground floor of a commercial building in Kololo, with a separate boardroom, two offices and a server room. The space has three phase power, a dedicated parking bay for each desk and a fibre line already installed. It suits a small team of up to twenty people. The building is on a quiet street off Kololo Hill Drive, with a car wash and a pharmacy on the same block.',
    propertyType: 'office-space',
    transactionType: 'rent',
    rentAmount: 5_400_000,
    paymentPeriod: 'monthly',
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 320,
    district: 'Kampala',
    area: 'Kololo',
    address: 'Plot 5, Kololo Hill Drive, Kampala',
    latitude: 0.3072,
    longitude: 32.5851,
    amenities: [
      'parking',
      'standby-generator',
      'security-guard',
      'internet',
      'electricity',
      'water',
      'air-conditioning',
    ],
    images: ['/images/properties/property-23.webp', '/images/properties/property-17.webp'],
    viewCount: 618,
    isFeatured: false,
    publishedDaysAgo: 6,
    agencySlug: 'mengo-estates',
    agentId: 'agent-daniel',
  },
  {
    slug: '2-bedroom-apartment-for-sale-kasangati-kampala',
    title: '2 Bedroom Apartment for Sale in Kasangati',
    description:
      'A two-bedroom apartment in a completed block in Kasangati, sold with a title and a tenant already in place paying 900,000 shillings a month. The building has a borehole, a stand-by generator, a guard house and parking. The buyer takes over the tenancy or receives notice to vacate — the current tenant has indicated they would be interested in staying on. Service charge is 65,000 shillings a month.',
    propertyType: 'apartment',
    transactionType: 'sale',
    price: 165_000_000,
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 88,
    district: 'Kampala',
    area: 'Kasangati',
    address: 'Plot 30, Kasangati Hill Drive, Kampala',
    latitude: 0.3716,
    longitude: 32.6138,
    amenities: [
      'fenced',
      'borehole',
      'standby-generator',
      'security-guard',
      'parking',
      'water',
      'electricity',
    ],
    images: ['/images/properties/property-07.webp', '/images/properties/property-12.webp'],
    viewCount: 1120,
    isFeatured: false,
    publishedDaysAgo: 8,
    agencySlug: 'nakato-realty',
    agentId: 'agent-peter',
  },
  {
    slug: 'warehouse-for-rent-ring-road-kampala',
    title: 'Warehouse for Rent on the Ring Road',
    description:
      'A 1,400 square metre warehouse on the ring road with a covered loading bay, three-phase power and room for twelve trucks. The yard is walled and can be locked, which matters more than it sounds on this road. Office and ablution blocks are at the rear. The building was used as a distribution centre and the racking is still in place, though it can be removed on negotiation.',
    propertyType: 'warehouse',
    transactionType: 'rent',
    rentAmount: 12_000_000,
    paymentPeriod: 'monthly',
    bedrooms: 0,
    bathrooms: 2,
    sizeSqm: 1_400,
    district: 'Kampala',
    area: 'Ring Road',
    address: 'Plot 91, Ring Road, Wakiso District',
    latitude: 0.3121,
    longitude: 32.4412,
    amenities: ['parking', 'standby-generator', 'fenced', 'security-guard', 'electricity', 'water'],
    images: ['/images/properties/property-24.webp', '/images/properties/property-10.webp'],
    viewCount: 431,
    isFeatured: false,
    publishedDaysAgo: 12,
    agencySlug: 'mengo-estates',
    agentId: 'agent-samuel',
  },
  {
    slug: '4-bedroom-house-for-sale-muyago-kampala',
    title: '4 Bedroom House for Sale in Muyago',
    description:
      'A four-bedroom family house on a plot of 600 square metres in Muyago, built in 2019 and in excellent condition throughout. The ground floor has a reception, a dining room, a modern kitchen with a walk-in pantry and a family room opening onto the garden. Upstairs are four bedrooms, two with en-suite bathrooms. The plot is walled with a gate, and the compound has space for two cars plus a borehole and a solar system. The title is a leasehold registered at the Lands Commission and is assignable.',
    propertyType: 'house',
    transactionType: 'sale',
    price: 620_000_000,
    bedrooms: 4,
    bathrooms: 4,
    sizeSqm: 320,
    plotSizeSqm: 600,
    district: 'Kampala',
    area: 'Muyago',
    address: 'Plot 16, Muyago Hill, Kampala',
    latitude: 0.3359,
    longitude: 32.5786,
    amenities: [
      'fenced',
      'borehole',
      'solar',
      'parking',
      'garden',
      'tiles',
      'servants-quarters',
      'security-guard',
    ],
    images: [
      '/images/properties/property-08.webp',
      '/images/properties/property-09.webp',
      '/images/properties/property-18.webp',
    ],
    viewCount: 2477,
    isFeatured: true,
    publishedDaysAgo: 3,
    agencySlug: 'beinom-properties',
    agentId: 'agent-natasha',
  },
  {
    slug: 'studio-apartment-for-rent-kawempe-kampala',
    title: 'Studio Apartment for Rent in Kawempe',
    description:
      'A compact studio in Kawempe, ideal for a single professional or a couple. It has a separate kitchen, a proper bathroom with a shower and a small balcony. The compound is shared but well kept, and there is parking for one car. Water is from the mains and there is a stand-by tank for outages. Five minutes on foot to the Kawempe trading centre and the bypass.',
    propertyType: 'flat',
    transactionType: 'rent',
    rentAmount: 650_000,
    paymentPeriod: 'monthly',
    bedrooms: 0,
    bathrooms: 1,
    sizeSqm: 38,
    district: 'Kampala',
    area: 'Kawempe',
    address: 'Plot 3, Kawempe Road, Kampala',
    latitude: 0.3607,
    longitude: 32.5874,
    amenities: ['parking', 'balcony', 'water', 'electricity', 'security-guard'],
    images: ['/images/properties/property-10.webp', '/images/properties/property-05.webp'],
    viewCount: 894,
    isFeatured: false,
    publishedDaysAgo: 2,
    agencySlug: 'beinom-properties',
    agentId: 'agent-beatrice',
  },
  {
    slug: '3-bedroom-townhouse-for-rent-kisubi-wakiso',
    title: '3 Bedroom Townhouse for Rent in Kisubi',
    description:
      'A three-bedroom townhouse in a gated development in Kisubi, close to the Entebbe road. The ground floor has a covered car port, a guest cloakroom and an open kitchen and lounge; upstairs are three bedrooms, the master with an en-suite. There is a borehole, a stand-by generator for the whole estate and a community pool. The estate has a guard house and the rent includes security.',
    propertyType: 'townhouse',
    transactionType: 'rent',
    rentAmount: 2_100_000,
    paymentPeriod: 'monthly',
    bedrooms: 3,
    bathrooms: 3,
    sizeSqm: 165,
    district: 'Wakiso',
    area: 'Kisubi',
    address: 'Plot 45, Kisubi-Entebbe Road, Wakiso District',
    latitude: 0.1069,
    longitude: 32.5219,
    amenities: [
      'fenced',
      'gym',
      'borehole',
      'standby-generator',
      'security-guard',
      'parking',
      'water',
      'electricity',
      'tiles',
    ],
    images: ['/images/properties/property-11.webp', '/images/properties/property-20.webp'],
    viewCount: 1710,
    isFeatured: true,
    publishedDaysAgo: 9,
    agencySlug: 'munyonyo-property-group',
    agentId: 'agent-fiona',
  },
  {
    slug: '3-acre-plot-for-sale-nakaseke',
    title: '3 Acre Plot for Sale in Nakaseke',
    description:
      'Three acres of gently sloping land in Nakaseke, bordering a tarmac road and with an electricity connection already at the boundary. The plot is suitable for a farmhouse with a small orchard or for subdivision into four or five half-acre titles, subject to the local planning authority. Documents available: title, search, survey and a stamped valuation. Buyers are welcome to inspect at any time with notice.',
    propertyType: 'plot',
    transactionType: 'sale',
    price: 78_000_000,
    bedrooms: 0,
    bathrooms: 0,
    plotSizeSqm: 12_140,
    district: 'Nakaseke',
    area: 'Nakaseke',
    address: 'Plot 118, Hoima Road, Nakaseke District',
    latitude: 0.7154,
    longitude: 32.2109,
    amenities: ['electricity'],
    images: ['/images/properties/property-22.webp'],
    viewCount: 673,
    isFeatured: false,
    publishedDaysAgo: 14,
    agencySlug: 'highlands-property-partners',
    agentId: 'agent-ernest',
  },
  {
    slug: '2-bedroom-cottage-for-rent-munyonyo-wakiso',
    title: '2 Bedroom Cottage for Rent in Munyonyo',
    description:
      'A two-bedroom cottage on the lake side of the road in Munyonyo, suitable for a long stay or a holiday let. It has a private garden, an outdoor shower and a shaded veranda that catches the breeze off the water. The lake is a five-minute walk and the boat club is a little further. The caretaker lives on the property and handles the garden and the security.',
    propertyType: 'guest-house',
    transactionType: 'rent',
    rentAmount: 1_800_000,
    paymentPeriod: 'monthly',
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 110,
    district: 'Wakiso',
    area: 'Munyonyo',
    address: 'Plot 12, Munyonyo Road, Wakiso District',
    latitude: 0.0366,
    longitude: 32.4601,
    amenities: [
      'fenced',
      'garden',
      'water',
      'electricity',
      'security-guard',
      'parking',
      'pets-allowed',
    ],
    images: ['/images/properties/property-17.webp', '/images/properties/property-18.webp'],
    viewCount: 1408,
    isFeatured: true,
    publishedDaysAgo: 6,
    agencySlug: 'munyonyo-property-group',
    agentId: 'agent-fiona',
  },
  {
    slug: 'industrial-space-for-sale-mukono',
    title: 'Industrial Space for Sale in Mukono',
    description:
      'A 2,800 square metre industrial building with a hardstanding yard in Mukono, twelve kilometres from Kampala on the Jinja road. The building has a clear-span roof, three-phase power, a goods entrance with a roller shutter and office accommodation over the front. The yard can take twelve articulated trucks. It suits manufacturing, cold storage or a distribution centre.',
    propertyType: 'industrial-space',
    transactionType: 'sale',
    price: 1_450_000_000,
    bedrooms: 0,
    bathrooms: 4,
    sizeSqm: 2_800,
    plotSizeSqm: 6_000,
    district: 'Mukono',
    area: 'Mukono',
    address: 'Plot 200, Jinja Road, Mukono District',
    latitude: 0.3567,
    longitude: 32.7551,
    amenities: ['parking', 'standby-generator', 'fenced', 'electricity', 'water', 'security-guard'],
    images: ['/images/properties/property-19.webp', '/images/properties/property-24.webp'],
    viewCount: 559,
    isFeatured: false,
    publishedDaysAgo: 18,
    agencySlug: 'mengo-estates',
    agentId: 'agent-samuel',
  },
  {
    slug: '1-bedroom-flat-for-rent-kololo-kampala',
    title: '1 Bedroom Flat for Rent in Kololo',
    description:
      'A quiet one-bedroom flat in a small block off Kololo Hill Drive, in a building that has only four units. The kitchen is separate and fully fitted, the bedroom takes a double bed with room for a dressing table, and there is a small balcony facing the trees rather than the road. Water, security and the service charge are all included in the rent.',
    propertyType: 'flat',
    transactionType: 'rent',
    rentAmount: 1_100_000,
    paymentPeriod: 'monthly',
    bedrooms: 1,
    bathrooms: 1,
    sizeSqm: 54,
    district: 'Kampala',
    area: 'Kololo',
    address: 'Plot 19, Kololo Hill Drive, Kampala',
    latitude: 0.3058,
    longitude: 32.5871,
    amenities: ['security-guard', 'balcony', 'water', 'electricity', 'parking'],
    images: ['/images/properties/property-12.webp', '/images/properties/property-13.webp'],
    viewCount: 466,
    isFeatured: false,
    publishedDaysAgo: 5,
    agencySlug: 'kampala-living',
    agentId: 'agent-grace',
  },
  {
    slug: 'hostel-bed-for-rent-makerere-kampala',
    title: 'Hostel Bed for Rent near Makerere',
    description:
      'A single bed in a mixed six-room hostel five minutes from Makerere University, with Wi-Fi, cleaning twice a week and a lockable cupboard and desk in every room. The building has a guard, water storage and a shared kitchen with a fridge. Rent includes Wi-Fi and the weekly clean. This is a per-bed rental and not a whole apartment.',
    propertyType: 'hostel',
    transactionType: 'rent',
    rentAmount: 280_000,
    paymentPeriod: 'monthly',
    bedrooms: 1,
    bathrooms: 1,
    sizeSqm: 12,
    district: 'Kampala',
    area: 'Makerere',
    address: 'Plot 8, Makerere Road, Kampala',
    latitude: 0.3539,
    longitude: 32.5769,
    amenities: ['internet', 'water', 'electricity', 'security-guard'],
    images: ['/images/properties/property-14.webp'],
    viewCount: 1290,
    isFeatured: false,
    publishedDaysAgo: 11,
    agencySlug: 'kampala-living',
    agentId: 'agent-grace',
  },
  {
    slug: 'farmland-for-sale-hoima-district',
    title: '10 Acre Farmland for Sale in Hoima',
    description:
      'Ten acres of established farmland in Hoima district, currently under maize and beans, with a seasonal stream along the northern boundary and a borehole at the homestead. The land is in a gently rolling area with good black soil and road access all year. There is a small two-room house on the site and a mango orchard of about forty trees. Documents available: title, search, survey and valuation.',
    propertyType: 'farmland',
    transactionType: 'sale',
    price: 210_000_000,
    bedrooms: 0,
    bathrooms: 0,
    plotSizeSqm: 40_470,
    district: 'Hoima',
    area: 'Hoima',
    address: 'Plot 44, Bunyoro-Kitara road, Hoima District',
    latitude: 1.4356,
    longitude: 32.5339,
    amenities: ['water', 'borehole'],
    images: ['/images/properties/property-21.webp'],
    viewCount: 388,
    isFeatured: false,
    publishedDaysAgo: 22,
    agencySlug: 'highlands-property-partners',
    agentId: 'agent-ernest',
  },
  {
    slug: '3-bedroom-house-for-rent-kireka-wakiso',
    title: '3 Bedroom House for Rent in Kireka',
    description:
      'A three-bedroom house in Kireka, ten minutes from the bypass and convenient for people working on the eastern side of the city. The compound is walled and the house has a sitting room, dining area and kitchen, with three bedrooms and two bathrooms. There is a borehole, a water tank and space for two cars. The road is a murram track but is graded and lit.',
    propertyType: 'house',
    transactionType: 'rent',
    rentAmount: 900_000,
    paymentPeriod: 'monthly',
    bedrooms: 3,
    bathrooms: 2,
    sizeSqm: 140,
    district: 'Wakiso',
    area: 'Kireka',
    address: 'Plot 71, Kireka Road, Wakiso District',
    latitude: 0.3761,
    longitude: 32.6648,
    amenities: ['fenced', 'borehole', 'parking', 'water', 'electricity', 'garden'],
    images: ['/images/properties/property-16.webp', '/images/properties/property-01.webp'],
    viewCount: 803,
    isFeatured: false,
    publishedDaysAgo: 4,
    agencySlug: 'beinom-properties',
    agentId: 'agent-natasha',
  },
  {
    slug: '2-bedroom-apartment-for-rent-makindye-kampala',
    title: '2 Bedroom Apartment for Rent in Makindye',
    description:
      'A two-bedroom apartment in a quiet block in Makindye, close to the Kabalagala road and the trading centre. Both bedrooms are a good size and the main one has a walk-in cupboard. There is a shared compound with a borehole and a guard, and parking for one vehicle. Water and electricity are metered separately, which keeps the rent honest.',
    propertyType: 'apartment',
    transactionType: 'rent',
    rentAmount: 1_050_000,
    paymentPeriod: 'monthly',
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 78,
    district: 'Kampala',
    area: 'Makindye',
    address: 'Plot 55, Makindye Road, Kampala',
    latitude: 0.3187,
    longitude: 32.5643,
    amenities: ['fenced', 'borehole', 'security-guard', 'parking', 'water', 'electricity'],
    images: ['/images/properties/property-09.webp', '/images/properties/property-12.webp'],
    viewCount: 521,
    isFeatured: false,
    publishedDaysAgo: 10,
    agencySlug: 'nakato-realty',
    agentId: 'agent-peter',
  },
  {
    slug: 'guest-house-for-rent-najera-kampala',
    title: 'Guest House for Rent in Najeera',
    description:
      'A self-contained guest house on the Najeera road, currently used as a short-let but available on a longer lease. It sleeps four, with two bedrooms, a sitting room and a small kitchen. There is secure parking inside the compound and the road is tarred. Utilities are metered, and the property has a backup water tank.',
    propertyType: 'guest-house',
    transactionType: 'rent',
    rentAmount: 1_350_000,
    paymentPeriod: 'monthly',
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 120,
    district: 'Kampala',
    area: 'Najeera',
    address: 'Plot 27, Najeera Road, Kampala',
    latitude: 0.2845,
    longitude: 32.6112,
    amenities: ['fenced', 'parking', 'water', 'electricity', 'security-guard'],
    images: ['/images/properties/property-20.webp', '/images/properties/property-17.webp'],
    viewCount: 447,
    isFeatured: false,
    publishedDaysAgo: 15,
    agencySlug: 'munyonyo-property-group',
    agentId: 'agent-fiona',
  },
  {
    slug: '2-bedroom-bungalow-for-sale-kawempe-kampala',
    title: '2 Bedroom Bungalow for Sale in Kawempe',
    description:
      'A two-bedroom bungalow in Kawempe on a 360 square metre plot, sold with a leasehold title. The house has a tiled roof, a covered porch and a small front garden with a mango tree. It is in a compound of eight similar bungalows with a shared guard and borehole, and the service charge is 35,000 shillings a month. A sensible first purchase or a straightforward rental investment.',
    propertyType: 'bungalow',
    transactionType: 'sale',
    price: 195_000_000,
    bedrooms: 2,
    bathrooms: 2,
    sizeSqm: 120,
    plotSizeSqm: 360,
    district: 'Kampala',
    area: 'Kawempe',
    address: 'Plot 9, Kawempe Road, Kampala',
    latitude: 0.3598,
    longitude: 32.5889,
    amenities: ['fenced', 'borehole', 'security-guard', 'garden', 'tiles', 'parking'],
    images: ['/images/properties/property-06.webp', '/images/properties/property-16.webp'],
    viewCount: 1044,
    isFeatured: false,
    publishedDaysAgo: 13,
    agencySlug: 'nakato-realty',
    agentId: 'agent-peter',
  },
  {
    slug: '4-bedroom-house-for-rent-kyambogo-kampala',
    title: '4 Bedroom House for Rent in Kyambogo',
    description:
      'A four-bedroom house in Kyambogo, close to the University and the railway station. Two of the bedrooms are en-suite and the third has a shared bathroom, which suits a family with older children. The compound is walled, with a borehole, a stand-by generator and covered parking for two cars. The house is let partly furnished.',
    propertyType: 'house',
    transactionType: 'rent',
    rentAmount: 2_600_000,
    paymentPeriod: 'monthly',
    bedrooms: 4,
    bathrooms: 3,
    sizeSqm: 210,
    district: 'Kampala',
    area: 'Kyambogo',
    address: 'Plot 41, Kyambogo Road, Kampala',
    latitude: 0.3688,
    longitude: 32.6186,
    amenities: [
      'fenced',
      'borehole',
      'standby-generator',
      'parking',
      'water',
      'electricity',
      'servants-quarters',
    ],
    images: ['/images/properties/property-02.webp', '/images/properties/property-13.webp'],
    viewCount: 1076,
    isFeatured: false,
    publishedDaysAgo: 7,
    agencySlug: 'beinom-properties',
    agentId: 'agent-natasha',
  },
  {
    slug: 'shop-for-rent-luweero-main-road',
    title: 'Shop for Rent on Luweero Main Road',
    description:
      'A lockable shop on the busy Luweero main road, suitable for a pharmacy, a mobile money agent or a small supermarket. It has a counter, a back store and a metal shutter, with a small parking space at the front. The road carries heavy traffic all day, which is exactly what a trading location needs. Water and power are already connected.',
    propertyType: 'commercial-shop',
    transactionType: 'rent',
    rentAmount: 2_200_000,
    paymentPeriod: 'monthly',
    bedrooms: 0,
    bathrooms: 1,
    sizeSqm: 60,
    district: 'Luweero',
    area: 'Luweero Town',
    address: 'Plot 33, Main Road, Luweero Town',
    latitude: 0.5044,
    longitude: 32.4714,
    amenities: ['parking', 'electricity', 'water'],
    images: ['/images/properties/property-03.webp'],
    viewCount: 358,
    isFeatured: false,
    publishedDaysAgo: 16,
    agencySlug: 'mengo-estates',
    agentId: 'agent-daniel',
  },
];

/**
 * Counts are derived from the records themselves.
 *
 * A hand-written count drifts the moment a listing is added or removed, and
 * a directory that disagrees with a profile looks broken. Deriving them here
 * keeps every surface telling the same story.
 */
for (const agency of SAMPLE_AGENCIES) {
  agency.listingCount = SAMPLE_LISTINGS.filter((item) => item.agencySlug === agency.slug).length;
  agency.agentCount = SAMPLE_AGENTS.filter((agent) => agent.agencyId === agency.id).length;
}

for (const agent of SAMPLE_AGENTS) {
  agent.listingCount = SAMPLE_LISTINGS.filter((item) => item.agentId === agent.id).length;
}

/**
 * The furnishing a listing of this type usually comes with.
 *
 * A managed apartment is let furnished, a family house is usually let
 * semi-furnished, and land or a warehouse has no furniture at all.
 */
function defaultFurnishing(type: PropertyType): FurnishingLevel {
  if (type === 'serviced-apartment' || type === 'hotel' || type === 'hostel') return 'furnished';
  if (type === 'apartment' || type === 'flat' || type === 'house' || type === 'townhouse') {
    return 'semi-furnished';
  }
  return 'unfurnished';
}

/** Convert a fixture into the view model the pages render. */
function toListing(item: SampleListing, index: number): ListingDetail {
  const agencySummary = agency(item.agencySlug);
  const agentSummary = agent(item.agentId);

  return {
    id: `sample-${item.slug}`,
    slug: item.slug,
    reference: `WIN-${item.district.slice(0, 3).toUpperCase()}-${String(index + 1).padStart(5, '0')}`,
    title: item.title,
    description: item.description,
    propertyType: item.propertyType,
    transactionType: item.transactionType,
    price: item.price,
    rentAmount: item.rentAmount,
    paymentPeriod: item.paymentPeriod,
    currency: item.currency ?? 'UGX',
    negotiability: item.negotiability ?? 'negotiable',
    bedrooms: item.bedrooms,
    bathrooms: item.bathrooms,
    sizeSqm: item.sizeSqm,
    plotSizeSqm: item.plotSizeSqm,
    parkingSpaces: item.parkingSpaces ?? 1,
    furnishing: item.furnishing ?? defaultFurnishing(item.propertyType),
    district: item.district,
    city: item.city ?? item.district,
    area: item.area,
    address: item.address,
    latitude: item.latitude,
    longitude: item.longitude,
    availabilityStatus: item.availabilityStatus ?? 'available-now',
    landlord: item.landlord,
    amenities: item.amenities,
    imageUrls: item.images,
    videoUrls: item.videos ?? [],
    viewCount: item.viewCount,
    isFeatured: item.isFeatured,
    // Sample listings are never "verified" — verification is a fact about a
    // real agency that only the backend can establish.
    isVerified: false,
    verificationStatus: 'unverified',
    isArchived: false,
    publishedAt: daysAgo(item.publishedDaysAgo),
    createdAt: daysAgo(item.publishedDaysAgo + 1),
    updatedAt: daysAgo(item.publishedDaysAgo),
    inquiryCount: Math.round(item.viewCount / 9),
    favoriteCount: Math.round(item.viewCount / 14),
    expiresAt: daysAgo(item.publishedDaysAgo - 60),
    agency: agencySummary,
    agent: agentSummary,
  };
}

/** Every fixture listing, newest first. */
export const SAMPLE_LISTINGS_VIEW: ListingDetail[] = SAMPLE_LISTINGS.map((item, index) =>
  toListing(item, index),
).sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));

/** The most popular neighbourhoods, by listing count. */
export const SAMPLE_POPULAR_LOCATIONS: PopularLocation[] = (() => {
  const counts = new Map<string, { district: District; count: number }>();

  for (const item of SAMPLE_LISTINGS) {
    const existing = counts.get(item.area);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(item.area, { district: item.district, count: 1 });
    }
  }

  const images: Record<string, string> = {
    Ntinda: '/images/locations/location-01.webp',
    Kololo: '/images/locations/location-02.webp',
    Kisementi: '/images/locations/location-03.webp',
    'Hoima Road': '/images/locations/location-04.webp',
    Bugolobi: '/images/locations/location-05.webp',
    Muyago: '/images/locations/location-06.webp',
  };

  return [...counts.entries()]
    .map(([name, value]) => ({
      name,
      district: value.district,
      listingCount: value.count,
      imageUrl: images[name] ?? '/images/locations/location-01.webp',
    }))
    .sort((a, b) => b.listingCount - a.listingCount || a.name.localeCompare(b.name));
})();

/** The headline numbers shown across the site. */
export const SAMPLE_STATS: PublicStats = {
  listings: SAMPLE_LISTINGS.length,
  agencies: SAMPLE_AGENCIES.length,
  verifiedAgencies: SAMPLE_AGENCIES.filter((item) => item.isVerified).length,
  agents: SAMPLE_AGENTS.length,
  districts: new Set(SAMPLE_LISTINGS.map((item) => item.district)).size,
};

/** The listing type groupings shown on the homepage. */
export const SAMPLE_CATEGORIES: PropertyCategory[] = [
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

/** Counts per property type, for the category tiles. */
export const SAMPLE_CATEGORY_COUNTS: Record<string, number> = SAMPLE_LISTINGS.reduce<
  Record<string, number>
>((counts, item) => {
  counts[item.propertyType] = (counts[item.propertyType] ?? 0) + 1;
  return counts;
}, {});
