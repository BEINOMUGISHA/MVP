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
  | 'agencyDashboard:agencyOverview'
  | 'agencyDashboard:agentPerformance'
  | 'agencyAdmin:getAgencyProfile'
  | 'agencyAdmin:getCommissionSettings'
  | 'agencyAdmin:updateAgencyProfile'
  | 'agencyAdmin:updateAgencyBranding'
  | 'agencyAdmin:updateCommissionSettings'
  | 'agencyAdmin:requestVerification'
  | 'agencyAdmin:listVerifications'
  | 'agencyAdmin:reviewVerification'
  | 'agencyRecords:listInventory'
  | 'agencyRecords:listLeads'
  | 'agencyRecords:listCommissionLedger'
  | 'crm:listCustomers'
  | 'crm:listLandlords'
  | 'tenants:listTenants'
  | 'tenants:getTenant'
  | 'tenants:myTenancy'
  | 'tenants:myNotifications'
  | 'tenants:myRenewals'
  | 'tenants:onboardTenant'
  | 'tenants:updateTenant'
  | 'tenants:notifyTenant'
  | 'tenants:markNotificationsRead'
  | 'leases:listLeases'
  | 'leases:getLease'
  | 'leases:listExpiringLeases'
  | 'leases:createLease'
  | 'leases:activateLease'
  | 'leases:setRentSchedule'
  | 'leases:proposeRenewal'
  | 'leases:respondToRenewal'
  | 'leases:terminateLease'
  | 'leases:expireLeases'
  | 'rent:listRentInvoices'
  | 'rent:listMyInvoices'
  | 'rent:listMyPayments'
  | 'rent:generateRentInvoices'
  | 'rent:issueRentInvoice'
  | 'rent:voidRentInvoice'
  | 'rent:recordRentPayment'
  | 'rent:listLeasePayments'
  | 'rent:getLeaseLedger'
  | 'rent:getArrearsReport'
  | 'rent:myRentSummary'
  | 'rent:recordDeposit'
  | 'rent:settleDeposit'
  | 'rent:listRentReminders'
  | 'rent:scheduleReminders'
  | 'rent:sendReminder'
  | 'maintenance:listMaintenanceRequests'
  | 'maintenance:myMaintenanceRequests'
  | 'maintenance:getMaintenanceRequest'
  | 'maintenance:reportMaintenanceIssue'
  | 'maintenance:assignMaintenanceTask'
  | 'maintenance:updateMaintenanceRequest'
  | 'maintenance:addMaintenancePhotos'
  | 'maintenance:completeMaintenance'
  | 'maintenance:cancelMaintenance'
  | 'portfolio:registerLandlord'
  | 'portfolio:recordPropertyOwnership'
  | 'portfolio:listPropertyOwnerships'
  | 'portfolio:listLandlordOwnerships'
  | 'portfolio:getLandlordPortfolio'
  | 'portfolio:myPortfolio'
  | 'financials:getIncomeStatement'
  | 'financials:getExpenseReport'
  | 'financials:listLandlordStatements'
  | 'financials:getLandlordStatement'
  | 'financials:generateLandlordStatement'
  | 'financials:finaliseLandlordStatement'
  | 'finance:listCommissions'
  | 'transactions:listTransactions'
  | 'transactions:getTransaction'
  | 'transactions:listOffers'
  | 'transactions:getNegotiation'
  | 'transactions:createOffer'
  | 'transactions:counterOffer'
  | 'transactions:acceptOffer'
  | 'transactions:respondToOffer'
  | 'transactions:commentOnOffer'
  | 'transactions:schedulePayment'
  | 'transactions:recordPayment'
  | 'transactions:completeTransaction'
  | 'transactions:cancelTransaction'
  | 'agreements:listAgreements'
  | 'agreements:getAgreement'
  | 'agreements:generateAgreement'
  | 'agreements:addDocument'
  | 'agreements:requestSignature'
  | 'agreements:signAgreement'
  | 'agreements:declineSignature'
  | 'agreements:sendAgreement'
  | 'agreements:listDocuments'
  | 'agreements:listSignatures'
  | 'commissions:listRules'
  | 'commissions:listPlatformRules'
  | 'commissions:createRule'
  | 'commissions:updateRule'
  | 'commissions:archiveRule'
  | 'commissions:listReferralPartners'
  | 'commissions:createReferralPartner'
  | 'commissions:updateReferralPartner'
  | 'commissions:calculateCommission'
  | 'commissions:previewCommission'
  | 'commissions:listCommissions'
  | 'commissions:getCommission'
  | 'commissions:listCalculations'
  | 'commissions:getCalculation'
  | 'commissions:submitForApproval'
  | 'commissions:decideApproval'
  | 'commissions:reverseCommission'
  | 'commissions:createSettlement'
  | 'commissions:listSettlements'
  | 'commissions:getSettlement'
  | 'commissions:authorizeSettlement'
  | 'commissions:recordSettlementPayment'
  | 'commissions:voidSettlement'
  | 'commissions:commissionDashboard'
  | 'commissions:beneficiaryStatement'
  | 'commissions:myCommissions'
  | 'commissions:listApprovals'
  | 'agentWorkspace:agentWorkspace'
  | 'agentWorkspace:getAgentPerformance'
  | 'reports:agencyPaymentReport'
  | 'memberships:listMembers'
  | 'memberships:inviteMember'
  | 'memberships:updateMember'
  | 'memberships:deactivateMember'
  | 'memberships:acceptInvitation'
  | 'agents:listAgents'
  | 'agents:getAgent'
  | 'auth:signUp'
  | 'auth:signIn'
  | 'auth:signOut'
  | 'auth:currentUser'
  | 'auth:myAccount'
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
  | 'paymentReconciliation:simulateProviderCallback'
  | 'plans:listPlans'
  | 'plans:listAllPlans'
  | 'plans:getPlan'
  | 'plans:createPlan'
  | 'plans:updatePlan'
  | 'plans:archivePlan'
  | 'plans:reinstatePlan'
  | 'plans:seedDefaultPlans'
  | 'subscriptions:getSubscription'
  | 'subscriptions:getAccess'
  | 'subscriptions:getUsage'
  | 'subscriptions:listInvoices'
  | 'subscriptions:listPayments'
  | 'subscriptions:listEvents'
  | 'subscriptions:listOptions'
  | 'subscriptions:register'
  | 'subscriptions:changePlan'
  | 'subscriptions:cancel'
  | 'subscriptions:resume'
  | 'subscriptions:renew'
  | 'subscriptions:recordPayment'
  | 'subscriptions:verifyPayment'
  | 'subscriptions:sweep'
  | 'saas:listSubscriptions'
  | 'saas:overview'
  | 'saas:agencyUsage'
  | 'saas:listInvoices'
  | 'saas:listPayments'
  | 'saas:provisionMissing'
  | 'branches:listBranches'
  | 'branches:createBranch'
  | 'branches:updateBranch'
  | 'branches:closeBranch'
  | 'branches:setHeadOffice'
  // The assistants
  | 'ai:prepareCustomerSearch'
  | 'ai:compareListings'
  | 'ai:requestViewing'
  | 'ai:prepareAgencyTask'
  | 'ai:completeModel'
  | 'ai:finishTurn'
  | 'ai:listConversation'
  | 'ai:listApprovals'
  | 'ai:countPendingApprovals'
  | 'ai:decideApproval'
  | 'ai:raiseApproval'
  // Automation
  | 'automation:listWorkflows'
  | 'automation:upsertWorkflow'
  | 'automation:deleteWorkflow'
  | 'automation:listWorkflowRuns'
  | 'automation:runWorkflow'
  | 'automation:runDueWorkflows'
  // The platform administration area
  | 'platform/overview:overview'
  | 'platform/analytics:metrics'
  | 'platform/analytics:series'
  | 'platform/analytics:trends'
  | 'platform/agencies:listAgencies'
  | 'platform/agencies:listApprovals'
  | 'platform/agencies:decideApproval'
  | 'platform/agencies:setAgencyActive'
  | 'platform/agencies:approvalCounts'
  | 'platform/users:listUsers'
  | 'platform/users:setUserSuspended'
  | 'platform/users:setUserRole'
  | 'platform/users:listAgentVerifications'
  | 'platform/users:decideAgentVerification'
  | 'platform/users:listLandlordVerifications'
  | 'platform/users:decideLandlordVerification'
  | 'platform/users:userCounts'
  | 'platform/moderation:listListings'
  | 'platform/moderation:decideListing'
  | 'platform/moderation:listViewingPasses'
  | 'platform/moderation:listViewingPackages'
  | 'platform/moderation:setPackageActive'
  | 'platform/moderation:moderationCounts'
  | 'platform/finance:listUnreconciled'
  | 'platform/finance:listPayments'
  | 'platform/finance:listRefundRequests'
  | 'platform/finance:decideRefund'
  | 'platform/finance:listDisputes'
  | 'platform/finance:openDispute'
  | 'platform/finance:updateDispute'
  | 'platform/finance:listCommissions'
  | 'platform/finance:listCommissionSettlements'
  | 'platform/finance:listCommissionApprovals'
  | 'platform/finance:financeSummary'
  | 'platform/oversight:listAuditLogs'
  | 'platform/oversight:listAuditActions'
  | 'platform/oversight:listFraudSignals'
  | 'platform/oversight:scanFraud'
  | 'platform/oversight:raiseFraudSignal'
  | 'platform/oversight:updateFraudSignal'
  | 'platform/oversight:securityPosture'
  | 'platform/oversight:securityControl'
  | 'platform/oversight:listConfig'
  | 'platform/oversight:getConfig'
  | 'platform/oversight:setConfig';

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

/**
 * Call a Convex action and return its result.
 *
 * Actions are where the platform talks to something outside the database —
 * the language model, for one. They are called here rather than from the
 * browser, because the action holds the deployment's credentials and those
 * must never reach the client bundle.
 */
export async function convexAction<T>(
  name: ConvexFunctionName,
  args: Record<string, unknown> = {},
  token?: string,
) {
  const client = getConvexClient();
  if (!client) {
    throw new Error('No Convex deployment is configured.');
  }

  const payload = token ? { ...args, token } : args;

  return client.action(name as never, payload as never) as Promise<T>;
}
