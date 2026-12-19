/**
 * Uganda-specific constants.
 *
 * Kept in one place so the web app, the mobile app and the Convex backend
 * all agree on the same vocabulary.
 */

import type { RouteMode } from '../types/domain.js';

/** Ugandan shilling. */
export const CURRENCY = {
  code: 'UGX',
  symbol: 'UGX',
  /** UGX has no minor unit — amounts are whole shillings. */
  decimals: 0,
  locale: 'en-UG',
} as const;

/** Flat platform fee for one booked viewing, charged in whole UGX. */
export const VIEWING_FEE_UGX = 5_000;

/** International dialling prefix and local prefixes. */
export const PHONE = {
  countryCode: '+256',
  /** Number of digits in a national subscriber number (excluding the 0). */
  nationalNumberLength: 9,
  /** Mobile operators prefixes in use in Uganda. */
  mobilePrefixes: ['70', '74', '75', '76', '77', '78', '79', '20', '23'] as const,
  /** Fixed-line / landline area codes. */
  landlinePrefixes: ['31', '32', '33', '34', '35', '39', '41', '43', '44', '45'] as const,
} as const;

/** Uganda's 135 districts, plus Kampala for property address compatibility. */
export const DISTRICTS = [
  'Abim',
  'Adjumani',
  'Agago',
  'Alebtong',
  'Amolatar',
  'Amudat',
  'Amuria',
  'Amuru',
  'Apac',
  'Arua',
  'Budaka',
  'Bududa',
  'Bugiri',
  'Bugweri',
  'Buhweju',
  'Buikwe',
  'Bukedea',
  'Bukomansimbi',
  'Bukwo',
  'Bulambuli',
  'Buliisa',
  'Bundibugyo',
  'Bunyangabu',
  'Bushenyi',
  'Busia',
  'Butaleja',
  'Butambala',
  'Butebo',
  'Buvuma',
  'Buyende',
  'Dokolo',
  'Gomba',
  'Gulu',
  'Hoima',
  'Ibanda',
  'Iganga',
  'Isingiro',
  'Jinja',
  'Kaabong',
  'Kabale',
  'Kabarole',
  'Kaberamaido',
  'Kagadi',
  'Kakumiro',
  'Kalaki',
  'Kalangala',
  'Kaliro',
  'Kalungu',
  'Kampala',
  'Kamuli',
  'Kamwenge',
  'Kanungu',
  'Kapchorwa',
  'Kapelebyong',
  'Karenga',
  'Kasese',
  'Kassanda',
  'Katakwi',
  'Kayunga',
  'Kazo',
  'Kibaale',
  'Kiboga',
  'Kibuku',
  'Kikuube',
  'Kiruhura',
  'Kiryandongo',
  'Kisoro',
  'Kitagwenda',
  'Kitgum',
  'Koboko',
  'Kole',
  'Kotido',
  'Kumi',
  'Kwania',
  'Kween',
  'Kyankwanzi',
  'Kyegegwa',
  'Kyenjojo',
  'Kyotera',
  'Lamwo',
  'Lira',
  'Luuka',
  'Luwero',
  'Lwengo',
  'Lyantonde',
  'Madi-Okollo',
  'Manafwa',
  'Maracha',
  'Masaka',
  'Masindi',
  'Mayuge',
  'Mbale',
  'Mbarara',
  'Mitooma',
  'Mityana',
  'Moroto',
  'Moyo',
  'Mpigi',
  'Mubende',
  'Mukono',
  'Nabilatuk',
  'Nakapiripirit',
  'Nakaseke',
  'Nakasongola',
  'Namayingo',
  'Namisindwa',
  'Namutumba',
  'Napak',
  'Nebbi',
  'Ngora',
  'Ntoroko',
  'Ntungamo',
  'Nwoya',
  'Obongi',
  'Omoro',
  'Otuke',
  'Oyam',
  'Pakwach',
  'Pader',
  'Pallisa',
  'Rakai',
  'Rubanda',
  'Rubirizi',
  'Rukiga',
  'Rukungiri',
  'Rwampara',
  'Sembabule',
  'Serere',
  'Sheema',
  'Sironko',
  'Soroti',
  'Terego',
  'Tororo',
  'Wakiso',
  'Yumbe',
  'Zombo',
] as const;

