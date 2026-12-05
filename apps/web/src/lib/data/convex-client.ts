import { ConvexHttpClient } from 'convex/browser';

/**
 * Server-side access to the Convex deployment.
 *
 * The web app talks to Convex over HTTP rather than the reactive client,
 * because every public page is rendered on the server and the data is read
 * once per request. The browser client in `@/providers/convex-provider` is
 * still there for the signed-in dashboard.
 */

const CONVEX_URL = process.env.NEXT_PUBLIC_CONVEX_URL;

/**
 * Is a Convex deployment configured?
 *
 * When this is false the site runs on the development fixtures and says so,
 * clearly, on every page that shows data.
 */
export function isConvexConfigured(): boolean {
  return Boolean(CONVEX_URL);
}

/**
 * A Convex client for the current deployment, or `null` when none is set.
 */
export function getConvexClient(): ConvexHttpClient | null {
  if (!CONVEX_URL) return null;
  return new ConvexHttpClient(CONVEX_URL, { logger: false });
}

/**
 * A Convex function reference.
 *
 * The generated `api` object is normally used for this, but it only exists
 * after `convex dev` has run against a live deployment. Addressing functions
 * by name keeps the web app independent of that code generation step, so a
 * fresh clone type-checks and builds without a backend.
 */
export type ConvexFunctionName =
  | 'properties:listProperties'
  | 'properties:getPropertyBySlug'
  | 'properties:getProperty'
  | 'properties:listPropertiesByAgency'
  | 'properties:listPropertiesByAgent'
  | 'properties:listPopularLocations'
  | 'properties:getPublicStats'
  | 'properties:listSimilarProperties'
  | 'properties:listPropertiesOnMap'
  | 'properties:getSearchFacets'
  | 'properties:createProperty'
  | 'properties:updateProperty'
  | 'properties:changePropertyStatus'
  | 'properties:archiveProperty'
  | 'properties:restoreProperty'
  | 'properties:deleteProperty'
  | 'properties:setPropertyVerification'
  | 'properties:recordPropertyView'
  | 'propertyMedia:createUploadUrl'
  | 'propertyMedia:registerMedia'
  | 'propertyMedia:attachMedia'
  | 'propertyMedia:detachMedia'
  | 'propertyMedia:reorderMedia'
  | 'propertyMedia:listMedia'
  | 'favorites:toggleFavorite'
  | 'favorites:listFavorites'
  | 'favorites:listFavoriteIds'
  | 'comparisons:addToComparison'
  | 'comparisons:removeFromComparison'
  | 'comparisons:getComparison'
  | 'comparisons:setComparison'
  | 'activity:recordPropertyViewed'
  | 'activity:listRecentlyViewed'
  | 'activity:clearPropertyView'
  | 'activity:saveSearch'
  | 'activity:listSavedSearches'
  | 'activity:deleteSavedSearch'
  | 'activity:isSignedIn'
  | 'agencies:listAgencies'
  | 'agencies:getAgencyForUser'
  | 'agencies:getAgencyBySlug'
  | 'agents:listAgents'
  | 'agents:getAgent'
  | 'auth:signUp'
  | 'auth:signIn'
  | 'auth:signOut'
  | 'auth:currentUser'
  | 'inquiries:createPublicInquiry'
  | 'contactMessages:createContactMessage'
  | 'viewingPasses:requestViewingPass'
  | 'viewingPasses:getViewingPass'
  | 'viewingPackages:listCatalogue'
  | 'viewingPackages:listPackages'
  | 'viewingPackages:listParticipatingAgencies'
  | 'viewingPackages:listEligibleProperties'
  | 'viewingPackages:createPackage'
  | 'viewingPackages:updatePackage'
  | 'viewingPackages:setPackageState'
  | 'passPayments:purchasePass'
  | 'passPayments:verifyPayment'
  | 'passPayments:recordPaymentFailure'
  | 'passPayments:refundPass'
  | 'passPayments:listPayments'
  | 'passPayments:getEntitlementBalance'
  | 'passBookings:reserveViewing'
  | 'passBookings:completeViewing'
  | 'passBookings:cancelViewing'
  | 'passBookings:rescheduleViewing'
  | 'passBookings:listBookings'
  | 'passBookings:myBookings'
  | 'viewings:bookViewings'
  | 'viewings:confirmViewing'
  | 'viewings:acknowledgeViewing'
  | 'viewings:startViewing'
  | 'viewings:recordAttendance'
  | 'viewings:moveViewing'
  | 'viewings:cancelBooking'
  | 'viewings:submitViewingFeedback'
  | 'viewings:addViewingFollowUp'
  | 'viewings:completeViewingFollowUp'
  | 'viewings:setViewingAvailability'
  | 'viewings:setViewingMeetingPoint'
  | 'viewings:runViewingReminders'
  | 'viewings:listAvailableSlots'
  | 'viewings:listBookableProperties'
  | 'viewings:myViewingHistory'
  | 'viewings:listAgentViewings'
  | 'viewings:agentSchedule'
  | 'viewings:getViewingDetail'
  | 'viewings:listViewingFeedback'
  | 'maps:getMapLocation'
  | 'maps:getDirections'
  | 'maps:getNavigationHandoff'
  | 'maps:getMeetingPoint'
  | 'maps:checkMapAccess'
  | 'passWallet:myWallet'
  | 'passWallet:myEntitlements'
  | 'passWallet:listLedger'
  | 'passWallet:listEntitlements'
  | 'passWallet:getBalance'
  | 'passWallet:verifyLedger'
  | 'passWallet:expireEntitlements'
  | 'payments:initiatePayment'
  | 'payments:getPaymentStatus'
  | 'payments:listPaymentHistory'
  | 'payments:listPaymentProviders'
  | 'payments:handleProviderCallback'
  | 'payments:syncPaymentStatus'
  | 'payments:requestRefund'
  | 'payments:getPaymentReceipt'
  | 'paymentReconciliation:reconciliationSummary'
  | 'paymentReconciliation:listUnreconciledPayments'
  | 'paymentReconciliation:listAllPayments'
  | 'paymentReconciliation:listPaymentEvents'
  | 'paymentReconciliation:listPendingRefunds'
  | 'paymentReconciliation:markReconciled'
  | 'paymentReconciliation:recordSettlement'
  | 'paymentReconciliation:simulateProviderCallback';

/**
 * Call a Convex query and return its result.
 *
 * The session token is passed through to the backend when there is one, so a
 * query that depends on who is asking — the saved listings, the recently
 * viewed rail, the comparison — resolves the right account.
 */
export async function convexQuery<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
  token?: string,
) {
  const client = getConvexClient();
  if (!client) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = token ? { ...args, token } : args;

  return client.query(name as never, payload as never) as Promise<T>;
}

/**
 * Call a Convex mutation and return its result.
 */
export async function convexMutation<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
  token?: string,
) {
  const client = getConvexClient();
  if (!client) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = token ? { ...args, token } : args;

  return client.mutation(name as never, payload as never) as Promise<T>;
}
