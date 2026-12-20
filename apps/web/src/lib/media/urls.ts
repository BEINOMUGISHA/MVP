/** A real Next.js optimized derivative for legacy images without a stored preview. */
export function optimizedImageUrl(src: string, width: number, quality: 72 | 75 = 72): string {
  if (!src || /^(data:|blob:)/i.test(src) || src.includes('/_next/image?')) return src;
  const query = new URLSearchParams({ url: src, w: String(width), q: String(quality) });
  return `/_next/image?${query.toString()}`;
}
