import { NextResponse } from 'next/server';

import { getSessionToken } from '@/lib/auth/session';
import { convexQuery, isConvexConfigured } from '@/lib/data/convex-client';

/**
 * The visitor's comparison.
 *
 * The tray reads it to show what is on the list, so it has to be readable
 * without changing anything.
 */
export async function GET() {
  if (!isConvexConfigured()) {
    return NextResponse.json({ properties: [] });
  }

  const token = await getSessionToken();

  if (!token) {
    return NextResponse.json({ properties: [] });
  }

  try {
    const result = await convexQuery<{
      properties: Array<{ _id: string; title: string; imageUrls: string[] }>;
    }>('comparisons:getComparison', {}, token);

    return NextResponse.json({
      properties: result.properties.map((property) => ({
        id: property._id,
        title: property.title,
        imageUrls: property.imageUrls,
      })),
    });
  } catch {
    return NextResponse.json({ properties: [] });
  }
}
