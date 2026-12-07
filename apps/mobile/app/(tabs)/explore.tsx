import { ExploreView } from '@/features/listings/explore-view';

/**
 * The Explore tab.
 *
 * The tab and the `/listings` route are the same screen — the tab is how a
 * person starts a search and the route is what a shared link opens — so
 * both render the same view.
 */
export default function ExploreScreen() {
  return <ExploreView />;
}
