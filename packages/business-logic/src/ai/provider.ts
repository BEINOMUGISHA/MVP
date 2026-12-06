/**
 * The shape of a language model call, and what it costs.
 *
 * The platform does not bind itself to one model vendor. Every assistant
 * feature talks to a provider through the interface below, and the deployment
 * decides which provider is live. That keeps the choice of vendor a
 * configuration decision rather than a change to the code, and it keeps the
 * cost accounting honest: every provider reports the tokens it used, and the
 * price of those tokens is looked up here.
 */

/* -------------------------------------------------------------------------- */
/* Features                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The jobs the assistants do.
 *
 * Each one is metered separately, because a report summary costs the
 * platform far more than a property description, and an agency needs to see
 * which of its people is spending what.
 */
export type AiFeature =
  | 'customer-search'
  | 'property-description'
  | 'lead-qualification'
  | 'follow-up-suggestions'
  | 'report-summary'
  | 'analytics-query'
  | 'support-assistance'
  | 'automation-composition';

/** Every feature, in the order they appear in usage reports. */
export const AI_FEATURES: readonly AiFeature[] = [
  'customer-search',
  'property-description',
  'lead-qualification',
  'follow-up-suggestions',
  'report-summary',
  'analytics-query',
  'support-assistance',
  'automation-composition',
];

/** A human-readable name for a feature. */
export function featureLabel(feature: AiFeature): string {
  switch (feature) {
    case 'customer-search':
      return 'Customer search';
    case 'property-description':
      return 'Property description';
    case 'lead-qualification':
      return 'Lead qualification';
    case 'follow-up-suggestions':
      return 'Follow-up suggestions';
    case 'report-summary':
      return 'Report summary';
    case 'analytics-query':
      return 'Analytics question';
    case 'support-assistance':
      return 'Support assistance';
    case 'automation-composition':
      return 'Automation drafting';
  }
}

/* -------------------------------------------------------------------------- */
/* Calls                                                                       */
/* -------------------------------------------------------------------------- */

/** A request for a completion. */
export interface AiCompletionRequest {
  /** The instructions that hold for the whole exchange. */
  system: string;
  /** The question or instruction to answer. */
  prompt: string;
  /** Which job this call is doing. */
  feature: AiFeature;
  /** The most the caller is willing to spend on the answer. */
  maxOutputTokens?: number;
  /** How much freedom the model has. Low is factual, which is what we want. */
  temperature?: number;
}

/** How many tokens a call used. */
export interface AiUsage {
  inputTokens: number;
  outputTokens: number;
}

/** The answer to a request. */
export interface AiCompletion {
  /** The generated text. */
  text: string;
  /** Which provider answered. */
  provider: string;
  /** Which model answered. */
  model: string;
  /** What the call cost in tokens. */
  usage: AiUsage;
  /** What the call cost in money, in US dollars. */
  costUsd: number;
  /**
   * Whether a model was actually called.
   *
   * When this is false the text was composed locally from the records, which
   * is what happens when no provider is configured or the budget is spent.
   */
  live: boolean;
}

/** A provider the deployment can talk to. */
export interface AiProvider {
  /** A stable identifier, e.g. "openai-compatible". */
  readonly id: string;
  /** The model this provider is configured to use. */
  readonly model: string;
  /** What a call costs. */
  readonly pricing: ModelPricing;
  /** Produce an answer. */
  complete(request: AiCompletionRequest): Promise<AiCompletion>;
}

/* -------------------------------------------------------------------------- */
/* Money                                                                       */
/* -------------------------------------------------------------------------- */

