/**
 * The agency's enquiries.
 *
 * An enquiry is somebody who asked about a listing. It is the first thing that
 * happens when a customer makes contact, and the agent who owns the listing is
 * told about it the moment it arrives.
 *
 * The landlord is told later, and only when the agent decides to tell them —
 * so the data the screens show carries that decision with it: who the enquiry
 * is about, which agent owns the listing, and whether the landlord has been
 * told yet.
 */
import { convexQuery, isConvexConfigured } from './convex-client';
import { getSessionToken } from '@/lib/auth/session';
import type { AgentEnquiry } from '@webinfo-net/shared/catalogue';

/**
 * The enquiries waiting for the agency.
 *
 * An agent sees the enquiries on their own listings; anybody else who may
 * respond to enquiries sees the whole agency's.
 */
export async function getEnquiries(agencyId: string): Promise<AgentEnquiry[]> {
  if (!isConvexConfigured()) return [];

  const token = await getSessionToken();
  if (!token) return [];

  try {
    return await convexQuery<AgentEnquiry[]>('inquiries:listEnquiries', { agencyId }, token);
  } catch {
    return [];
  }
}

/**
 * One enquiry.
 */
export async function getEnquiry(inquiryId: string): Promise<AgentEnquiry | null> {
  if (!isConvexConfigured()) return null;

  const token = await getSessionToken();
  if (!token) return null;

  try {
    return await convexQuery<AgentEnquiry | null>('inquiries:getEnquiry', { inquiryId }, token);
  } catch {
    return null;
  }
}
