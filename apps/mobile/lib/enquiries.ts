import { convexMutation, convexQuery } from './session';
import type { AgentEnquiry } from '@webinfo-net/shared/catalogue';

/**
 * The agency's enquiries, on the phone.
 *
 * An enquiry is somebody who has asked about a listing. The agent who owns
 * that listing is told the moment it arrives — that is automatic, and it needs
 * no decision.
 *
 * The landlord is told later, and only when the agent decides to tell them.
 * The phone is where an agency works when it is out visiting properties, so
 * the decision has to be reachable from here and not only from a desk.
 */

/** The enquiries waiting to be answered. */
export async function getMobileEnquiries(agencyId: string): Promise<AgentEnquiry[]> {
  try {
    return await convexQuery<AgentEnquiry[]>('inquiries:listEnquiries', { agencyId });
  } catch {
    return [];
  }
}

/**
 * One enquiry.
 */
export async function getMobileEnquiry(inquiryId: string): Promise<AgentEnquiry | null> {
  try {
    return await convexQuery<AgentEnquiry | null>('inquiries:getEnquiry', { inquiryId });
  } catch {
    return null;
  }
}

/**
 * Tell the landlord that somebody is interested.
 *
 * This is the second half of the conversation, and it is the agent's to
 * start. The backend refuses it when the landlord has no account to notify,
 * and says why, so the phone can offer the number to call instead.
 */
export async function notifyMobileLandlord(inquiryId: string): Promise<string> {
  const result = await convexMutation<{ landlordName: string }>(
    'inquiries:notifyLandlordOfInquiry',
    { inquiryId },
  );

  return result.landlordName;
}

/**
 * Close an enquiry.
 */
export async function resolveMobileInquiry(inquiryId: string): Promise<void> {
  await convexMutation<string>('inquiries:resolveInquiry', { inquiryId });
}
