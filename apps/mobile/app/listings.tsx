import { ExploreView } from '@/features/listings/explore-view';

/**
 * The listings route.
 *
 * The filters live in the query string, so a link to a particular search
 * opens the same results on the phone as it does on the website.
 */
export default function ListingsScreen() {
  return <ExploreView />;
}
