/**
 * Property reference numbers.
 *
 * Every agency quotes its own reference to clients — it appears on the
 * listing sheet, the invoice and the title-deed paperwork. The format is
 * therefore stable and human-readable rather than an opaque identifier:
 *
 *   WIN-KLA-00421
 *   │    │    └── the agency's running sequence number
 *   │    └─────── the district code, e.g. KLA for Kampala
 *   └──────────── the platform prefix
 */

/** The prefix every WEB INFO-NET reference carries. */
export const REFERENCE_PREFIX = 'WIN';

/**
 * The three-letter code used for each district.
 *
 * The code is derived from the district name when it is not listed here, so a
 * district added later still gets a sensible reference without a code change.
 */
export const DISTRICT_CODES: Record<string, string> = {
  Kampala: 'KLA',
  Wakiso: 'WKS',
  Mukono: 'MKN',
  Mpigi: 'MPI',
  Luweero: 'LWR',
  Nakaseke: 'NKS',
  Kayunga: 'KYG',
  Masaka: 'MSK',
  Jinja: 'JIN',
  Kamuli: 'KML',
  Iganga: 'IGA',
  Mbale: 'MBL',
  Sironko: 'SIR',
  Tororo: 'TOR',
  Busia: 'BUS',
  Gulu: 'GUL',
  Lira: 'LIR',
  Kitgum: 'KIT',
  Arua: 'ARU',
  Mbarara: 'MBA',
  Ntungamo: 'NTU',
  Kabale: 'KAB',
  Kisoro: 'KIS',
  Rukungiri: 'RUK',
  Bushenyi: 'BSY',
  Kasese: 'KAS',
  'Fort Portal': 'FTP',
  Kyenjojo: 'KYJ',
  Hoima: 'HOI',
  Kabalega: 'KBL',
  Masindi: 'MSI',
  Soroti: 'SOR',
  Kumi: 'KUM',
  Kaliro: 'KAL',
  Namutumba: 'NMT',
  Luuka: 'LUU',
};

/**
 * The code for a district.
 *
 * Falls back to the first three letters of the name, upper-cased, for any
 * district that is not listed explicitly.
 */
export function districtCode(district: string): string {
  const explicit = DISTRICT_CODES[district];
  if (explicit) return explicit;

  const letters = district
    .replace(/[^A-Za-z]/g, '')
    .slice(0, 3)
    .toUpperCase();
  return letters || 'UGX';
}

/**
 * Build a property reference.
 *
 * @param district - The district the property sits in.
 * @param sequence - The agency's running number for the property.
 */
export function formatPropertyReference(district: string, sequence: number): string {
  const safeSequence = Number.isFinite(sequence) && sequence > 0 ? Math.floor(sequence) : 1;
  return `${REFERENCE_PREFIX}-${districtCode(district)}-${String(safeSequence).padStart(5, '0')}`;
}

/**
 * The next reference for a property, given the references already in use.
 *
 * The sequence continues from the highest existing reference rather than the
 * count of references, so a deleted listing does not cause a reference to be
 * handed out twice.
 */
export function nextPropertyReference(
  district: string,
  existingReferences: readonly string[],
): string {
  const code = districtCode(district);
  const prefix = `${REFERENCE_PREFIX}-${code}-`;

  let highest = 0;
  for (const reference of existingReferences) {
    if (!reference.startsWith(prefix)) continue;
    const parsed = Number.parseInt(reference.slice(prefix.length), 10);
    if (Number.isFinite(parsed) && parsed > highest) highest = parsed;
  }

  return formatPropertyReference(district, highest + 1);
}

/**
 * Whether a reference is well-formed.
 *
 * Used to reject a reference an agency typed by hand that could never have
 * been issued by the platform.
 */
export function isValidPropertyReference(reference: string): boolean {
  return /^WIN-[A-Z]{3}-\d{5}$/.test(reference);
}
