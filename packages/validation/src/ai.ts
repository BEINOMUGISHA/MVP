/**
 * Schemas for the assistant endpoints.
 *
 * The customer assistant takes free text, because that is the whole point of
 * it, so the text is bounded rather than parsed here. The agency assistant
 * takes a task and the records that task is about, and those are checked.
 */
import { z } from 'zod';

import { idSchema } from './common.js';

/** The question a customer asks the assistant. */
export const assistantQuestionSchema = z.object({
  query: z.string().trim().min(2, 'Tell the assistant what you are looking for.').max(500),
  conversationId: z.string().trim().max(64).optional(),
});

export type AssistantQuestionInput = z.infer<typeof assistantQuestionSchema>;

/** The jobs the agency assistant can be given. */
export const agencyTaskSchema = z.enum([
  'property-description',
  'lead-qualification',
  'follow-up-suggestions',
  'report-summary',
  'analytics-query',
  'support-assistance',
]);

export type AgencyTaskInput = z.infer<typeof agencyTaskSchema>;

/** The body of an agency assistant request. */
export const agencyAssistantRequestSchema = z.object({
  agencyId: idSchema,
  task: agencyTaskSchema,
  payload: z.record(z.string(), z.unknown()).optional(),
  conversationId: z.string().trim().max(64).optional(),
});

export type AgencyAssistantRequestInput = z.infer<typeof agencyAssistantRequestSchema>;

/** The body sent when a generated answer is checked against the records. */
export const finishTurnSchema = z.object({
  conversationId: idSchema,
  messageId: idSchema,
  text: z.string().max(8000).optional(),
  provider: z.string().max(64).optional(),
  model: z.string().max(128).optional(),
  inputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  costUsd: z.number().nonnegative().optional(),
  live: z.boolean().optional(),
});

export type FinishTurnInput = z.infer<typeof finishTurnSchema>;

/** The body of a decision on an approval. */
export const approvalDecisionSchema = z.object({
  approvalId: idSchema,
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(1000).optional(),
});

export type ApprovalDecisionInput = z.infer<typeof approvalDecisionSchema>;

/** The body used to create or change a workflow. */
export const workflowRequestSchema = z.object({
  agencyId: idSchema,
  workflowId: idSchema.optional(),
  kind: z.enum([
    'new-enquiry',
    'viewing-reminder',
    'payment-confirmation',
    'rent-reminder',
    'lease-expiry',
    'follow-up',
    'subscription-renewal',
  ]),
  isEnabled: z.boolean().optional(),
  limit: z.number().int().min(1).max(200).optional(),
  withinDays: z.number().int().min(1).max(365).optional(),
  requireApproval: z.boolean().optional(),
  notifyAgent: z.boolean().optional(),
});

export type WorkflowRequestInput = z.infer<typeof workflowRequestSchema>;