/** The price of a model's tokens, in US dollars per million tokens. */
export interface ModelPricing {
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

/**
 * Default prices for the models the platform knows about.
 *
 * These are the numbers the platform metered against when the price list was
 * written. A deployment may override them, because model prices move and a
 * stale price sheet makes a cost report quietly wrong.
 */
export const DEFAULT_MODEL_PRICING: Readonly<Record<string, ModelPricing>> = {
  'openai-compatible': { inputPerMillionUsd: 0.3, outputPerMillionUsd: 0.6 },
  anthropic: { inputPerMillionUsd: 3, outputPerMillionUsd: 15 },
  'anthropic-haiku': { inputPerMillionUsd: 0.8, outputPerMillionUsd: 4 },
  local: { inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
};

/**
 * What a call cost.
 *
 * @param pricing - The price sheet for the model that answered.
 * @param usage - The tokens the call used.
 */
export function estimateCostUsd(pricing: ModelPricing, usage: AiUsage): number {
  const input = (usage.inputTokens / 1_000_000) * pricing.inputPerMillionUsd;
  const output = (usage.outputTokens / 1_000_000) * pricing.outputPerMillionUsd;
  // Six decimal places: a single call costs fractions of a cent, and the
  // running total has to keep the fractions.
  return Math.round((input + output) * 1_000_000) / 1_000_000;
}

/**
 * What a call would cost at a given length, before it is made.
 *
 * The budget check runs before the call, so this is what it uses.
 */
export function estimateCallCostUsd(
  pricing: ModelPricing,
  estimatedInputTokens: number,
  estimatedOutputTokens: number,
): number {
  return estimateCostUsd(pricing, {
    inputTokens: estimatedInputTokens,
    outputTokens: estimatedOutputTokens,
  });
}

/* -------------------------------------------------------------------------- */
/* Budgets                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The limits a deployment or an agency puts on model spend.
 *
 * The limits are checked before every call. A call that would take the
 * spending past a limit is refused rather than made and reconciled
 * afterwards, because by then the money is already gone.
 */
export interface AiBudget {
  /** The most that may be spent in a day, in US dollars. */
  dailyLimitUsd: number;
  /** The most that may be spent in a month, in US dollars. */
  monthlyLimitUsd: number;
  /** The most one call may cost, in US dollars. */
  perCallLimitUsd: number;
  /** The most tokens one call may produce. */
  maxOutputTokens: number;
  /** Whether the deployment has paused model use entirely. */
  paused: boolean;
}

/** The budget a deployment starts with when nothing has been configured. */
export const DEFAULT_AI_BUDGET: AiBudget = {
  dailyLimitUsd: 5,
  monthlyLimitUsd: 50,
  perCallLimitUsd: 0.25,
  maxOutputTokens: 1200,
  paused: false,
};

/** What the budget says about a call that is about to be made. */
export type BudgetDecision =
  { allowed: true; remainingUsd: number } | { allowed: false; reason: string };

/**
 * Decide whether a call may be made.
 *
 * @param budget - The limits in force.
 * @param spentTodayUsd - What has been spent today.
 * @param spentThisMonthUsd - What has been spent this month.
 * @param estimatedCostUsd - What the call is expected to cost.
 */
export function checkBudget(
  budget: AiBudget,
  spentTodayUsd: number,
  spentThisMonthUsd: number,
  estimatedCostUsd: number,
): BudgetDecision {
  if (budget.paused) {
    return { allowed: false, reason: 'Model use is paused for this deployment.' };
  }
  if (estimatedCostUsd > budget.perCallLimitUsd) {
    return {
      allowed: false,
      reason: `The call would cost more than the ${budget.perCallLimitUsd} dollar limit for a single call.`,
    };
  }
  if (spentTodayUsd + estimatedCostUsd > budget.dailyLimitUsd) {
    return {
      allowed: false,
      reason: `This would take today's spending past the ${budget.dailyLimitUsd} dollar daily limit.`,
    };
  }
  if (spentThisMonthUsd + estimatedCostUsd > budget.monthlyLimitUsd) {
    return {
      allowed: false,
      reason: `This would take this month's spending past the ${budget.monthlyLimitUsd} dollar monthly limit.`,
    };
  }

  return {
    allowed: true,
    remainingUsd: Math.max(0, budget.monthlyLimitUsd - spentThisMonthUsd),
  };
}

/**
 * How many tokens a piece of text is worth.
 *
 * A rough count is enough: the estimate decides whether a call fits the
 * budget, and the provider's own figure decides what the call actually cost.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  // About four characters per token, which is close enough for English prose
  // and is the number most providers work to.
  return Math.ceil(text.length / 4);
}
