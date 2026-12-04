import { NextResponse } from 'next/server';

import { getListings } from '@/lib/data/repository';
import { parseListingFilters } from '@/lib/search-params';

/**
 * A page of listing results, as JSON.
 *
 * Used by the "load more" button so a visitor can continue through the
 * results without the page reloading and without the server having to
 * re-render the whole shell.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const filters = parseListingFilters(searchParams);
  const cursor = searchParams.get('cursor') ?? undefined;

  try {
    const page = await getListings(filters, cursor);
    return NextResponse.json(page);
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Could not load more listings.',
      },
      { status: 500 },
    );
  }
}
