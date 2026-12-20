/**
 * The Convex function registry.
 *
 * This file is generated — do not edit it by hand. Run
 * `node tools/generate-convex-registry.mjs` after changing the backend, and
 * commit the result with the change that caused it.
 *
 * The registry records what each public function accepts. A client uses it to
 * attach the session token only to the functions that take one, because the
 * backend rejects a call that carries an argument it did not ask for.
 */

/**
 * The name of a public Convex function.
 *
 * The list is generated, so a function that does not exist cannot be called
 * by mistake — the mistake is a type error rather than a runtime failure.
 */
export type ConvexFunctionName =
  | 'activity:clearPropertyView'
  | 'activity:deleteSavedSearch'
  | 'activity:isSignedIn'
  | 'activity:listRecentlyViewed'
  | 'activity:listSavedSearches'
  | 'activity:recordPropertyViewed'
  | 'activity:recordSearchEvent'
  | 'activity:runSavedSearchAlerts'
  | 'activity:saveSearch'
  | 'agencies:createAgency'
  | 'agencies:getAgencyBySlug'
  | 'agencies:getAgencyForUser'
  | 'agencies:listAgencies'
  | 'agencyAdmin:getAgencyProfile'
  | 'agencyAdmin:getCommissionSettings'
  | 'agencyAdmin:listVerifications'
  | 'agencyAdmin:requestVerification'
  | 'agencyAdmin:reviewVerification'
  | 'agencyAdmin:updateAgencyBranding'
  | 'agencyAdmin:updateAgencyProfile'
  | 'agencyAdmin:updateCommissionSettings'
  | 'agencyDashboard:agencyOverview'
  | 'agencyDashboard:agentPerformance'
  | 'agencyRecords:listCommissionLedger'
  | 'agencyRecords:listInventory'
  | 'agencyRecords:listLeads'
  | 'agentWorkspace:agentWorkspace'
  | 'agentWorkspace:getAgentPerformance'
  | 'agents:getAgent'
  | 'agents:listAgents'
  | 'agreements:addDocument'
  | 'agreements:agreementParties'
  | 'agreements:declineSignature'
  | 'agreements:generateAgreement'
  | 'agreements:getAgreement'
  | 'agreements:listAgreements'
  | 'agreements:listDocuments'
  | 'agreements:listSignatures'
  | 'agreements:listTransactionSummaries'
  | 'agreements:requestSignature'
  | 'agreements:sendAgreement'
  | 'agreements:signAgreement'
  | 'ai/approvals:countPendingApprovals'
  | 'ai/approvals:decideApproval'
  | 'ai/approvals:listApprovals'
  | 'ai/approvals:raiseApproval'
  | 'ai/assistant:compareListings'
  | 'ai/assistant:completeModel'
  | 'ai/assistant:finishTurn'
  | 'ai/assistant:listConversation'
  | 'ai/assistant:prepareAgencyTask'
  | 'ai/assistant:prepareCustomerSearch'
  | 'ai/assistant:requestViewing'
  | 'audit:listAuditLogs'
  | 'audit:listAuthEvents'
  | 'audit:listEntityHistory'
  | 'audit:listPlatformAuditLogs'
  | 'auth:changePassword'
  | 'auth:currentUser'
  | 'auth:listSessions'
  | 'auth:myAccount'
  | 'auth:requestOtp'
  | 'auth:requestPasswordReset'
  | 'auth:requestPasswordResetLink'
  | 'auth:resetPassword'
  | 'auth:resetPasswordWithToken'
  | 'auth:revokeAllSessions'
  | 'auth:revokeSession'
  | 'auth:sendPrivilegedMfaCode'
  | 'auth:signIn'
  | 'auth:signInWithIdentifier'
  | 'auth:signOut'
  | 'auth:signUp'
  | 'auth:touchSession'
  | 'auth:verifyOtp'
  | 'auth:verifyPrivilegedMfa'
  | 'automation:deleteWorkflow'
  | 'automation:listWorkflowRuns'
  | 'automation:listWorkflows'
  | 'automation:runDueWorkflows'
  | 'automation:runWorkflow'
  | 'automation:upsertWorkflow'
  | 'branches:closeBranch'
  | 'branches:createBranch'
  | 'branches:listBranches'
  | 'branches:setHeadOffice'
  | 'branches:updateBranch'
  | 'commissions:archiveRule'
  | 'commissions:authorizeSettlement'
  | 'commissions:beneficiaryStatement'
  | 'commissions:calculateCommission'
  | 'commissions:commissionDashboard'
  | 'commissions:createReferralPartner'
  | 'commissions:createRule'
  | 'commissions:createSettlement'
  | 'commissions:decideApproval'
  | 'commissions:getCalculation'
  | 'commissions:getCommission'
  | 'commissions:getSettlement'
  | 'commissions:listApprovals'
  | 'commissions:listCalculations'
  | 'commissions:listCommissions'
  | 'commissions:listPlatformRules'
  | 'commissions:listReferralPartners'
  | 'commissions:listRules'
  | 'commissions:listSettlements'
  | 'commissions:myCommissions'
  | 'commissions:previewCommission'
  | 'commissions:recordSettlementPayment'
  | 'commissions:reverseCommission'
  | 'commissions:submitForApproval'
  | 'commissions:updateReferralPartner'
  | 'commissions:updateRule'
  | 'commissions:voidSettlement'
  | 'comparisons:addToComparison'
  | 'comparisons:getComparison'
  | 'comparisons:removeFromComparison'
  | 'comparisons:setComparison'
  | 'contactMessages:createContactMessage'
  | 'contactMessages:listContactMessages'
  | 'crm:assignProperty'
  | 'crm:createCustomer'
  | 'crm:createLandlord'
  | 'crm:getCustomer'
  | 'crm:getLandlord'
  | 'crm:listAssignments'
  | 'crm:listCustomers'
  | 'crm:listLandlords'
  | 'crm:myLandlordRecords'
  | 'crm:removeAssignment'
  | 'crm:updateCustomer'
  | 'crm:updateLandlord'
  | 'favorites:listFavoriteIds'
  | 'favorites:listFavorites'
  | 'favorites:toggleFavorite'
  | 'finance:createAgreement'
  | 'finance:createOffer'
  | 'finance:listAgreements'
  | 'finance:listCommissions'
  | 'finance:listExpenses'
  | 'finance:listOffers'
  | 'finance:recordCommission'
  | 'finance:recordExpense'
  | 'finance:respondToOffer'
  | 'finance:reviewExpense'
  | 'financials:finaliseLandlordStatement'
  | 'financials:generateLandlordStatement'
  | 'financials:getExpenseReport'
  | 'financials:getIncomeStatement'
  | 'financials:getLandlordStatement'
  | 'financials:listLandlordStatements'
  | 'inquiries:createInquiry'
  | 'inquiries:createPublicInquiry'
  | 'inquiries:getEnquiry'
  | 'inquiries:listEnquiries'
  | 'inquiries:listMyInquiries'
  | 'inquiries:listMyNotifications'
  | 'inquiries:markInquiryRead'
  | 'inquiries:notifyLandlordOfInquiry'
  | 'inquiries:resolveInquiry'
  | 'leases:activateLease'
  | 'leases:createLease'
  | 'leases:expireLeases'
  | 'leases:getLease'
  | 'leases:listExpiringLeases'
  | 'leases:listLeases'
  | 'leases:proposeRenewal'
  | 'leases:respondToRenewal'
  | 'leases:setRentSchedule'
  | 'leases:terminateLease'
  | 'maintenance:addMaintenancePhotos'
  | 'maintenance:assignMaintenanceTask'
  | 'maintenance:cancelMaintenance'
  | 'maintenance:completeMaintenance'
  | 'maintenance:createTenantPhotoUploadUrl'
  | 'maintenance:getMaintenanceRequest'
  | 'maintenance:listMaintenanceRequests'
  | 'maintenance:myMaintenanceRequests'
  | 'maintenance:reportMaintenanceIssue'
  | 'maintenance:registerTenantPhoto'
  | 'maintenance:updateMaintenanceRequest'
  | 'maps:checkMapAccess'
  | 'maps:getDirections'
  | 'maps:getMapLocation'
  | 'maps:getMeetingPoint'
  | 'maps:getNavigationHandoff'
  | 'memberships:acceptInvitation'
  | 'memberships:deactivateMember'
  | 'memberships:inviteMember'
  | 'memberships:listMembers'
  | 'memberships:myMemberships'
  | 'memberships:updateMember'
  | 'passBookings:cancelViewing'
  | 'passBookings:completeViewing'
  | 'passBookings:listBookings'
  | 'passBookings:myBookings'
  | 'passBookings:rescheduleViewing'
  | 'passBookings:reserveViewing'
  | 'passPayments:getEntitlementBalance'
  | 'passPayments:listMyPayments'
  | 'passPayments:listPayments'
  | 'passPayments:recordPaymentFailure'
  | 'passPayments:refundPass'
  | 'passWallet:expireEntitlements'
  | 'passWallet:getBalance'
  | 'passWallet:listEntitlements'
  | 'passWallet:listLedger'
  | 'passWallet:myEntitlements'
  | 'passWallet:myWallet'
  | 'passWallet:verifyLedger'
  | 'paymentReconciliation:listAllPayments'
  | 'paymentReconciliation:listPaymentEvents'
  | 'paymentReconciliation:listPendingRefunds'
  | 'paymentReconciliation:listUnreconciledPayments'
  | 'paymentReconciliation:markReconciled'
  | 'paymentReconciliation:reconciliationSummary'
  | 'paymentReconciliation:recordSettlement'
  | 'paymentReconciliation:simulateProviderCallback'
  | 'payments:getPaymentReceipt'
  | 'payments:verifyPaymentReceipt'
  | 'payments:getPaymentStatus'
  | 'payments:handleProviderCallback'
  | 'payments:initiatePayment'
  | 'payments:listPaymentHistory'
  | 'payments:listPaymentProviders'
  | 'payments:requestRefund'
  | 'payments:simulateSandboxPassPayment'
  | 'payments:syncPaymentStatus'
  | 'plans:archivePlan'
  | 'plans:createPlan'
  | 'plans:getPlan'
  | 'plans:listAllPlans'
  | 'plans:listPlans'
  | 'plans:reinstatePlan'
  | 'plans:seedDefaultPlans'
  | 'plans:updatePlan'
  | 'platform/agencies:approvalCounts'
  | 'platform/agencies:decideApproval'
  | 'platform/agencies:listAgencies'
  | 'platform/agencies:listApprovals'
  | 'platform/agencies:setAgencyActive'
  | 'platform/analytics:metrics'
  | 'platform/analytics:series'
  | 'platform/analytics:trends'
  | 'platform/finance:decideRefund'
  | 'platform/finance:financeSummary'
  | 'platform/finance:listCommissionApprovals'
  | 'platform/finance:listCommissionSettlements'
  | 'platform/finance:listCommissions'
  | 'platform/finance:listDisputes'
  | 'platform/finance:listPayments'
  | 'platform/finance:listRefundRequests'
  | 'platform/finance:listUnreconciled'
  | 'platform/finance:openDispute'
  | 'platform/finance:updateDispute'
  | 'platform/moderation:decideListing'
  | 'platform/moderation:listListings'
  | 'platform/moderation:listViewingPackages'
  | 'platform/moderation:listViewingPasses'
  | 'platform/moderation:moderationCounts'
  | 'platform/moderation:setPackageActive'
  | 'platform/oversight:getConfig'
  | 'platform/oversight:listAuditActions'
  | 'platform/oversight:listAuditLogs'
  | 'platform/oversight:listConfig'
  | 'platform/oversight:listFraudSignals'
  | 'platform/oversight:raiseFraudSignal'
  | 'platform/oversight:scanFraud'
  | 'platform/oversight:securityControl'
  | 'platform/oversight:securityPosture'
  | 'platform/oversight:setConfig'
  | 'platform/oversight:updateFraudSignal'
  | 'platform/overview:overview'
  | 'platform/users:decideAgentVerification'
  | 'platform/users:decideLandlordVerification'
  | 'platform/users:listAgentVerifications'
  | 'platform/users:listLandlordVerifications'
  | 'platform/users:listUsers'
  | 'platform/users:setUserRole'
  | 'platform/users:setUserSuspended'
  | 'platform/users:userCounts'
  | 'portfolio:getLandlordPortfolio'
  | 'portfolio:listLandlordOwnerships'
  | 'portfolio:listPropertyOwnerships'
  | 'portfolio:myPortfolio'
  | 'portfolio:recordPropertyOwnership'
  | 'portfolio:registerLandlord'
  | 'properties:archiveProperty'
  | 'properties:changePropertyStatus'
  | 'properties:createProperty'
  | 'properties:deleteProperty'
  | 'properties:getListingHistory'
  | 'properties:getProperty'
  | 'properties:getPropertyBySlug'
  | 'properties:getPublicStats'
  | 'properties:getSearchFacets'
  | 'properties:listPopularLocations'
  | 'properties:listProperties'
  | 'properties:listPropertiesByAgency'
  | 'properties:listPropertiesByAgent'
  | 'properties:listPropertiesOnMap'
  | 'properties:listSimilarProperties'
  | 'properties:recordPropertyView'
  | 'properties:restoreProperty'
  | 'properties:setPropertyVerification'
  | 'properties:updateProperty'
  | 'propertyMedia:attachMedia'
  | 'propertyMedia:createUploadUrl'
  | 'propertyMedia:detachMedia'
  | 'propertyMedia:listMedia'
  | 'propertyMedia:registerMedia'
  | 'propertyMedia:reorderMedia'
  | 'rent:applyPaymentToInvoice'
  | 'rent:generateRentInvoices'
  | 'rent:getArrearsReport'
  | 'rent:getLeaseLedger'
  | 'rent:issueRentInvoice'
  | 'rent:listLeasePayments'
  | 'rent:listMyInvoices'
  | 'rent:listMyPayments'
  | 'rent:listRentInvoices'
  | 'rent:listRentReminders'
  | 'rent:myRentSummary'
  | 'rent:recordDeposit'
  | 'rent:recordRentPayment'
  | 'rent:scheduleReminders'
  | 'rent:sendReminder'
  | 'rent:settleDeposit'
  | 'rent:voidRentInvoice'
  | 'reports:agencyPaymentReport'
  | 'saas:agencyUsage'
  | 'saas:listInvoices'
  | 'saas:listPayments'
  | 'saas:listSubscriptions'
  | 'saas:overview'
  | 'saas:provisionMissing'
  | 'seed:seedDemoData'
  | 'subscriptions:cancel'
  | 'subscriptions:changePlan'
  | 'subscriptions:getAccess'
  | 'subscriptions:getSubscription'
  | 'subscriptions:getUsage'
  | 'subscriptions:listEvents'
  | 'subscriptions:listInvoices'
  | 'subscriptions:listOptions'
  | 'subscriptions:listPayments'
  | 'subscriptions:recordPayment'
  | 'subscriptions:register'
  | 'subscriptions:renew'
  | 'subscriptions:resume'
  | 'subscriptions:sweep'
  | 'tenants:getTenant'
  | 'tenants:listLandlordTenants'
  | 'tenants:listTenants'
  | 'tenants:markNotificationsRead'
  | 'tenants:myNotifications'
  | 'tenants:myRenewals'
  | 'tenants:myTenancy'
  | 'tenants:notifyTenant'
  | 'tenants:onboardTenant'
  | 'tenants:updateTenant'
  | 'tenants:verifyLandlordTenant'
  | 'transactions:acceptOffer'
  | 'transactions:cancelTransaction'
  | 'transactions:commentOnOffer'
  | 'transactions:completeTransaction'
  | 'transactions:counterOffer'
  | 'transactions:createOffer'
  | 'transactions:getMyDeal'
  | 'transactions:getNegotiation'
  | 'transactions:getTransaction'
  | 'transactions:listMyDeals'
  | 'transactions:listOffers'
  | 'transactions:listTransactions'
  | 'transactions:recordPayment'
  | 'transactions:respondToOffer'
  | 'transactions:schedulePayment'
  | 'trust:confirmListingAvailability'
  | 'trust:decideDuplicateListingFlag'
  | 'trust:decideListingReport'
  | 'trust:decidePropertyVerification'
  | 'trust:getListingFreshness'
  | 'trust:getPublicPropertyReviews'
  | 'trust:listDuplicateListingFlags'
  | 'trust:listListingReports'
  | 'trust:listPropertyReviewsForModeration'
  | 'trust:listPropertyVerificationQueue'
  | 'trust:moderatePropertyReview'
  | 'trust:scanDuplicateListings'
  | 'trust:submitListingReport'
  | 'trust:submitPropertyReview'
  | 'trust:submitPropertyVerification'
  | 'users:createAvatarUploadUrl'
  | 'users:getPublicProfile'
  | 'users:me'
  | 'users:myAgencies'
  | 'users:registerPushToken'
  | 'users:setAvatar'
  | 'users:updateProfile'
  | 'viewingPackages:createPackage'
  | 'viewingPackages:getPackage'
  | 'viewingPackages:listCatalogue'
  | 'viewingPackages:listEligibleProperties'
  | 'viewingPackages:listPackages'
  | 'viewingPackages:listParticipatingAgencies'
  | 'viewingPackages:setPackageState'
  | 'viewingPackages:updatePackage'
  | 'viewingPasses:confirmViewingPass'
  | 'viewingPasses:getViewingPass'
  | 'viewingPasses:requestViewingPass'
  | 'viewingPayments:expireUnpaidViewings'
  | 'viewingPayments:getViewingAccess'
  | 'viewingPayments:simulateSandboxViewingPayment'
  | 'viewingPayments:startViewing'
  | 'viewings:acknowledgeViewing'
  | 'viewings:addViewingFollowUp'
  | 'viewings:agentSchedule'
  | 'viewings:bookViewings'
  | 'viewings:cancelBooking'
  | 'viewings:completeViewingFollowUp'
  | 'viewings:confirmViewing'
  | 'viewings:describeSlot'
  | 'viewings:getViewingDetail'
  | 'viewings:listAgentViewings'
  | 'viewings:listAvailableSlots'
  | 'viewings:listBookableProperties'
  | 'viewings:listDueReminders'
  | 'viewings:listViewingFeedback'
  | 'viewings:moveViewing'
  | 'viewings:myViewingHistory'
  | 'viewings:recordAttendance'
  | 'viewings:runViewingReminders'
  | 'viewings:setViewingAvailability'
  | 'viewings:setViewingMeetingPoint'
  | 'viewings:startViewing'
  | 'viewings:submitPostViewingDecision'
  | 'viewings:submitViewingFeedback';

