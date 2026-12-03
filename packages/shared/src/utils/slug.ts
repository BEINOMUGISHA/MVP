/**
 * URL-safe slug generation, used for agency URLs and listing share links.
 */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Append a short random suffix so slugs stay unique. */
export function uniqueSlug(input: string, suffixLength = 6): string {
  const base = slugify(input) || 'item';
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let suffix = '';
  for (let index = 0; index < suffixLength; index += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return `${base}-${suffix}`;
}
