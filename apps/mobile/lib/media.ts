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

const APP_URL = (process.env.EXPO_PUBLIC_APP_URL ?? 'https://webinfo-net.com').replace(/\/$/, '');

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

/**
 * Ask the app's existing Next.js optimizer for a correctly sized WebP/AVIF
 * derivative. Convex's storage URL itself does not resize on query params.
 * The caller supplies the original URL as a fallback for offline/local
 * deployments or hosts the optimizer does not allow.
 */
export function optimizedMediaUrl(
  path: string | null | undefined,
  width: 414 | 640 | 1200 | 1920,
  quality: 72 | 75 = 75,
): string | undefined {
  const source = mediaUrl(path);
  if (!source || /^(data:|blob:|file:)/i.test(source) || source.includes('/_next/image?')) {
    return source;
  }

  try {
    const endpoint = new URL('/_next/image', APP_URL);
    const optimizerSource = source.startsWith(`${APP_URL}/`)
      ? source.slice(APP_URL.length)
      : source;
    endpoint.searchParams.set('url', optimizerSource);
    endpoint.searchParams.set('w', String(width));
    endpoint.searchParams.set('q', String(quality));
    return endpoint.toString();
  } catch {
    return source;
  }
}