/** What one Convex function looks like to a client. */
export interface ConvexFunctionSpec {
  /** Whether the function reads, writes or acts outside the database. */
  readonly kind: 'query' | 'mutation' | 'action';
  /** The arguments the function accepts. */
  readonly args: readonly string[];
  /** The arguments the function insists on. */
  readonly required: readonly string[];
  /** Whether the arguments are spread in from somewhere else. */
  readonly spread?: boolean;
}

/** Every public Convex function, keyed by its name. */
export const CONVEX_FUNCTIONS: Readonly<Record<ConvexFunctionName, ConvexFunctionSpec>> = {
  'activity:clearPropertyView': {
    kind: 'mutation',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'activity:deleteSavedSearch': {
    kind: 'mutation',
    args: ['token', 'savedSearchId'],
    required: ['savedSearchId'],
  },
  'activity:isSignedIn': { kind: 'query', args: ['token'], required: [] },
  'activity:listRecentlyViewed': { kind: 'query', args: ['token', 'limit'], required: [] },
  'activity:listSavedSearches': { kind: 'query', args: ['token'], required: [] },
  'activity:recordPropertyViewed': {
    kind: 'mutation',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'activity:recordSearchEvent': {
    kind: 'mutation',
    args: ['token', 'filters', 'resultCount'],
    required: ['filters', 'resultCount'],
  },
  'activity:runSavedSearchAlerts': { kind: 'mutation', args: ['cronToken'], required: [] },
  'activity:saveSearch': {
    kind: 'mutation',
    args: ['token', 'name', 'filters', 'resultCount'],
    required: ['name', 'filters'],
  },
  'agencies:createAgency': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'agencies:getAgencyBySlug': { kind: 'query', args: ['slug'], required: ['slug'] },
  'agencies:getAgencyForUser': { kind: 'query', args: ['token'], required: [] },
  'agencies:listAgencies': {
    kind: 'query',
    args: ['limit', 'verifiedOnly', 'search', 'district'],
    required: [],
  },
  'agencyAdmin:getAgencyProfile': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'agencyAdmin:getCommissionSettings': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'agencyAdmin:listVerifications': { kind: 'query', args: ['status', 'token'], required: [] },
  'agencyAdmin:requestVerification': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'agencyAdmin:reviewVerification': {
    kind: 'mutation',
    args: ['verificationId', 'decision', 'reviewNotes', 'token'],
    required: ['verificationId', 'decision'],
  },
  'agencyAdmin:updateAgencyBranding': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'agencyAdmin:updateAgencyProfile': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'agencyAdmin:updateCommissionSettings': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'agencyDashboard:agencyOverview': {
    kind: 'query',
    args: ['agencyId', 'conversionDays', 'token'],
    required: ['agencyId'],
  },
  'agencyDashboard:agentPerformance': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'agencyRecords:listCommissionLedger': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'agencyRecords:listInventory': {
    kind: 'query',
    args: ['agencyId', 'includeArchived', 'token'],
    required: ['agencyId'],
  },
  'agencyRecords:listLeads': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'agentWorkspace:agentWorkspace': { kind: 'query', args: ['token'], required: [] },
  'agentWorkspace:getAgentPerformance': {
    kind: 'query',
    args: ['agencyId', 'userId', 'token'],
    required: ['agencyId', 'userId'],
  },
  'agents:getAgent': { kind: 'query', args: ['id'], required: ['id'] },
  'agents:listAgents': { kind: 'query', args: ['limit', 'agencyId', 'search'], required: [] },
  'agreements:addDocument': {
    kind: 'mutation',
    args: [
      'agencyId',
      'agreementId',
      'name',
      'kind',
      'fileName',
      'mimeType',
      'sizeBytes',
      'documentUrl',
      'storageId',
      'content',
      'token',
    ],
    required: ['agencyId', 'agreementId', 'name'],
  },
  'agreements:agreementParties': {
    kind: 'query',
    args: ['agreementId', 'token'],
    required: ['agreementId'],
  },
  'agreements:declineSignature': {
    kind: 'mutation',
    args: ['agencyId', 'agreementId', 'signatureId', 'reason', 'token'],
    required: ['agencyId', 'agreementId'],
  },
  'agreements:generateAgreement': {
    kind: 'mutation',
    args: [
      'agencyId',
      'offerId',
      'type',
      'title',
      'landlordId',
      'tenantId',
      'customerId',
      'propertyAmount',
      'currency',
      'expiresAt',
      'token',
    ],
    required: ['agencyId', 'offerId', 'title'],
  },
  'agreements:getAgreement': {
    kind: 'query',
    args: ['agreementId', 'token'],
    required: ['agreementId'],
  },
  'agreements:listAgreements': {
    kind: 'query',
    args: ['agencyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'agreements:listDocuments': {
    kind: 'query',
    args: ['agreementId', 'token'],
    required: ['agreementId'],
  },
  'agreements:listSignatures': {
    kind: 'query',
    args: ['agreementId', 'token'],
    required: ['agreementId'],
  },
  'agreements:listTransactionSummaries': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'agreements:requestSignature': {
    kind: 'mutation',
    args: [
      'agencyId',
      'agreementId',
      'documentId',
      'party',
      'signerName',
      'signerEmail',
      'signerUserId',
      'signerRole',
      'method',
      'token',
    ],
    required: ['agencyId', 'agreementId', 'party', 'signerName'],
  },
  'agreements:sendAgreement': {
    kind: 'mutation',
    args: ['agencyId', 'agreementId', 'documentId', 'token'],
    required: ['agencyId', 'agreementId'],
  },
  'agreements:signAgreement': {
    kind: 'mutation',
    args: ['agencyId', 'agreementId', 'signatureId', 'signerName', 'method', 'token'],
    required: ['agencyId', 'agreementId', 'signerName'],
  },
  'ai/approvals:countPendingApprovals': {
    kind: 'query',
    args: ['token', 'agencyId'],
    required: ['agencyId'],
  },
  'ai/approvals:decideApproval': {
    kind: 'mutation',
    args: ['token', 'approvalId', 'decision', 'note'],
    required: ['approvalId', 'decision'],
  },
  'ai/approvals:listApprovals': {
    kind: 'query',
    args: ['token', 'agencyId', 'status', 'limit'],
    required: ['agencyId'],
  },
  'ai/approvals:raiseApproval': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'proposal'],
    required: ['agencyId', 'proposal'],
  },
  'ai/assistant:compareListings': {
    kind: 'query',
    args: ['token', 'propertyIds'],
    required: ['propertyIds'],
  },
  'ai/assistant:completeModel': {
    kind: 'action',
    args: ['conversationId', 'system', 'prompt', 'feature', 'maxOutputTokens', 'token'],
    required: ['conversationId', 'system', 'prompt', 'feature'],
  },
  'ai/assistant:finishTurn': {
    kind: 'mutation',
    args: ['token', 'conversationId', 'messageId', 'text', 'provider', 'model', 'usageId'],
    required: ['conversationId', 'messageId'],
  },
  'ai/assistant:listConversation': {
    kind: 'query',
    args: ['token', 'conversationId'],
    required: ['conversationId'],
  },
  'ai/assistant:prepareAgencyTask': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'task', 'payload', 'conversationId'],
    required: ['agencyId', 'task'],
  },
  'ai/assistant:prepareCustomerSearch': {
    kind: 'mutation',
    args: ['token', 'query', 'conversationId', 'limit'],
    required: ['query'],
  },
  'ai/assistant:requestViewing': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'input', 'context'],
    required: ['propertyId', 'input'],
  },
  'audit:listAuditLogs': {
    kind: 'query',
    args: ['agencyId', 'limit', 'token'],
    required: ['agencyId'],
  },
  'audit:listAuthEvents': { kind: 'query', args: ['userId', 'token'], required: [] },
  'audit:listEntityHistory': {
    kind: 'query',
    args: ['entityType', 'entityId', 'agencyId', 'token'],
    required: ['entityType', 'entityId', 'agencyId'],
  },
  'audit:listPlatformAuditLogs': { kind: 'query', args: ['limit', 'token'], required: [] },
  'auth:changePassword': { kind: 'mutation', args: ['token', 'input'], required: ['input'] },
  'auth:currentUser': { kind: 'query', args: ['token'], required: [] },
  'auth:listSessions': { kind: 'query', args: ['token'], required: [] },
  'auth:myAccount': { kind: 'query', args: ['token'], required: [] },
  'auth:requestOtp': { kind: 'action', args: ['input'], required: ['input'] },
  'auth:requestPasswordReset': { kind: 'action', args: ['input'], required: ['input'] },
  'auth:requestPasswordResetLink': { kind: 'action', args: ['input'], required: ['input'] },
  'auth:resetPassword': { kind: 'mutation', args: ['input'], required: ['input'] },
  'auth:resetPasswordWithToken': {
    kind: 'mutation',
    args: ['token', 'newPassword'],
    required: ['token', 'newPassword'],
  },
  'auth:revokeAllSessions': { kind: 'mutation', args: ['token', 'keepCurrent'], required: [] },
  'auth:revokeSession': { kind: 'mutation', args: ['token', 'sessionId'], required: ['sessionId'] },
  'auth:sendPrivilegedMfaCode': {
    kind: 'action',
    args: ['challengeToken'],
    required: ['challengeToken'],
  },
  'auth:signIn': { kind: 'mutation', args: ['input'], required: ['input'] },
  'auth:signInWithIdentifier': { kind: 'mutation', args: ['input'], required: ['input'] },
  'auth:signOut': { kind: 'mutation', args: ['token'], required: ['token'] },
  'auth:signUp': { kind: 'mutation', args: ['input'], required: ['input'] },
  'auth:touchSession': { kind: 'mutation', args: ['token'], required: ['token'] },
  'auth:verifyOtp': { kind: 'mutation', args: ['input'], required: ['input'] },
  'auth:verifyPrivilegedMfa': {
    kind: 'mutation',
    args: ['challengeToken', 'code'],
    required: ['challengeToken', 'code'],
  },
  'automation:deleteWorkflow': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'workflowId'],
    required: ['agencyId', 'workflowId'],
  },
  'automation:listWorkflowRuns': {
    kind: 'query',
    args: ['token', 'agencyId', 'workflowId', 'limit'],
    required: ['agencyId'],
  },
  'automation:listWorkflows': {
    kind: 'query',
    args: ['token', 'agencyId'],
    required: ['agencyId'],
  },
  'automation:runDueWorkflows': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'cronToken'],
    required: [],
  },
  'automation:runWorkflow': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'workflowId'],
    required: ['agencyId', 'workflowId'],
  },
  'automation:upsertWorkflow': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'workflowId', 'kind', 'isEnabled', 'config', 'delayMinutes'],
    required: ['agencyId', 'kind'],
  },
  'branches:closeBranch': { kind: 'mutation', args: ['branchId', 'token'], required: ['branchId'] },
  'branches:createBranch': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'branches:listBranches': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'branches:setHeadOffice': {
    kind: 'mutation',
    args: ['branchId', 'token'],
    required: ['branchId'],
  },
  'branches:updateBranch': {
    kind: 'mutation',
    args: ['branchId', 'input', 'token'],
    required: ['branchId', 'input'],
  },
  'commissions:archiveRule': { kind: 'mutation', args: ['ruleId', 'token'], required: ['ruleId'] },
  'commissions:authorizeSettlement': {
    kind: 'mutation',
    args: ['agencyId', 'settlementId', 'reference', 'token'],
    required: ['agencyId', 'settlementId'],
  },
  'commissions:beneficiaryStatement': {
    kind: 'query',
    args: [
      'agencyId',
      'beneficiaryType',
      'agentId',
      'partnerId',
      'periodStart',
      'periodEnd',
      'token',
    ],
    required: ['agencyId', 'beneficiaryType'],
  },
  'commissions:calculateCommission': {
    kind: 'mutation',
    args: ['agencyId', 'transactionId', 'ruleId', 'beneficiaries', 'token'],
    required: ['agencyId', 'transactionId'],
  },
  'commissions:commissionDashboard': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'commissions:createReferralPartner': {
    kind: 'mutation',
    args: ['agencyId', 'name', 'contactName', 'email', 'phone', 'defaultShare', 'notes', 'token'],
    required: ['agencyId', 'name'],
  },
  'commissions:createRule': {
    kind: 'mutation',
    args: [
      'agencyId',
      'name',
      'transactionKind',
      'basis',
      'rate',
      'fixedAmount',
      'minAmount',
      'maxAmount',
      'payoutDays',
      'priority',
      'isActive',
      'effectiveFrom',
      'effectiveTo',
      'beneficiaries',
      'token',
    ],
    required: ['name', 'transactionKind', 'basis'],
  },
  'commissions:createSettlement': {
    kind: 'mutation',
    args: [
      'agencyId',
      'periodStart',
      'periodEnd',
      'beneficiaryType',
      'agentId',
      'partnerId',
      'label',
      'notes',
      'token',
    ],
    required: ['agencyId', 'periodStart', 'periodEnd', 'beneficiaryType'],
  },
  'commissions:decideApproval': {
    kind: 'mutation',
    args: ['agencyId', 'commissionId', 'decision', 'notes', 'token'],
    required: ['agencyId', 'commissionId', 'decision'],
  },
  'commissions:getCalculation': {
    kind: 'query',
    args: ['calculationId', 'token'],
    required: ['calculationId'],
  },
  'commissions:getCommission': {
    kind: 'query',
    args: ['commissionId', 'token'],
    required: ['commissionId'],
  },
  'commissions:getSettlement': {
    kind: 'query',
    args: ['settlementId', 'token'],
    required: ['settlementId'],
  },
  'commissions:listApprovals': {
    kind: 'query',
    args: ['agencyId', 'decision', 'token'],
    required: ['agencyId'],
  },
  'commissions:listCalculations': {
    kind: 'query',
    args: ['agencyId', 'transactionId', 'token'],
    required: ['agencyId'],
  },
  'commissions:listCommissions': {
    kind: 'query',
    args: ['agencyId', 'status', 'beneficiaryType', 'agentId', 'partnerId', 'token'],
    required: ['agencyId'],
  },
  'commissions:listPlatformRules': { kind: 'query', args: ['token'], required: [] },
  'commissions:listReferralPartners': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'commissions:listRules': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'commissions:listSettlements': {
    kind: 'query',
    args: ['agencyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'commissions:myCommissions': { kind: 'query', args: ['token'], required: [] },
  'commissions:previewCommission': {
    kind: 'query',
    args: [
      'agencyId',
      'transactionKind',
      'dealValue',
      'periodRent',
      'periodCount',
      'ruleId',
      'token',
    ],
    required: ['agencyId', 'transactionKind', 'dealValue'],
  },
  'commissions:recordSettlementPayment': {
    kind: 'mutation',
    args: [
      'agencyId',
      'settlementId',
      'amount',
      'method',
      'paymentReference',
      'reference',
      'paidAt',
      'received',
      'token',
    ],
    required: ['agencyId', 'settlementId', 'amount', 'method'],
  },
  'commissions:reverseCommission': {
    kind: 'mutation',
    args: ['agencyId', 'commissionId', 'reason', 'token'],
    required: ['agencyId', 'commissionId', 'reason'],
  },
  'commissions:submitForApproval': {
    kind: 'mutation',
    args: ['agencyId', 'commissionId', 'note', 'token'],
    required: ['agencyId', 'commissionId'],
  },
  'commissions:updateReferralPartner': {
    kind: 'mutation',
    args: [
      'partnerId',
      'name',
      'contactName',
      'email',
      'phone',
      'status',
      'defaultShare',
      'notes',
      'token',
    ],
    required: ['partnerId'],
  },
  'commissions:updateRule': {
    kind: 'mutation',
    args: [
      'ruleId',
      'name',
      'transactionKind',
      'basis',
      'rate',
      'fixedAmount',
      'minAmount',
      'maxAmount',
      'payoutDays',
      'priority',
      'isActive',
      'effectiveFrom',
      'effectiveTo',
      'beneficiaries',
      'token',
    ],
    required: ['ruleId'],
  },
  'commissions:voidSettlement': {
    kind: 'mutation',
    args: ['agencyId', 'settlementId', 'reason', 'token'],
    required: ['agencyId', 'settlementId', 'reason'],
  },
  'comparisons:addToComparison': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'name'],
    required: ['propertyId'],
  },
  'comparisons:getComparison': { kind: 'query', args: ['token'], required: [] },
  'comparisons:removeFromComparison': {
    kind: 'mutation',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'comparisons:setComparison': {
    kind: 'mutation',
    args: ['token', 'propertyIds', 'name'],
    required: ['propertyIds'],
  },
  'contactMessages:createContactMessage': {
    kind: 'mutation',
    args: ['input', 'ipAddress'],
    required: ['input'],
  },
  'contactMessages:listContactMessages': {
    kind: 'query',
    args: ['kind', 'limit', 'token'],
    required: [],
  },
  'crm:assignProperty': {
    kind: 'mutation',
    args: ['propertyId', 'assigneeUserId', 'role', 'token'],
    required: ['propertyId', 'assigneeUserId', 'role'],
  },
  'crm:createCustomer': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'crm:createLandlord': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'crm:getCustomer': { kind: 'query', args: ['customerId', 'token'], required: ['customerId'] },
  'crm:getLandlord': { kind: 'query', args: ['landlordId', 'token'], required: ['landlordId'] },
  'crm:listAssignments': { kind: 'query', args: ['propertyId', 'token'], required: ['propertyId'] },
  'crm:listCustomers': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'crm:listLandlords': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'crm:myLandlordRecords': { kind: 'query', args: ['token'], required: [] },
  'crm:removeAssignment': {
    kind: 'mutation',
    args: ['assignmentId', 'token'],
    required: ['assignmentId'],
  },
  'crm:updateCustomer': {
    kind: 'mutation',
    args: ['customerId', 'input', 'token'],
    required: ['customerId', 'input'],
  },
  'crm:updateLandlord': {
    kind: 'mutation',
    args: ['landlordId', 'input', 'token'],
    required: ['landlordId', 'input'],
  },
  'favorites:listFavoriteIds': {
    kind: 'query',
    args: ['token', 'propertyIds'],
    required: ['propertyIds'],
  },
  'favorites:listFavorites': { kind: 'query', args: ['token', 'limit'], required: [] },
  'favorites:toggleFavorite': {
    kind: 'mutation',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'finance:createAgreement': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'finance:createOffer': {
    kind: 'mutation',
    args: ['propertyId', 'input', 'token'],
    required: ['propertyId', 'input'],
  },
  'finance:listAgreements': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'finance:listCommissions': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'finance:listExpenses': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'finance:listOffers': {
    kind: 'query',
    args: ['agencyId', 'propertyId', 'token'],
    required: ['agencyId'],
  },
  'finance:recordCommission': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'finance:recordExpense': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'finance:respondToOffer': {
    kind: 'mutation',
    args: ['offerId', 'status', 'counterAmount', 'token'],
    required: ['offerId', 'status'],
  },
  'finance:reviewExpense': {
    kind: 'mutation',
    args: ['expenseId', 'status', 'token'],
    required: ['expenseId', 'status'],
  },
  'financials:finaliseLandlordStatement': {
    kind: 'mutation',
    args: ['statementId', 'token'],
    required: ['statementId'],
  },
  'financials:generateLandlordStatement': {
    kind: 'mutation',
    args: [
      'agencyId',
      'landlordId',
      'propertyId',
      'periodStart',
      'periodEnd',
      'managementFeePercent',
      'token',
    ],
    required: ['agencyId', 'landlordId', 'periodStart', 'periodEnd'],
  },
  'financials:getExpenseReport': {
    kind: 'query',
    args: ['agencyId', 'periodStart', 'periodEnd', 'propertyId', 'token'],
    required: ['agencyId', 'periodStart', 'periodEnd'],
  },
  'financials:getIncomeStatement': {
    kind: 'query',
    args: ['agencyId', 'periodStart', 'periodEnd', 'propertyId', 'token'],
    required: ['agencyId', 'periodStart', 'periodEnd'],
  },
  'financials:getLandlordStatement': {
    kind: 'query',
    args: ['statementId', 'token'],
    required: ['statementId'],
  },
  'financials:listLandlordStatements': {
    kind: 'query',
    args: ['agencyId', 'landlordId', 'token'],
    required: ['agencyId'],
  },
  'inquiries:createInquiry': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'input'],
    required: ['propertyId', 'input'],
  },
  'inquiries:createPublicInquiry': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'input', 'ipAddress'],
    required: ['propertyId', 'input'],
  },
  'inquiries:getEnquiry': { kind: 'query', args: ['inquiryId', 'token'], required: ['inquiryId'] },
  'inquiries:listEnquiries': {
    kind: 'query',
    args: ['agencyId', 'token', 'limit', 'includeResolved'],
    required: ['agencyId'],
  },
  'inquiries:listMyInquiries': { kind: 'query', args: ['token', 'limit'], required: [] },
  'inquiries:listMyNotifications': { kind: 'query', args: ['token', 'limit'], required: [] },
  'inquiries:markInquiryRead': {
    kind: 'mutation',
    args: ['token', 'inquiryId'],
    required: ['inquiryId'],
  },
  'inquiries:notifyLandlordOfInquiry': {
    kind: 'mutation',
    args: ['inquiryId', 'token'],
    required: ['inquiryId'],
  },
  'inquiries:resolveInquiry': {
    kind: 'mutation',
    args: ['inquiryId', 'token'],
    required: ['inquiryId'],
  },
  'leases:activateLease': { kind: 'mutation', args: ['leaseId', 'token'], required: ['leaseId'] },
  'leases:createLease': {
    kind: 'mutation',
    args: [
      'agencyId',
      'propertyId',
      'tenantId',
      'rentAmount',
      'paymentPeriod',
      'securityDeposit',
      'startDate',
      'endDate',
      'escalationPercent',
      'dueDayOfMonth',
      'gracePeriodDays',
      'lateFeeType',
      'lateFeeValue',
      'currency',
      'token',
    ],
    required: ['agencyId', 'propertyId', 'tenantId', 'rentAmount', 'startDate', 'endDate'],
  },
  'leases:expireLeases': {
    kind: 'mutation',
    args: ['agencyId', 'token', 'cronToken'],
    required: [],
  },
  'leases:getLease': { kind: 'query', args: ['leaseId', 'token'], required: ['leaseId'] },
  'leases:listExpiringLeases': {
    kind: 'query',
    args: ['agencyId', 'withinDays', 'token'],
    required: ['agencyId'],
  },
  'leases:listLeases': {
    kind: 'query',
    args: ['agencyId', 'propertyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'leases:proposeRenewal': {
    kind: 'mutation',
    args: [
      'leaseId',
      'proposedEndDate',
      'proposedRent',
      'proposedEscalationPercent',
      'termMonths',
      'notes',
      'token',
    ],
    required: ['leaseId', 'proposedEndDate'],
  },
  'leases:respondToRenewal': {
    kind: 'mutation',
    args: ['renewalId', 'response', 'notes', 'token'],
    required: ['renewalId', 'response'],
  },
  'leases:setRentSchedule': {
    kind: 'mutation',
    args: [
      'leaseId',
      'amount',
      'dueDayOfMonth',
      'gracePeriodDays',
      'lateFeeType',
      'lateFeeValue',
      'frequency',
      'startsOn',
      'token',
    ],
    required: ['leaseId', 'amount'],
  },
  'leases:terminateLease': {
    kind: 'mutation',
    args: [
      'leaseId',
      'reason',
      'effectiveAt',
      'settleDeposit',
      'depositDeductions',
      'refundAmount',
      'token',
    ],
    required: ['leaseId', 'reason'],
  },
  'maintenance:addMaintenancePhotos': {
    kind: 'mutation',
    args: ['requestId', 'photoUrls', 'token'],
    required: ['requestId', 'photoUrls'],
  },
  'maintenance:assignMaintenanceTask': {
    kind: 'mutation',
    args: ['requestId', 'assignedToUserId', 'priority', 'estimatedCost', 'scheduledFor', 'token'],
    required: ['requestId', 'assignedToUserId'],
  },
  'maintenance:cancelMaintenance': {
    kind: 'mutation',
    args: ['requestId', 'reason', 'token'],
    required: ['requestId', 'reason'],
  },
  'maintenance:completeMaintenance': {
    kind: 'mutation',
    args: ['requestId', 'actualCost', 'resolutionNotes', 'photoUrls', 'token'],
    required: ['requestId', 'resolutionNotes'],
  },
  'maintenance:createTenantPhotoUploadUrl': {
    kind: 'mutation',
    args: ['propertyId', 'tenantId', 'contentType', 'sizeBytes', 'token'],
    required: ['propertyId', 'tenantId', 'contentType', 'sizeBytes', 'token'],
  },
  'maintenance:getMaintenanceRequest': {
    kind: 'query',
    args: ['requestId', 'token'],
    required: ['requestId'],
  },
  'maintenance:listMaintenanceRequests': {
    kind: 'query',
    args: ['agencyId', 'propertyId', 'status', 'assignedToUserId', 'token'],
    required: ['agencyId'],
  },
  'maintenance:myMaintenanceRequests': { kind: 'query', args: ['token'], required: [] },
  'maintenance:reportMaintenanceIssue': {
    kind: 'mutation',
    args: [
      'agencyId',
      'propertyId',
      'tenantId',
      'title',
      'description',
      'category',
      'priority',
      'photoUrls',
      'token',
    ],
    required: ['agencyId', 'propertyId', 'tenantId', 'title', 'description', 'category'],
  },
  'maintenance:registerTenantPhoto': {
    kind: 'mutation',
    args: ['propertyId', 'tenantId', 'storageId', 'token'],
    required: ['propertyId', 'tenantId', 'storageId', 'token'],
  },
  'maintenance:updateMaintenanceRequest': {
    kind: 'mutation',
    args: [
      'requestId',
      'status',
      'priority',
      'estimatedCost',
      'actualCost',
      'photoUrls',
      'scheduledFor',
      'title',
      'description',
      'token',
    ],
    required: ['requestId'],
  },
  'maps:checkMapAccess': {
    kind: 'query',
    args: ['propertyId', 'bookingId', 'accessCode', 'token'],
    required: ['propertyId'],
  },
  'maps:getDirections': {
    kind: 'action',
    args: ['propertyId', 'bookingId', 'accessCode', 'origin', 'mode', 'token'],
    required: ['propertyId', 'origin'],
  },
  'maps:getMapLocation': {
    kind: 'query',
    args: ['propertyId', 'bookingId', 'accessCode', 'token'],
    required: ['propertyId'],
  },
  'maps:getMeetingPoint': {
    kind: 'query',
    args: ['propertyId', 'bookingId', 'accessCode', 'token'],
    required: ['propertyId'],
  },
  'maps:getNavigationHandoff': {
    kind: 'query',
    args: ['propertyId', 'bookingId', 'accessCode', 'mode', 'token'],
    required: ['propertyId'],
  },
  'memberships:acceptInvitation': {
    kind: 'mutation',
    args: ['invitationToken', 'token'],
    required: ['invitationToken'],
  },
  'memberships:deactivateMember': {
    kind: 'mutation',
    args: ['membershipId', 'token'],
    required: ['membershipId'],
  },
  'memberships:inviteMember': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'memberships:listMembers': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'memberships:myMemberships': { kind: 'query', args: ['token'], required: [] },
  'memberships:updateMember': {
    kind: 'mutation',
    args: ['membershipId', 'input', 'token'],
    required: ['membershipId', 'input'],
  },
  'passBookings:cancelViewing': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'passBookings:completeViewing': {
    kind: 'mutation',
    args: ['bookingId', 'outcome', 'token'],
    required: ['bookingId'],
  },
  'passBookings:listBookings': {
    kind: 'query',
    args: ['agencyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'passBookings:myBookings': { kind: 'query', args: ['token'], required: [] },
  'passBookings:rescheduleViewing': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'passBookings:reserveViewing': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'passPayments:getEntitlementBalance': {
    kind: 'query',
    args: ['entitlementId', 'token'],
    required: ['entitlementId'],
  },
  'passPayments:listMyPayments': { kind: 'query', args: ['token'], required: [] },
  'passPayments:listPayments': {
    kind: 'query',
    args: ['agencyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'passPayments:recordPaymentFailure': {
    kind: 'mutation',
    args: ['paymentId', 'reason', 'token'],
    required: ['paymentId'],
  },
  'passPayments:refundPass': {
    kind: 'mutation',
    args: ['entitlementId', 'reason', 'token'],
    required: ['entitlementId'],
  },
  'passWallet:expireEntitlements': {
    kind: 'mutation',
    args: ['entitlementId', 'agencyId', 'token', 'cronToken'],
    required: [],
  },
  'passWallet:getBalance': {
    kind: 'query',
    args: ['entitlementId', 'token'],
    required: ['entitlementId'],
  },
  'passWallet:listEntitlements': {
    kind: 'query',
    args: ['agencyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'passWallet:listLedger': {
    kind: 'query',
    args: ['entitlementId', 'token'],
    required: ['entitlementId'],
  },
  'passWallet:myEntitlements': { kind: 'query', args: ['token'], required: [] },
  'passWallet:myWallet': { kind: 'query', args: ['token'], required: [] },
  'passWallet:verifyLedger': {
    kind: 'query',
    args: ['entitlementId', 'token'],
    required: ['entitlementId'],
  },
  'paymentReconciliation:listAllPayments': {
    kind: 'query',
    args: ['token', 'status', 'provider'],
    required: [],
  },
  'paymentReconciliation:listPaymentEvents': {
    kind: 'query',
    args: ['reference', 'token'],
    required: ['reference'],
  },
  'paymentReconciliation:listPendingRefunds': { kind: 'query', args: ['token'], required: [] },
  'paymentReconciliation:listUnreconciledPayments': {
    kind: 'query',
    args: ['token'],
    required: [],
  },
  'paymentReconciliation:markReconciled': {
    kind: 'mutation',
    args: ['reference', 'token'],
    required: ['reference'],
  },
  'paymentReconciliation:reconciliationSummary': { kind: 'query', args: ['token'], required: [] },
  'paymentReconciliation:recordSettlement': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'paymentReconciliation:simulateProviderCallback': {
    kind: 'mutation',
    args: ['reference', 'status', 'amount', 'token'],
    required: ['reference', 'status'],
  },
  'payments:getPaymentReceipt': {
    kind: 'query',
    args: ['reference', 'token'],
    required: ['reference'],
  },
  'payments:verifyPaymentReceipt': {
    kind: 'query',
    args: ['receiptNumber', 'token'],
    required: ['receiptNumber'],
  },
  'payments:getPaymentStatus': {
    kind: 'query',
    args: ['reference', 'token'],
    required: ['reference'],
  },
  'payments:handleProviderCallback': {
    kind: 'action',
    args: ['provider', 'rawBody', 'headers'],
    required: ['provider', 'rawBody'],
  },
  'payments:initiatePayment': { kind: 'action', args: ['input', 'token'], required: ['input'] },
  'payments:listPaymentHistory': {
    kind: 'query',
    args: ['agencyId', 'status', 'limit', 'token'],
    required: [],
  },
  'payments:listPaymentProviders': { kind: 'query', args: [], required: [] },
  'payments:requestRefund': { kind: 'action', args: ['input', 'token'], required: ['input'] },
  'payments:simulateSandboxPassPayment': {
    kind: 'mutation',
    args: ['reference', 'token'],
    required: ['reference'],
  },
  'payments:syncPaymentStatus': {
    kind: 'action',
    args: ['reference', 'token'],
    required: ['reference'],
  },
  'plans:archivePlan': { kind: 'mutation', args: ['planId', 'token'], required: ['planId'] },
  'plans:createPlan': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'plans:getPlan': { kind: 'query', args: ['code', 'token'], required: ['code'] },
  'plans:listAllPlans': { kind: 'query', args: ['token'], required: [] },
  'plans:listPlans': { kind: 'query', args: ['token'], required: [] },
  'plans:reinstatePlan': { kind: 'mutation', args: ['planId', 'token'], required: ['planId'] },
  'plans:seedDefaultPlans': { kind: 'mutation', args: ['token'], required: [] },
  'plans:updatePlan': {
    kind: 'mutation',
    args: ['planId', 'input', 'token'],
    required: ['planId', 'input'],
  },
  'platform/agencies:approvalCounts': { kind: 'query', args: ['token'], required: [] },
  'platform/agencies:decideApproval': {
    kind: 'mutation',
    args: ['token', 'verificationId', 'decision', 'reviewNotes'],
    required: ['verificationId', 'decision'],
  },
  'platform/agencies:listAgencies': {
    kind: 'query',
    args: ['token', 'status', 'active', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/agencies:listApprovals': {
    kind: 'query',
    args: ['token', 'status', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/agencies:setAgencyActive': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'isActive', 'reason'],
    required: ['agencyId', 'isActive'],
  },
  'platform/analytics:metrics': { kind: 'query', args: ['token'], required: [] },
  'platform/analytics:series': { kind: 'query', args: ['token', 'days'], required: [] },
  'platform/analytics:trends': { kind: 'query', args: ['token', 'days'], required: [] },
  'platform/finance:decideRefund': {
    kind: 'mutation',
    args: ['token', 'refundId', 'decision', 'reason'],
    required: ['refundId', 'decision'],
  },
  'platform/finance:financeSummary': { kind: 'query', args: ['token'], required: [] },
  'platform/finance:listCommissionApprovals': {
    kind: 'query',
    args: ['token', 'decision', 'page', 'pageSize'],
    required: [],
  },
  'platform/finance:listCommissionSettlements': {
    kind: 'query',
    args: ['token', 'status', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/finance:listCommissions': {
    kind: 'query',
    args: ['token', 'status', 'agencyId', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/finance:listDisputes': {
    kind: 'query',
    args: ['token', 'status', 'kind', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/finance:listPayments': {
    kind: 'query',
    args: ['token', 'status', 'purpose', 'provider', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/finance:listRefundRequests': {
    kind: 'query',
    args: ['token', 'status', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/finance:listUnreconciled': {
    kind: 'query',
    args: ['token', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/finance:openDispute': {
    kind: 'mutation',
    args: [
      'token',
      'agencyId',
      'kind',
      'subject',
      'description',
      'requestedOutcome',
      'relatedType',
      'relatedId',
      'amountAtStake',
      'currency',
      'responseWindowDays',
    ],
    required: ['agencyId', 'kind', 'subject', 'description', 'requestedOutcome'],
  },
  'platform/finance:updateDispute': {
    kind: 'mutation',
    args: ['token', 'disputeId', 'status', 'note', 'resolution'],
    required: ['disputeId', 'status'],
  },
  'platform/moderation:decideListing': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'decision', 'reason'],
    required: ['propertyId', 'decision'],
  },
  'platform/moderation:listListings': {
    kind: 'query',
    args: ['token', 'status', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/moderation:listViewingPackages': {
    kind: 'query',
    args: ['token', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/moderation:listViewingPasses': {
    kind: 'query',
    args: ['token', 'status', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/moderation:moderationCounts': { kind: 'query', args: ['token'], required: [] },
  'platform/moderation:setPackageActive': {
    kind: 'mutation',
    args: ['token', 'packageId', 'isActive', 'reason'],
    required: ['packageId', 'isActive'],
  },
  'platform/oversight:getConfig': { kind: 'query', args: ['token', 'key'], required: ['key'] },
  'platform/oversight:listAuditActions': { kind: 'query', args: ['token'], required: [] },
  'platform/oversight:listAuditLogs': {
    kind: 'query',
    args: ['token', 'action', 'entityType', 'actorUserId', 'outcome', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/oversight:listConfig': { kind: 'query', args: ['token'], required: [] },
  'platform/oversight:listFraudSignals': {
    kind: 'query',
    args: ['token', 'status', 'severity', 'kind', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/oversight:raiseFraudSignal': {
    kind: 'mutation',
    args: [
      'token',
      'kind',
      'severity',
      'summary',
      'evidence',
      'agencyId',
      'subjectUserId',
      'relatedType',
      'relatedId',
    ],
    required: ['kind', 'severity', 'summary', 'evidence'],
  },
  'platform/oversight:scanFraud': { kind: 'query', args: ['token'], required: [] },
  'platform/oversight:securityControl': {
    kind: 'query',
    args: ['token', 'area'],
    required: ['area'],
  },
  'platform/oversight:securityPosture': { kind: 'query', args: ['token'], required: [] },
  'platform/oversight:setConfig': {
    kind: 'mutation',
    args: ['token', 'key', 'value', 'reason'],
    required: ['key', 'value'],
  },
  'platform/oversight:updateFraudSignal': {
    kind: 'mutation',
    args: ['token', 'signalId', 'status', 'resolutionNote'],
    required: ['signalId', 'status'],
  },
  'platform/overview:overview': { kind: 'query', args: ['token'], required: [] },
  'platform/users:decideAgentVerification': {
    kind: 'mutation',
    args: ['token', 'userId', 'decision', 'notes'],
    required: ['userId', 'decision'],
  },
  'platform/users:decideLandlordVerification': {
    kind: 'mutation',
    args: ['token', 'landlordId', 'isVerified', 'notes'],
    required: ['landlordId', 'isVerified'],
  },
  'platform/users:listAgentVerifications': {
    kind: 'query',
    args: ['token', 'status', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/users:listLandlordVerifications': {
    kind: 'query',
    args: ['token', 'status', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/users:listUsers': {
    kind: 'query',
    args: ['token', 'role', 'state', 'kycStatus', 'search', 'page', 'pageSize'],
    required: [],
  },
  'platform/users:setUserRole': {
    kind: 'mutation',
    args: ['token', 'userId', 'role', 'reason'],
    required: ['userId', 'role'],
  },
  'platform/users:setUserSuspended': {
    kind: 'mutation',
    args: ['token', 'userId', 'isSuspended', 'reason'],
    required: ['userId', 'isSuspended'],
  },
  'platform/users:userCounts': { kind: 'query', args: ['token'], required: [] },
  'portfolio:getLandlordPortfolio': {
    kind: 'query',
    args: ['landlordId', 'periodStart', 'periodEnd', 'token'],
    required: ['landlordId'],
  },
  'portfolio:listLandlordOwnerships': {
    kind: 'query',
    args: ['landlordId', 'token'],
    required: ['landlordId'],
  },
  'portfolio:listPropertyOwnerships': {
    kind: 'query',
    args: ['propertyId', 'token'],
    required: ['propertyId'],
  },
  'portfolio:myPortfolio': {
    kind: 'query',
    args: ['periodStart', 'periodEnd', 'token'],
    required: [],
  },
  'portfolio:recordPropertyOwnership': {
    kind: 'mutation',
    args: [
      'propertyId',
      'landlordId',
      'ownershipType',
      'sharePercent',
      'isPrimary',
      'acquiredOn',
      'notes',
      'token',
    ],
    required: ['propertyId', 'landlordId'],
  },
  'portfolio:registerLandlord': {
    kind: 'mutation',
    args: [
      'agencyId',
      'fullName',
      'phone',
      'email',
      'companyName',
      'alternativePhone',
      'nationalIdNumber',
      'tinNumber',
      'bankName',
      'bankAccountName',
      'bankAccountNumber',
      'physicalAddress',
      'district',
      'token',
    ],
    required: ['agencyId', 'fullName', 'phone'],
  },
  'properties:archiveProperty': {
    kind: 'mutation',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'properties:changePropertyStatus': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'status', 'rejectionReason'],
    required: ['propertyId', 'status'],
  },
  'properties:createProperty': {
    kind: 'mutation',
    args: ['token', 'agencyId', 'input'],
    required: ['agencyId', 'input'],
  },
  'properties:deleteProperty': {
    kind: 'mutation',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'properties:getListingHistory': { kind: 'query', args: ['propertyId'], required: ['propertyId'] },
  'properties:getProperty': {
    kind: 'query',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'properties:getPropertyBySlug': { kind: 'query', args: ['token', 'slug'], required: ['slug'] },
  'properties:getPublicStats': { kind: 'query', args: [], required: [] },
  'properties:getSearchFacets': { kind: 'query', args: ['filters'], required: [] },
  'properties:listPopularLocations': { kind: 'query', args: ['limit'], required: [] },
  'properties:listProperties': {
    kind: 'query',
    args: ['token', 'filters', 'cursor', 'limit'],
    required: [],
  },
  'properties:listPropertiesByAgency': {
    kind: 'query',
    args: ['agencyId', 'limit'],
    required: ['agencyId'],
  },
  'properties:listPropertiesByAgent': {
    kind: 'query',
    args: ['agentId', 'limit'],
    required: ['agentId'],
  },
  'properties:listPropertiesOnMap': {
    kind: 'query',
    args: ['north', 'south', 'east', 'west', 'limit'],
    required: ['north', 'south', 'east', 'west'],
  },
  'properties:listSimilarProperties': {
    kind: 'query',
    args: ['propertyId', 'limit'],
    required: ['propertyId'],
  },
  'properties:recordPropertyView': {
    kind: 'mutation',
    args: ['propertyId', 'ipAddress'],
    required: ['propertyId'],
  },
  'properties:restoreProperty': {
    kind: 'mutation',
    args: ['token', 'propertyId'],
    required: ['propertyId'],
  },
  'properties:setPropertyVerification': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'isVerified'],
    required: ['propertyId', 'isVerified'],
  },
  'properties:updateProperty': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'input'],
    required: ['propertyId', 'input'],
  },
  'propertyMedia:attachMedia': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'mediaId', 'caption', 'position'],
    required: ['propertyId', 'mediaId'],
  },
  'propertyMedia:createUploadUrl': {
    kind: 'mutation',
    args: [
      'token',
      'propertyId',
      'kind',
      'contentType',
      'sizeBytes',
      'fileName',
      'width',
      'height',
    ],
    required: ['propertyId', 'kind', 'contentType', 'sizeBytes'],
  },
  'propertyMedia:detachMedia': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'mediaId'],
    required: ['propertyId', 'mediaId'],
  },
  'propertyMedia:listMedia': {
    kind: 'query',
    args: ['propertyId', 'token'],
    required: ['propertyId'],
  },
  'propertyMedia:registerMedia': {
    kind: 'mutation',
    args: [
      'token',
      'propertyId',
      'storageId',
      'kind',
      'contentType',
      'sizeBytes',
      'width',
      'height',
      'caption',
    ],
    required: ['propertyId', 'storageId', 'kind'],
  },
  'propertyMedia:reorderMedia': {
    kind: 'mutation',
    args: ['token', 'propertyId', 'mediaIds'],
    required: ['propertyId', 'mediaIds'],
  },
  'rent:applyPaymentToInvoice': {
    kind: 'mutation',
    args: ['invoiceId', 'paymentId', 'token'],
    required: ['invoiceId', 'paymentId'],
  },
  'rent:generateRentInvoices': {
    kind: 'mutation',
    args: ['leaseId', 'periodStart', 'periodEnd', 'skipExisting', 'token'],
    required: ['leaseId'],
  },
  'rent:getArrearsReport': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'rent:getLeaseLedger': { kind: 'query', args: ['leaseId', 'token'], required: ['leaseId'] },
  'rent:issueRentInvoice': {
    kind: 'mutation',
    args: ['leaseId', 'periodStart', 'periodEnd', 'amount', 'dueDate', 'token'],
    required: ['leaseId', 'periodStart', 'periodEnd', 'amount', 'dueDate'],
  },
  'rent:listLeasePayments': { kind: 'query', args: ['leaseId', 'token'], required: ['leaseId'] },
  'rent:listMyInvoices': { kind: 'query', args: ['token'], required: [] },
  'rent:listMyPayments': { kind: 'query', args: ['token'], required: [] },
  'rent:listRentInvoices': {
    kind: 'query',
    args: ['agencyId', 'leaseId', 'token'],
    required: ['agencyId'],
  },
  'rent:listRentReminders': {
    kind: 'query',
    args: ['agencyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'rent:myRentSummary': { kind: 'query', args: ['token'], required: [] },
  'rent:recordDeposit': {
    kind: 'mutation',
    args: ['leaseId', 'amount', 'currency', 'receivedAt', 'notes', 'token'],
    required: ['leaseId', 'amount'],
  },
  'rent:recordRentPayment': {
    kind: 'mutation',
    args: [
      'leaseId',
      'amount',
      'invoiceId',
      'periodKey',
      'method',
      'paymentReference',
      'reference',
      'kind',
      'receivedAt',
      'token',
    ],
    required: ['leaseId', 'amount', 'method', 'paymentReference'],
  },
  'rent:scheduleReminders': {
    kind: 'mutation',
    args: ['leaseId', 'channel', 'token'],
    required: ['leaseId'],
  },
  'rent:sendReminder': {
    kind: 'mutation',
    args: ['reminderId', 'token'],
    required: ['reminderId'],
  },
  'rent:settleDeposit': {
    kind: 'mutation',
    args: ['depositId', 'deductions', 'refundAmount', 'notes', 'token'],
    required: ['depositId'],
  },
  'rent:voidRentInvoice': {
    kind: 'mutation',
    args: ['invoiceId', 'reason', 'token'],
    required: ['invoiceId'],
  },
  'reports:agencyPaymentReport': {
    kind: 'query',
    args: ['agencyId', 'filters', 'token'],
    required: ['agencyId'],
  },
  'saas:agencyUsage': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'saas:listInvoices': { kind: 'query', args: ['token', 'status'], required: [] },
  'saas:listPayments': { kind: 'query', args: ['token'], required: [] },
  'saas:listSubscriptions': { kind: 'query', args: ['token', 'status', 'search'], required: [] },
  'saas:overview': { kind: 'query', args: ['token'], required: [] },
  'saas:provisionMissing': { kind: 'mutation', args: ['token'], required: [] },
  'seed:seedDemoData': {
    kind: 'mutation',
    args: ['token', 'payload', 'replace'],
    required: ['token', 'payload'],
  },
  'subscriptions:cancel': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'subscriptions:changePlan': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'subscriptions:getAccess': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'subscriptions:getSubscription': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'subscriptions:getUsage': { kind: 'query', args: ['agencyId', 'token'], required: ['agencyId'] },
  'subscriptions:listEvents': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'subscriptions:listInvoices': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'subscriptions:listOptions': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'subscriptions:listPayments': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'subscriptions:recordPayment': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'subscriptions:register': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'subscriptions:renew': { kind: 'mutation', args: ['agencyId', 'token'], required: ['agencyId'] },
  'subscriptions:resume': { kind: 'mutation', args: ['agencyId', 'token'], required: ['agencyId'] },
  'subscriptions:sweep': { kind: 'mutation', args: ['token', 'cronToken'], required: [] },
  'tenants:getTenant': { kind: 'query', args: ['tenantId', 'token'], required: ['tenantId'] },
  'tenants:listLandlordTenants': { kind: 'query', args: ['token'], required: [] },
  'tenants:listTenants': {
    kind: 'query',
    args: ['agencyId', 'propertyId', 'token'],
    required: ['agencyId'],
  },
  'tenants:markNotificationsRead': {
    kind: 'mutation',
    args: ['notificationIds', 'token'],
    required: [],
  },
  'tenants:myNotifications': { kind: 'query', args: ['token'], required: [] },
  'tenants:myRenewals': { kind: 'query', args: ['token'], required: [] },
  'tenants:myTenancy': { kind: 'query', args: ['token'], required: [] },
  'tenants:notifyTenant': {
    kind: 'mutation',
    args: ['tenantId', 'title', 'body', 'href', 'token'],
    required: ['tenantId', 'title', 'body'],
  },
  'tenants:onboardTenant': {
    kind: 'mutation',
    args: [
      'agencyId',
      'propertyId',
      'fullName',
      'phone',
      'email',
      'nationalIdNumber',
      'occupation',
      'emergencyContactName',
      'emergencyContactPhone',
      'notes',
      'token',
    ],
    required: ['agencyId', 'propertyId', 'fullName', 'phone'],
  },
  'tenants:updateTenant': {
    kind: 'mutation',
    args: [
      'tenantId',
      'fullName',
      'phone',
      'email',
      'occupation',
      'emergencyContactName',
      'emergencyContactPhone',
      'nationalIdNumber',
      'kycStatus',
      'status',
      'notes',
      'token',
    ],
    required: ['tenantId'],
  },
  'tenants:verifyLandlordTenant': {
    kind: 'mutation',
    args: ['tenantId', 'kycStatus', 'notes', 'token'],
    required: ['tenantId', 'kycStatus'],
  },
  'transactions:acceptOffer': {
    kind: 'mutation',
    args: ['agencyId', 'offerId', 'note', 'token'],
    required: ['agencyId', 'offerId'],
  },
  'transactions:cancelTransaction': {
    kind: 'mutation',
    args: ['agencyId', 'transactionId', 'reason', 'token'],
    required: ['agencyId', 'transactionId', 'reason'],
  },
  'transactions:commentOnOffer': {
    kind: 'mutation',
    args: ['agencyId', 'offerId', 'note', 'token'],
    required: ['agencyId', 'offerId', 'note'],
  },
  'transactions:completeTransaction': {
    kind: 'mutation',
    args: ['agencyId', 'transactionId', 'finalPaymentId', 'note', 'token'],
    required: ['agencyId', 'transactionId'],
  },
  'transactions:counterOffer': {
    kind: 'mutation',
    args: [
      'agencyId',
      'offerId',
      'amount',
      'currency',
      'paymentPeriod',
      'termMonths',
      'depositAmount',
      'conditions',
      'expiresAt',
      'offeredBy',
      'notes',
      'token',
    ],
    required: ['agencyId', 'offerId', 'amount'],
  },
  'transactions:createOffer': {
    kind: 'mutation',
    args: [
      'agencyId',
      'propertyId',
      'customerId',
      'threadId',
      'kind',
      'offeredBy',
      'amount',
      'currency',
      'paymentPeriod',
      'termMonths',
      'depositAmount',
      'conditions',
      'expiresAt',
      'notes',
      'token',
    ],
    required: ['agencyId', 'propertyId', 'amount'],
  },
  'transactions:getMyDeal': {
    kind: 'query',
    args: ['transactionId', 'token'],
    required: ['transactionId'],
  },
  'transactions:getNegotiation': {
    kind: 'query',
    args: ['threadId', 'token'],
    required: ['threadId'],
  },
  'transactions:getTransaction': {
    kind: 'query',
    args: ['transactionId', 'token'],
    required: ['transactionId'],
  },
  'transactions:listMyDeals': { kind: 'query', args: ['token'], required: [] },
  'transactions:listOffers': {
    kind: 'query',
    args: ['agencyId', 'propertyId', 'status', 'token'],
    required: ['agencyId'],
  },
  'transactions:listTransactions': {
    kind: 'query',
    args: ['agencyId', 'stage', 'kind', 'token'],
    required: ['agencyId'],
  },
  'transactions:recordPayment': {
    kind: 'mutation',
    args: [
      'agencyId',
      'paymentId',
      'amount',
      'method',
      'paymentReference',
      'reference',
      'receivedAt',
      'token',
    ],
    required: ['agencyId', 'paymentId', 'amount', 'method', 'paymentReference'],
  },
  'transactions:respondToOffer': {
    kind: 'mutation',
    args: ['agencyId', 'offerId', 'response', 'reason', 'token'],
    required: ['agencyId', 'offerId', 'response'],
  },
  'transactions:schedulePayment': {
    kind: 'mutation',
    args: ['agencyId', 'transactionId', 'kind', 'amount', 'currency', 'dueDate', 'notes', 'token'],
    required: ['agencyId', 'transactionId', 'amount'],
  },
  'trust:confirmListingAvailability': {
    kind: 'mutation',
    args: ['propertyId', 'token', 'availabilityStatus', 'notes'],
    required: ['propertyId', 'availabilityStatus'],
  },
  'trust:decideDuplicateListingFlag': {
    kind: 'mutation',
    args: ['flagId', 'token', 'status', 'resolution'],
    required: ['flagId', 'status'],
  },
  'trust:decideListingReport': {
    kind: 'mutation',
    args: ['reportId', 'token', 'status', 'resolution'],
    required: ['reportId', 'status'],
  },
  'trust:decidePropertyVerification': {
    kind: 'mutation',
    args: ['verificationId', 'token', 'decision', 'reviewNotes'],
    required: ['verificationId', 'decision'],
  },
  'trust:getListingFreshness': { kind: 'query', args: ['propertyId'], required: ['propertyId'] },
  'trust:getPublicPropertyReviews': {
    kind: 'query',
    args: ['propertyId'],
    required: ['propertyId'],
  },
  'trust:listDuplicateListingFlags': { kind: 'query', args: ['token'], required: [] },
  'trust:listListingReports': { kind: 'query', args: ['token', 'status'], required: [] },
  'trust:listPropertyReviewsForModeration': { kind: 'query', args: ['token'], required: [] },
  'trust:listPropertyVerificationQueue': { kind: 'query', args: ['token'], required: [] },
  'trust:moderatePropertyReview': {
    kind: 'mutation',
    args: ['reviewId', 'token', 'decision'],
    required: ['reviewId', 'decision'],
  },
  'trust:scanDuplicateListings': { kind: 'mutation', args: ['token'], required: [] },
  'trust:submitListingReport': {
    kind: 'mutation',
    args: ['propertyId', 'token', 'category', 'description', 'evidenceStorageIds'],
    required: ['propertyId', 'category', 'description'],
  },
  'trust:submitPropertyReview': {
    kind: 'mutation',
    args: ['propertyId', 'token', 'rating', 'comment'],
    required: ['propertyId', 'rating'],
  },
  'trust:submitPropertyVerification': {
    kind: 'mutation',
    args: ['propertyId', 'token', 'evidenceReferences', 'inspectionRequired'],
    required: ['propertyId'],
  },
  'users:createAvatarUploadUrl': {
    kind: 'mutation',
    args: ['token', 'contentType', 'sizeBytes'],
    required: ['contentType', 'sizeBytes'],
  },
  'users:getPublicProfile': { kind: 'query', args: ['userId'], required: ['userId'] },
  'users:me': { kind: 'query', args: ['token'], required: [] },
  'users:myAgencies': { kind: 'query', args: ['token'], required: [] },
  'users:registerPushToken': {
    kind: 'mutation',
    args: ['token', 'pushToken', 'platform', 'deviceName'],
    required: ['pushToken', 'platform'],
  },
  'users:setAvatar': { kind: 'mutation', args: ['token', 'storageId'], required: ['storageId'] },
  'users:updateProfile': { kind: 'mutation', args: ['token', 'input'], required: ['input'] },
  'viewingPackages:createPackage': {
    kind: 'mutation',
    args: ['agencyId', 'input', 'token'],
    required: ['agencyId', 'input'],
  },
  'viewingPackages:getPackage': {
    kind: 'query',
    args: ['packageId', 'token'],
    required: ['packageId'],
  },
  'viewingPackages:listCatalogue': { kind: 'query', args: ['agencyId'], required: [] },
  'viewingPackages:listEligibleProperties': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: [],
  },
  'viewingPackages:listPackages': {
    kind: 'query',
    args: ['agencyId', 'token'],
    required: ['agencyId'],
  },
  'viewingPackages:listParticipatingAgencies': { kind: 'query', args: ['token'], required: [] },
  'viewingPackages:setPackageState': {
    kind: 'mutation',
    args: ['packageId', 'isActive', 'isPublished', 'token'],
    required: ['packageId'],
  },
  'viewingPackages:updatePackage': {
    kind: 'mutation',
    args: ['packageId', 'input', 'token'],
    required: ['packageId', 'input'],
  },
  'viewingPasses:confirmViewingPass': {
    kind: 'mutation',
    args: ['passId', 'token'],
    required: ['passId'],
  },
  'viewingPasses:getViewingPass': { kind: 'query', args: ['token', 'code'], required: ['code'] },
  'viewingPasses:requestViewingPass': {
    kind: 'mutation',
    args: ['token', 'input'],
    required: ['input'],
  },
  'viewingPayments:expireUnpaidViewings': {
    kind: 'mutation',
    args: ['at', 'cronToken'],
    required: ['cronToken'],
  },
  'viewingPayments:getViewingAccess': {
    kind: 'query',
    args: ['input', 'token'],
    required: ['input'],
  },
  'viewingPayments:simulateSandboxViewingPayment': {
    kind: 'mutation',
    args: ['reference'],
    required: ['reference'],
  },
  'viewingPayments:startViewing': { kind: 'action', args: ['input', 'token'], required: ['input'] },
  'viewings:acknowledgeViewing': {
    kind: 'mutation',
    args: ['bookingId', 'token'],
    required: ['bookingId'],
  },
  'viewings:addViewingFollowUp': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'viewings:agentSchedule': { kind: 'query', args: ['date', 'token'], required: ['date'] },
  'viewings:bookViewings': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'viewings:cancelBooking': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'viewings:completeViewingFollowUp': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'viewings:confirmViewing': {
    kind: 'mutation',
    args: ['bookingId', 'token'],
    required: ['bookingId'],
  },
  'viewings:describeSlot': { kind: 'query', args: ['bookingId'], required: ['bookingId'] },
  'viewings:getViewingDetail': {
    kind: 'query',
    args: ['bookingId', 'token'],
    required: ['bookingId'],
  },
  'viewings:listAgentViewings': { kind: 'query', args: ['date', 'token'], required: [] },
  'viewings:listAvailableSlots': {
    kind: 'query',
    args: ['propertyId', 'date', 'agentId'],
    required: ['propertyId', 'date'],
  },
  'viewings:listBookableProperties': { kind: 'query', args: ['token'], required: [] },
  'viewings:listDueReminders': { kind: 'query', args: ['at', 'token'], required: [] },
  'viewings:listViewingFeedback': { kind: 'query', args: ['propertyId', 'token'], required: [] },
  'viewings:moveViewing': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'viewings:myViewingHistory': { kind: 'query', args: ['token'], required: [] },
  'viewings:recordAttendance': { kind: 'mutation', args: ['input', 'token'], required: ['input'] },
  'viewings:runViewingReminders': {
    kind: 'mutation',
    args: ['at', 'cronToken'],
    required: ['cronToken'],
  },
  'viewings:setViewingAvailability': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'viewings:setViewingMeetingPoint': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
  'viewings:startViewing': {
    kind: 'mutation',
    args: ['bookingId', 'token'],
    required: ['bookingId'],
  },
  'viewings:submitPostViewingDecision': {
    kind: 'mutation',
    args: ['bookingId', 'accessCode', 'decision', 'notes', 'token'],
    required: ['bookingId', 'decision'],
  },
  'viewings:submitViewingFeedback': {
    kind: 'mutation',
    args: ['input', 'token'],
    required: ['input'],
  },
};

/**
 * Does the function take a session token?
 *
 * A function that does not take one is called without a token, even when
 * somebody is signed in — the backend rejects a call that carries an argument
 * it did not ask for.
 */
export function acceptsSessionToken(name: string): boolean {
  return CONVEX_FUNCTIONS[name as ConvexFunctionName]?.args.includes('token') ?? false;
}

/**
 * Does the function insist on a session token?
 *
 * A function that does cannot be called by an anonymous visitor at all.
 */
export function requiresSessionToken(name: string): boolean {
  const spec = CONVEX_FUNCTIONS[name as ConvexFunctionName];
  if (!spec) return false;

  return spec.required.includes('token');
}

/**
 * The names of every public Convex function.
 */
export const CONVEX_FUNCTION_NAMES: readonly ConvexFunctionName[] = Object.keys(
  CONVEX_FUNCTIONS,
).sort() as ConvexFunctionName[];
