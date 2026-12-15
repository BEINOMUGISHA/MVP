'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import type {
  DisputeKind,
  DisputeResolution,
  DisputeStatus,
  FraudSignalKind,
  FraudSignalSeverity,
  FraudSignalStatus,
  PlatformConfigKey,
} from '@webinfo-net/shared';

import {
  decideAgentVerification,
  decideAgencyApproval,
  decideLandlordVerification,
  decideListing,
  decideRefund,
  openPlatformDispute,
  raiseFraudSignal,
  setAgencyActive,
  setPackageActive,
  setPlatformConfig,
  setUserRole,
  setUserSuspended,
  updateFraudSignal,
  updatePlatformDispute,
  decideListingReport,
  moderatePropertyReview,
  decideDuplicateListingFlag,
  scanDuplicateListings,
} from '@/lib/data/platform-admin-repository';

/**
 * The platform administrator's actions.
 *
 * Every decision an administrator makes is a server action. There is no
 * client-side path to any of them: the browser asks the server to do the
 * thing, and the server checks the caller's authority before it does it.
 *
 * Each action ends by going back to the screen it came from, carrying a
 * note about what happened. A screen that silently swallows a refusal is a
 * screen that teaches an administrator the wrong thing about the platform.
 */

/** The path to return to after an action. */
function returnTo(formData: FormData): string {
  const back = formData.get('back');
  if (typeof back === 'string' && back.startsWith('/admin')) return back;
  return '/admin';
}

/**
 * Go back to the screen, with a note about what happened.
 *
 * The note is shown once and then disappears, because a message that stays
 * on the screen after the administrator has acted on it stops being news.
 */
function finish(formData: FormData, path: string, message: string, ok = true): never {
  const target = new URL(returnTo(formData), 'http://localhost');
  target.searchParams.set('notice', ok ? 'ok' : 'error');
  target.searchParams.set('message', message);
  revalidatePath(path);
  revalidatePath('/admin', 'layout');
  redirect(`${target.pathname}${target.search}`);
}

/**
 * Run an action, turning a refusal into a message rather than an error page.
 */
async function guard(
  formData: FormData,
  path: string,
  action: () => Promise<unknown>,
  success: string,
): Promise<never> {
  try {
    await action();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'That did not work.';
    return finish(formData, path, message, false);
  }

  return finish(formData, path, success, true);
}

