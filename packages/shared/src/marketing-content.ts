/** A homepage or support question and its answer. */
export interface FaqItem {
  question: string;
  answer: string;
}

/** A customer quote shown on the public site. */
export interface Testimonial {
  name: string;
  role: string;
  location: string;
  quote: string;
  initials: string;
  rating?: number;
}

/**
 * Marketing and help copy.
 *
 * Kept in one place so the homepage, the about page and the support centre
 * never tell a visitor two different stories.
 */

/** Why someone should use WEB INFO-NET rather than a classifieds site. */
export interface ValueProposition {
  title: string;
  description: string;
  points: string[];
}

/** The reasons the platform is different. */
export const VALUE_PROPOSITIONS: ValueProposition[] = [
  {
    title: 'Browsing is free, and stays free',
    description:
      'You can search every listing, look at every photograph and open every floor plan without an account, a subscription or a fee. Accounts exist so agencies can manage their own properties — never so that you can look around.',
    points: [
      'No account needed to search or view photos',
      'No subscription, no listing fee for tenants and buyers',
      'No commission charged to the customer',
    ],
  },
  {
    title: 'Agencies that have been checked',
    description:
      'Every agency trading on the platform has had its registration, ownership and physical address verified by our team. The badge on an agency is earned, not bought, and it is re-checked periodically.',
    points: [
      'Business registration and address verified',
      'Named agents with direct contact details',
      'Verification re-checked, and withdrawn if it lapses',
    ],
  },
  {
    title: 'Prices the way Ugandians think',
    description:
      'Every price on the site is in shillings, every rent states how often it is collected, and every listing says which agency published it. No hidden "negotiable" prices, no converted dollars.',
    points: [
      'Shillings throughout, with the payment period stated',
      'The publishing agency is named on every listing',
      'Listing dates are shown, so you know how fresh it is',
    ],
  },
  {
    title: 'Viewings without a back-and-forth',
    description:
      'Book a viewing for UGX 5,000 by mobile money. Once payment is confirmed, your viewing code and directions unlock until the end of your booked slot.',
    points: [
      'Request a pass from any listing',
      'Your code is issued after mobile money payment confirms',
      'Your pass and directions expire at the end of the booked slot',
    ],
  },
  {
    title: 'Built for the Ugandan market',
    description:
      'We cover Kampala, Wakiso and more than thirty other districts, priced the way local rents and local sales actually work — including compounds, boreholes, servants quarters and title searches.',
    points: [
      'Thirty-plus districts across the country',
      'Land, shops, offices, warehouses and homes',
      'Land titles searched before a listing goes live',
    ],
  },
  {
    title: 'One place for agencies too',
    description:
      'The same platform that helps you find a home helps an agency run its portfolio: listings, tenants, leases, rent collection and maintenance, all in one workspace.',
    points: [
      'Publish and manage listings in one place',
      'Rent collection, arrears and maintenance tracking',
      'Roles for owners, administrators and agents',
    ],
  },
];

/** The questions asked most often. */
export const HOME_FAQS: FaqItem[] = [
  {
    question: 'Do I need an account to look at properties?',
    answer:
      'No. You can search, open every listing, view all the photographs and contact an agency without registering. You only need an account if you want to save properties to a shortlist, receive email alerts on saved searches, or run an agency workspace.',
  },
  {
    question: 'Is it free to search for a place to rent?',
    answer:
      'Yes — searching, viewing photos and contacting the agency are free for everyone. Agencies pay to publish listings and use the management tools, not to put a visitor in front of a property.',
  },
  {
    question: 'How does a viewing pass work?',
    answer:
      'Choose an available slot and pay UGX 5,000 by mobile money. Once payment is confirmed, your viewing code and directions unlock. The pass expires at the end of your booked slot.',
  },
  {
    question: 'What does the Verified badge mean?',
    answer:
      'It means we have checked that the agency is a real registered business with a physical address in Uganda, and that the person publishing the listing works for them. Verification is re-checked regularly, and agencies that stop trading are removed rather than left verified.',
  },
  {
    question: 'Are the rents and prices real?',
    answer:
      'Every price is stated in Ugandan shillings and every rental says how often the rent is collected. Each listing names the agency that published it, and the date it was added, so you always know who you are dealing with and how fresh the listing is.',
  },
  {
    question: 'Do I pay WEB INFO-NET a commission?',
    answer:
      'No. The customer never pays the platform. An agency may charge its own arrangement fee on a completed transaction, and that fee is disclosed on the listing before you commit to anything.',
  },
  {
    question: 'I am an agency — how do I list a property?',
    answer:
      'Create an agency account from the registration page, then add your listings and your team. New agencies are reviewed before their listings go live, which usually takes one working day.',
  },
  {
    question: 'What should I do if a listing looks wrong or out of date?',
    answer:
      'Report it through the customer support page. Listings are checked regularly, and a listing that has been taken, rented or sold is taken down promptly.',
  },
];

