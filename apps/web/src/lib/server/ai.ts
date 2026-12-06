/**
 * Running an assistant turn from the web layer.
 *
 * The turn is three steps, and this file is the only place that knows the
 * order:
 *
 *  1. The backend reads the records, works out the answer and writes the
 *     question into the conversation.
 *  2. The model is asked to write the same answer in better words. This
 *     happens on the server, where the credentials are.
 *  3. The backend checks whatever came back against the records and records
 *     what the call cost.
 *
 * The answer that comes out of step one is already correct. Steps two and
 * three can only improve it or leave it alone — never replace it with
 * something the records do not support.
 */

import { AI_SYSTEM_PROMPT } from '@webinfo-net/business-logic';

import { convexAction, convexMutation } from '@/lib/data/convex-client';

/** What the backend sends back when a turn has been prepared. */
export interface PreparedTurn {
  conversationId: string;
  messageId: string;
  answer: string;
  interpretation?: unknown;
  clarifications?: string[];
  recordIds: string[];
  results?: unknown[];
  total?: number;
  modelAllowed: boolean;
  modelBlockedReason?: string;
  prompt?: string;
  feature: string;
}

/** What the caller ends up with. */
export interface AssistantAnswer {
  conversationId: string;
  messageId: string;
  /** The answer to show. */
  answer: string;
  /** Whether a model wrote it, as opposed to the platform composing it. */
  wasGenerated: boolean;
  /** Whether it was checked against the records and held up. */
  wasGrounded: boolean;
  /** What the check found, when it found something. */
  issues: string[];
  /** How the question was read. */
  interpretation?: unknown;
  /** Questions worth asking back. */
  clarifications?: string[];
  /** The matching listings. */
  results?: unknown[];
  /** How many listings matched. */
  total?: number;
  /** Why no model was used, when none was. */
  modelBlockedReason?: string;
}

/**
 * Take a prepared turn all the way to an answer.
 *
 * @param prepared - What the prepare step returned.
 * @param token - The session token, when there is one.
 */
export async function completeTurn(
  prepared: PreparedTurn,
  token?: string,
): Promise<AssistantAnswer> {
  const base: AssistantAnswer = {
    conversationId: prepared.conversationId,
    messageId: prepared.messageId,
    answer: prepared.answer,
    wasGenerated: false,
    wasGrounded: true,
    issues: [],
    interpretation: prepared.interpretation,
    clarifications: prepared.clarifications,
    results: prepared.results,
    total: prepared.total,
    modelBlockedReason: prepared.modelBlockedReason,
  };

  if (!prepared.modelAllowed || !prepared.prompt) {
    return base;
  }

  let completion:
    | {
        text: string;
        provider: string;
        model: string;
        inputTokens: number;
        outputTokens: number;
        costUsd: number;
        live: boolean;
      }
    | undefined;

  try {
    completion = await convexAction<typeof completion>(
      'ai:completeModel',
      {
        system: AI_SYSTEM_PROMPT,
        prompt: prepared.prompt,
        feature: prepared.feature,
      },
      token,
    );
  } catch {
    // A provider that is down, slow or misconfigured must not stop the
    // customer from getting an answer. The composed answer stands.
    return base;
  }

  if (!completion || !completion.live || !completion.text.trim()) {
    return base;
  }

  try {
    const finished = await convexMutation<{
      content: string;
      wasGrounded: boolean;
      issues: string[];
    }>(
      'ai:finishTurn',
      {
        conversationId: prepared.conversationId,
        messageId: prepared.messageId,
        text: completion.text,
        provider: completion.provider,
        model: completion.model,
        inputTokens: completion.inputTokens,
        outputTokens: completion.outputTokens,
        costUsd: completion.costUsd,
        live: true,
      },
      token,
    );

    return {
      ...base,
      answer: finished.content,
      wasGenerated: finished.wasGrounded,
      wasGrounded: finished.wasGrounded,
      issues: finished.issues,
    };
  } catch {
    return base;
  }
}