/** Accept a legacy spelling still present in production records; forms use the canonical DISTRICTS list above. */
export type District = (typeof DISTRICTS)[number] | 'Luweero';

/** Convenience lookup used by form components. */
export const DISTRICT_NAMES: readonly string[] = DISTRICTS;

/** Time zone — East Africa Time (UTC+3), no daylight saving. */
export const TIME_ZONE = 'Africa/Kampala';

export const TIME_ZONE_OFFSET_MINUTES = 180;

/** National identification numbers used for KYC on the platform. */
export const NATIONAL_ID_PREFIX = 'CM';

/**
 * The ways a customer can travel to a viewing.
 *
 * Uganda has three, and the customer picks the one they will actually use. A
 * boda-boda is a motorcycle taxi: it is the fastest way across Kampala during
 * the day, it is what most people will actually use, and it is the one a car
 * route gets wrong.
 *
 * ## The same journey, four different words
 *
 * Google names the same journey differently in each place a route is asked
 * for, and the words do not line up with one another:
 *
 * | Journey   | JavaScript API | Maps URL     | Routes API | App deep link |
 * | --------- | -------------- | ------------ | ---------- | ------------- |
 * | Car       | `DRIVING`      | `driving`    | `DRIVE`    | `b`           |
 * | Boda-boda | `DRIVING`      | `two_wheeler`| `DRIVE`    | `b`           |
 * | On foot   | `WALKING`      | `walking`    | `WALK`     | `w`           |
 *
 * A boda-boda has no mode of its own in the APIs that compute a route, but it
 * does in the URL the customer opens in the Maps app — which is where the
 * customer actually travels by it. Where a route has to be computed, a
 * boda-boda is drawn as a traffic-aware drive: it rides the same roads a car
 * does, and the traffic on them is the reason it beats a car.
 */
export interface TravelMode {
  /** The mode the platform stores. */
  mode: RouteMode;
  /** The name a customer reads on the button. */
  label: string;
  /** The word the Maps JavaScript API uses. */
  jsTravelMode: 'DRIVING' | 'WALKING';
  /** The word the Google Maps URL uses. */
  urlTravelMode: 'driving' | 'walking' | 'two_wheeler';
  /** The word the Routes API uses. */
  routesTravelMode: 'DRIVE' | 'WALK';
  /** The word the navigation deep link uses. */
  deepLinkMode: 'b' | 'w';
  /** Whether the route should prefer the roads that carry the traffic. */
  trafficAware: boolean;
}

/** Every way of getting to a viewing, in the order they are offered. */
export const TRAVEL_MODES: readonly TravelMode[] = [
  {
    mode: 'driving',
    label: 'By car',
    jsTravelMode: 'DRIVING',
    urlTravelMode: 'driving',
    routesTravelMode: 'DRIVE',
    deepLinkMode: 'b',
    trafficAware: true,
  },
  {
    mode: 'boda-boda',
    label: 'Boda-boda',
    jsTravelMode: 'DRIVING',
    urlTravelMode: 'two_wheeler',
    routesTravelMode: 'DRIVE',
    deepLinkMode: 'b',
    trafficAware: true,
  },
  {
    mode: 'walking',
    label: 'On foot',
    jsTravelMode: 'WALKING',
    urlTravelMode: 'walking',
    routesTravelMode: 'WALK',
    deepLinkMode: 'w',
    trafficAware: false,
  },
];

/**
 * The travel mode for a stored mode.
 *
 * An unknown mode falls back to the car, because a route that is roughly
 * right is better than no route at all.
 */
export function travelMode(mode: RouteMode): TravelMode {
  return TRAVEL_MODES.find((travel) => travel.mode === mode) ?? (TRAVEL_MODES[0] as TravelMode);
}