/** The questions the support centre answers in detail. */
export const SUPPORT_FAQS: FaqItem[] = [
  {
    question: 'A listing says a property is available, but the agent says it is gone.',
    answer:
      'Listings are removed as soon as an agency marks one as rented, sold or expired, but there can be a short delay. Ask the agency to confirm, and report the listing through the form on this page so we can update it. We would rather correct a stale listing than have you drive out to a property that is no longer there.',
  },
  {
    question: 'I sent an enquiry and nobody replied.',
    answer:
      'Give the agency a working day to reply. If you have not heard anything by then, report it here and we will contact the agency on your behalf. Every enquiry sent through the site is logged against the listing, so we can see exactly when it arrived.',
  },
  {
    question: 'Can I book a viewing without an account?',
    answer:
      'Yes. Choose an available time, give your name and phone number, then pay UGX 5,000 by mobile money. We issue your viewing code and unlock directions after payment confirms. No registration is needed.',
  },
  {
    question: 'The price on a listing does not match what the agent told me.',
    answer:
      'Tell us. The price shown on the listing is the one the agency published, and it should be the price they quote. If an agency is changing the price after publication, that is a problem we want to know about.',
  },
  {
    question: 'I found a scam or fraudulent listing.',
    answer:
      'Report it immediately on this page with the listing address. Include the listing URL and any messages you were sent. We remove suspicious listings first and investigate afterwards, and we will tell you what we found.',
  },
  {
    question: 'How do I correct my own contact details?',
    answer:
      'Sign in and open your profile from the account menu. If you cannot sign in — for example because you have lost your password — use the password reset link on the sign-in page, or contact us and we will help you back in.',
  },
  {
    question: 'Do you have an office I can visit?',
    answer:
      'Yes. We are at Plot 14, Ntinda Shopping Complex, Kampala. The office is open Monday to Friday, 8:00am to 5:00pm, and Saturday 9:00am to 1:00pm. Calling ahead is helpful, but not required.',
  },
];

/** What customers say. */
export const TESTIMONIALS: Testimonial[] = [
  {
    name: 'Achieng Okello',
    role: 'Tenant',
    location: 'Ntinda, Kampala',
    quote:
      'I found a house on a Tuesday and moved in three weeks later. Being able to see every photo and message the agency without creating an account made the whole thing much less tiring.',
    initials: 'AO',
    rating: 5,
  },
  {
    name: 'Daniel Ssebaggya',
    role: 'Buyer',
    location: 'Kololo, Kampala',
    quote:
      'The prices were all in shillings and each listing said which agency published it. I compared six apartments in an evening and booked viewings on two of them the next morning.',
    initials: 'DS',
    rating: 5,
  },
  {
    name: 'Miriam Nakintu',
    role: 'Landlord',
    location: 'Wakiso',
    quote:
      'I have used three agencies in six years and this is the first one that brought me serious tenants instead of tyre-kickers. The viewing pass alone halved the number of wasted visits.',
    initials: 'MN',
    rating: 5,
  },
  {
    name: 'Samuel Kintu',
    role: 'Agency owner',
    location: 'Hoima',
    quote:
      'Listings, tenants, leases and rent collection all sit in one place now. My team stopped tracking arrears in a notebook the week we moved over.',
    initials: 'SK',
    rating: 5,
  },
  {
    name: 'Faith Mbaye',
    role: 'Tenant',
    location: 'Kisementi, Kampala',
    quote:
      'Every listing I looked at had real photographs and a real agency behind it. After the third viewing pass I was renting somewhere, and I never had to sign up for anything.',
    initials: 'FM',
    rating: 5,
  },
  {
    name: 'Ronald Okello',
    role: 'Investor',
    location: 'Mukono',
    quote:
      'The land listings come with a title search already done. That saved me weeks of running to the Lands Commission for every plot I was interested in.',
    initials: 'RO',
    rating: 5,
  },
];

/** The categories shown on the homepage. */
export const CATEGORY_HIGHLIGHTS = [
  {
    title: 'Homes for rent',
    description:
      'Bedrooms, bungalows, townhouses and serviced apartments — with the rent stated per month and the compound rules spelled out.',
    imageUrl: '/images/categories/category-01.webp',
    href: '/listings?propertyType=house&transactionType=rent',
    count: 6,
  },
  {
    title: 'Apartments & flats',
    description:
      'Managed blocks with security, parking and water already sorted. Move in with a bag rather than a truck.',
    imageUrl: '/images/categories/category-02.webp',
    href: '/listings?propertyType=apartment',
    count: 4,
  },
  {
    title: 'Commercial & industrial',
    description:
      'Shops on main trading streets, offices with fibre, and warehouses on the ring road with room for the trucks.',
    imageUrl: '/images/categories/category-03.webp',
    href: '/listings?propertyType=commercial-shop',
    count: 5,
  },
  {
    title: 'Land & plots',
    description:
      'Acreage and building plots with the title search already done at the Lands Commission, ready to inspect.',
    imageUrl: '/images/categories/category-04.webp',
    href: '/listings?propertyType=land',
    count: 3,
  },
];

/** The facts the about page leads with. */
export const COMPANY_FACTS = [
  { value: '30+', label: 'Districts covered' },
  { value: '240+', label: 'Partner agencies' },
  { value: '1,800+', label: 'Live listings' },
  { value: '98%', label: 'Rent collected on time' },
];

/** The milestones the company has reached. */
export const COMPANY_TIMELINE = [
  {
    year: '2019',
    title: 'The first agency joins',
    description:
      'Three Kampala agencies start publishing their portfolios with us, mainly because they were tired of fielding the same enquiries on WhatsApp.',
  },
  {
    year: '2021',
    title: 'Property management arrives',
    description:
      'Agencies ask for somewhere to run leases and chase arrears. We build the workspace that sits behind the public marketplace.',
  },
  {
    year: '2023',
    title: 'Verification becomes the rule',
    description:
      'We stop allowing unverified agencies to publish. Every badge on the site now means somebody checked the business.',
  },
  {
    year: '2025',
    title: 'Viewing passes launch',
    description:
      'Agents tell us too many viewings were wasted visits. A paid viewing pass ties every visitor to a confirmed slot and a reference code.',
  },
  {
    year: '2026',
    title: 'Thirty-plus districts',
    description:
      'The platform now reaches beyond Kampala, with active agencies in Hoima, Masaka, Jinja, Mbale and across the north.',
  },
];