/** Read a string field. */
function text(formData: FormData, name: string): string | undefined {
  const value = formData.get(name);
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/* -------------------------------------------------------------------------- */
/* Agencies                                                                     */
/* -------------------------------------------------------------------------- */

/** Approve or turn down an agency's request to join the platform. */
export async function decideAgencyApprovalAction(formData: FormData) {
  const verificationId = text(formData, 'verificationId');
  const decision = text(formData, 'decision');
  const reviewNotes = text(formData, 'reviewNotes');

  if (!verificationId || (decision !== 'approved' && decision !== 'rejected')) {
    return finish(formData, '/admin/approvals', 'That decision was not understood.', false);
  }

  return guard(
    formData,
    '/admin/approvals',
    () => decideAgencyApproval({ verificationId, decision, reviewNotes }),
    decision === 'approved' ? 'The agency is approved.' : 'The request was turned down.',
  );
}

/** Turn an agency on or off. */
export async function setAgencyActiveAction(formData: FormData) {
  const agencyId = text(formData, 'agencyId');
  const isActive = formData.get('isActive') === 'true';
  const reason = text(formData, 'reason');

  if (!agencyId) {
    return finish(formData, '/admin/agencies', 'That agency was not identified.', false);
  }

  return guard(
    formData,
    '/admin/agencies',
    () => setAgencyActive({ agencyId, isActive, reason }),
    isActive ? 'The agency is switched on.' : 'The agency is switched off.',
  );
}

/* -------------------------------------------------------------------------- */
/* People                                                                       */
/* -------------------------------------------------------------------------- */

/** Suspend an account, or let it back in. */
export async function setUserSuspendedAction(formData: FormData) {
  const userId = text(formData, 'userId');
  const isSuspended = formData.get('isSuspended') === 'true';
  const reason = text(formData, 'reason');

  if (!userId) {
    return finish(formData, '/admin/users', 'That account was not identified.', false);
  }

  return guard(
    formData,
    '/admin/users',
    () => setUserSuspended({ userId, isSuspended, reason }),
    isSuspended ? 'The account is suspended.' : 'The account is active again.',
  );
}

/** Change the role of an account. */
export async function setUserRoleAction(formData: FormData) {
  const userId = text(formData, 'userId');
  const role = text(formData, 'role');
  const reason = text(formData, 'reason');

  if (!userId || !role) {
    return finish(formData, '/admin/users', 'That change was not understood.', false);
  }

  return guard(
    formData,
    '/admin/users',
    () => setUserRole({ userId, role, reason }),
    'The role was changed.',
  );
}

/** Decide whether an agent's identity is verified. */
export async function decideAgentVerificationAction(formData: FormData) {
  const userId = text(formData, 'userId');
  const decision = text(formData, 'decision');
  const notes = text(formData, 'notes');

  if (!userId || (decision !== 'verified' && decision !== 'rejected')) {
    return finish(formData, '/admin/agents', 'That decision was not understood.', false);
  }

  return guard(
    formData,
    '/admin/agents',
    () => decideAgentVerification({ userId, decision, notes }),
    decision === 'verified' ? 'The agent is verified.' : 'The agent was not verified.',
  );
}

/** Decide whether a landlord is verified. */
export async function decideLandlordVerificationAction(formData: FormData) {
  const landlordId = text(formData, 'landlordId');
  const isVerified = formData.get('isVerified') === 'true';
  const notes = text(formData, 'notes');

  if (!landlordId) {
    return finish(formData, '/admin/landlords', 'That landlord was not identified.', false);
  }

  return guard(
    formData,
    '/admin/landlords',
    () => decideLandlordVerification({ landlordId, isVerified, notes }),
    isVerified ? 'The landlord is verified.' : 'The landlord is no longer verified.',
  );
}

/* -------------------------------------------------------------------------- */
/* Marketplace                                                                  */
/* -------------------------------------------------------------------------- */

/** Publish a listing, or turn it down. */
export async function decideListingAction(formData: FormData) {
  const propertyId = text(formData, 'propertyId');
  const decision = text(formData, 'decision');
  const reason = text(formData, 'reason');

  if (!propertyId || (decision !== 'published' && decision !== 'rejected')) {
    return finish(formData, '/admin/listings', 'That decision was not understood.', false);
  }

  if (decision === 'rejected' && !reason) {
    return finish(formData, '/admin/listings', 'Say why the listing was turned down.', false);
  }

  return guard(
    formData,
    '/admin/listings',
    () => decideListing({ propertyId, decision, reason }),
    decision === 'published' ? 'The listing is live.' : 'The listing was turned down.',
  );
}

/** Turn a viewing package on or off. */
export async function setPackageActiveAction(formData: FormData) {
  const packageId = text(formData, 'packageId');
  const isActive = formData.get('isActive') === 'true';
  const reason = text(formData, 'reason');

  if (!packageId) {
    return finish(formData, '/admin/viewing-passes', 'That package was not identified.', false);
  }

  return guard(
    formData,
    '/admin/viewing-passes',
    () => setPackageActive({ packageId, isActive, reason }),
    isActive ? 'The package is on sale.' : 'The package is no longer on sale.',
  );
}

/** Resolve a customer listing report. */
export async function decideListingReportAction(formData: FormData) {
  const reportId = text(formData, 'reportId');
  const status = text(formData, 'status');
  const resolution = text(formData, 'resolution');
  if (
    !reportId ||
    (status !== 'investigating' && status !== 'resolved' && status !== 'dismissed')
  ) {
    return finish(formData, '/admin/trust', 'That report decision was not understood.', false);
  }
  return guard(
    formData,
    '/admin/trust',
    () => decideListingReport({ reportId, status, resolution }),
    'The listing report was updated.',
  );
}

/** Approve or reject a viewing-derived review. */
export async function moderatePropertyReviewAction(formData: FormData) {
  const reviewId = text(formData, 'reviewId');
  const decision = text(formData, 'decision');
  if (!reviewId || (decision !== 'approved' && decision !== 'rejected')) {
    return finish(formData, '/admin/trust', 'That review decision was not understood.', false);
  }
  return guard(
    formData,
    '/admin/trust',
    () => moderatePropertyReview({ reviewId, decision }),
    decision === 'approved' ? 'The review is public.' : 'The review was rejected.',
  );
}

/** Confirm or dismiss a duplicate-listing candidate. */
export async function decideDuplicateListingFlagAction(formData: FormData) {
  const flagId = text(formData, 'flagId');
  const status = text(formData, 'status');
  const resolution = text(formData, 'resolution');
  if (!flagId || (status !== 'confirmed' && status !== 'dismissed')) {
    return finish(formData, '/admin/trust', 'That duplicate decision was not understood.', false);
  }
  return guard(
    formData,
    '/admin/trust',
    () => decideDuplicateListingFlag({ flagId, status, resolution }),
    status === 'confirmed'
      ? 'The duplicate was confirmed.'
      : 'The duplicate candidate was dismissed.',
  );
}

/** Run duplicate detection across published listings. */
export async function scanDuplicateListingsAction(formData: FormData) {
  return guard(
    formData,
    '/admin/trust',
    () => scanDuplicateListings(),
    'The duplicate-listing scan completed.',
  );
}

/* -------------------------------------------------------------------------- */
/* Money                                                                        */
/* -------------------------------------------------------------------------- */

/** Decide on a refund request. */
export async function decideRefundAction(formData: FormData) {
  const refundId = text(formData, 'refundId');
  const decision = text(formData, 'decision');
  const reason = text(formData, 'reason');

  if (!refundId || (decision !== 'completed' && decision !== 'declined')) {
    return finish(formData, '/admin/refunds', 'That decision was not understood.', false);
  }

  if (decision === 'declined' && !reason) {
    return finish(formData, '/admin/refunds', 'Say why the refund is being declined.', false);
  }

  return guard(
    formData,
    '/admin/refunds',
    () => decideRefund({ refundId, decision, reason }),
    decision === 'completed' ? 'The refund was completed.' : 'The refund was declined.',
  );
}

/** Open a dispute. */
export async function openDisputeAction(formData: FormData) {
  const agencyId = text(formData, 'agencyId');
  const kind = text(formData, 'kind') as DisputeKind | undefined;
  const subject = text(formData, 'subject');
  const description = text(formData, 'description');
  const requestedOutcome = text(formData, 'requestedOutcome');
  const amountAtStake = text(formData, 'amountAtStake');
  const relatedType = text(formData, 'relatedType');
  const relatedId = text(formData, 'relatedId');

  if (!agencyId || !kind || !subject || !description || !requestedOutcome) {
    return finish(formData, '/admin/disputes', 'Fill in the case before opening it.', false);
  }

  return guard(
    formData,
    '/admin/disputes',
    () =>
      openPlatformDispute({
        agencyId,
        kind,
        subject,
        description,
        requestedOutcome,
        amountAtStake: amountAtStake ? Number(amountAtStake) : undefined,
        relatedType,
        relatedId,
      }),
    'The case was opened.',
  );
}

/** Move a dispute along. */
export async function updateDisputeAction(formData: FormData) {
  const disputeId = text(formData, 'disputeId');
  const status = text(formData, 'status') as DisputeStatus | undefined;
  const note = text(formData, 'note');
  const resolution = text(formData, 'resolution') as DisputeResolution | undefined;

  if (!disputeId || !status) {
    return finish(formData, '/admin/disputes', 'That change was not understood.', false);
  }

  return guard(
    formData,
    '/admin/disputes',
    () => updatePlatformDispute({ disputeId, status, note, resolution }),
    'The case was updated.',
  );
}

/* -------------------------------------------------------------------------- */
/* Oversight                                                                    */
/* -------------------------------------------------------------------------- */

/** Raise a fraud signal by hand. */
export async function raiseFraudSignalAction(formData: FormData) {
  const kind = text(formData, 'kind') as FraudSignalKind | undefined;
  const severity = text(formData, 'severity') as FraudSignalSeverity | undefined;
  const summary = text(formData, 'summary');
  const evidence = text(formData, 'evidence');
  const agencyId = text(formData, 'agencyId');
  const subjectUserId = text(formData, 'subjectUserId');

  if (!kind || !severity || !summary || !evidence) {
    return finish(formData, '/admin/fraud', 'Fill in the signal before raising it.', false);
  }

  return guard(
    formData,
    '/admin/fraud',
    () => raiseFraudSignal({ kind, severity, summary, evidence, agencyId, subjectUserId }),
    'The signal was raised.',
  );
}

/** Move a fraud signal through its triage. */
export async function updateFraudSignalAction(formData: FormData) {
  const signalId = text(formData, 'signalId');
  const status = text(formData, 'status') as FraudSignalStatus | undefined;
  const resolutionNote = text(formData, 'resolutionNote');

  if (!signalId || !status) {
    return finish(formData, '/admin/fraud', 'That change was not understood.', false);
  }

  return guard(
    formData,
    '/admin/fraud',
    () => updateFraudSignal({ signalId, status, resolutionNote }),
    'The signal was updated.',
  );
}

/** Change a platform setting. */
export async function setPlatformConfigAction(formData: FormData) {
  const key = text(formData, 'key') as PlatformConfigKey | undefined;
  const raw = text(formData, 'value');
  const reason = text(formData, 'reason');

  if (!key || raw === undefined) {
    return finish(formData, '/admin/settings', 'That setting was not understood.', false);
  }

  // The stored value keeps the kind the setting declares, so that a switch
  // does not come back as the string "true".
  const definition = CONFIG_VALUE_TYPES[key];
  const value =
    definition === 'boolean' ? raw === 'true' : definition === 'number' ? Number(raw) : raw;

  return guard(
    formData,
    '/admin/settings',
    () => setPlatformConfig({ key, value, reason }),
    'The setting was changed.',
  );
}

/**
 * The kind each setting holds.
 *
 * Kept here rather than in the form so that the form cannot disagree with
 * the backend about what a setting is.
 */
const CONFIG_VALUE_TYPES: Record<PlatformConfigKey, 'boolean' | 'number' | 'string'> = {
  'auto-approve-agencies': 'boolean',
  'auto-publish-listings': 'boolean',
  'viewing-passes-enabled': 'boolean',
  'payments-enabled': 'boolean',
  'platform-rental-commission-rate': 'number',
  'platform-sales-commission-rate': 'number',
  'max-active-viewing-credits': 'number',
  'refund-request-window-days': 'number',
  'dispute-response-window-days': 'number',
  'subscriptions-enabled': 'boolean',
};
