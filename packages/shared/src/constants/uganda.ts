/**
 * Uganda-specific constants.
 *
 * Kept in one place so the web app, the mobile app and the Convex backend
 * all agree on the same vocabulary.
 */

/** Ugandan shilling. */
export const CURRENCY = {
  code: 'UGX',
  symbol: 'UGX',
  /** UGX has no minor unit — amounts are whole shillings. */
  decimals: 0,
  locale: 'en-UG',
} as const;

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

/**
 * The districts a property can be located in.
 * A subset is deliberately used: these are the districts with active rental
 * and sales markets served by the platform.
 */
export const DISTRICTS = [
  'Kampala',
  'Wakiso',
  'Mukono',
  'Mpigi',
  'Luweero',
  'Nakaseke',
  'Kayunga',
  'Masaka',
  'Jinja',
  'Kamuli',
  'Iganga',
  'Mbale',
  'Sironko',
  'Tororo',
  'Busia',
  'Gulu',
  'Lira',
  'Kitgum',
  'Arua',
  'Mbarara',
  'Ntungamo',
  'Kabale',
  'Kisoro',
  'Rukungiri',
  'Bushenyi',
  'Kasese',
  'Fort Portal',
  'Kyenjojo',
  'Hoima',
  'Kabalega',
  'Masindi',
  'Soroti',
  'Kumi',
  'Kaliro',
  'Iganga',
  'Kamuli',
  'Namutumba',
  'Luuka',
] as const;

export type District = (typeof DISTRICTS)[number];

/** Convenience lookup used by form components. */
export const DISTRICT_NAMES: readonly string[] = DISTRICTS;

/** Time zone — East Africa Time (UTC+3), no daylight saving. */
export const TIME_ZONE = 'Africa/Kampala';

export const TIME_ZONE_OFFSET_MINUTES = 180;

/** National identification numbers used for KYC on the platform. */
export const NATIONAL_ID_PREFIX = 'CM';
