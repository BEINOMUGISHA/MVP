/**
 * Where the photographs come from.
 *
 * A listing stores its photographs as paths on the website — the same
 * `/images/...` paths the site serves from its public folder. The website
 * turns them into addresses by prefixing its own base address; the phone has
 * to do the same, or it shows a broken picture for every listing.
 *
 * A path that is already an address is left alone, so a listing whose
 * photographs live somewhere else — an agency's own uploads, for one — still
 * works.
 */

const APP_URL = (process.env.EXPO_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/**
 * The address of a photograph.
 */
export function mediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;

  if (/^(https?:)?\/\//.test(path)) return path;
  if (path.startsWith('data:')) return path;

  return `${APP_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

/**
 * The addresses of a list of photographs, with the empty ones removed.
 */
export function mediaUrls(paths: readonly string[] | null | undefined): string[] {
  if (!paths) return [];

  return paths.map((path) => mediaUrl(path)).filter((path): path is string => Boolean(path));
}
