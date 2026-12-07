/**
 * Talking to a language model, safely.
 *
 * Three rules shape this module.
 *
 * The key never leaves the server. It is read from the deployment's
 * environment inside the action that makes the call, and it is never written
 * to the database, never returned to a client and never accepted as an
 * argument. A caller can ask for a completion; it cannot ask for a call to
 * somewhere else with someone else's key.
 *
 * The budget is checked before the call, not after. A call that would take
 * the spending past a limit is refused, because by the time the money has
 * been spent there is nothing to refuse.
 *
 * The answer is checked against the records. A generated answer that states a
 * price, a room count or a place that the records do not support is thrown
 * away and the deterministic answer is used instead.
 */

import {
  DEFAULT_AI_BUDGET,
  DEFAULT_MODEL_PRICING,
  checkBudget,
  estimateCallCostUsd,
  estimateCostUsd,
  estimateTokens,
  type AiBudget,
  type AiCompletion,
  type AiCompletionRequest,
  type AiFeature,
  type AiProvider,
  type ModelPricing,
} from '@webinfo-net/business-logic';

import { startOfDay, startOfMonth as sharedStartOfMonth } from '@webinfo-net/shared';

import { now } from '../lib/session.js';
import type { Ctx, Id, MutationCtx } from '../lib/types.js';

/* -------------------------------------------------------------------------- */
/* Providers                                                                   */
/* -------------------------------------------------------------------------- */

/** The providers the platform knows how to talk to. */
export type ProviderId = 'openai-compatible' | 'anthropic' | 'local' | 'none';

/** The default endpoint for each provider. */
const DEFAULT_BASE_URLS: Readonly<Record<ProviderId, string>> = {
  'openai-compatible': 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com',
  local: 'http://127.0.0.1:11434/v1',
  none: '',
};

/** The default model for each provider. */
const DEFAULT_MODELS: Readonly<Record<ProviderId, string>> = {
  'openai-compatible': 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  local: 'llama3.1',
  none: '',
};

/**
 * Read the provider settings from the environment.
 *
 * These are read here and nowhere else. The key is never written down
 * anywhere that could end up in a database row, a log line or a response.
 */
export function readProviderEnvironment(): {
  providerId: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
} {
  const configured = (process.env.AI_PROVIDER ?? '').trim().toLowerCase();
  const providerId: ProviderId =
    configured === 'anthropic'
      ? 'anthropic'
      : configured === 'local'
        ? 'local'
        : configured === 'openai-compatible'
          ? 'openai-compatible'
          : 'none';

  const baseUrl = (process.env.AI_BASE_URL ?? '').trim() || DEFAULT_BASE_URLS[providerId];
  const model = (process.env.AI_MODEL ?? '').trim() || DEFAULT_MODELS[providerId];

  // The key is read only when the provider needs one, and a local provider
  // never does.
  const apiKey = providerId === 'local' ? '' : (process.env.AI_API_KEY ?? '').trim();

  return { providerId, baseUrl, apiKey, model };
}

/**
 * The provider the deployment is configured to use, if any.
 *
 * Returns `null` when no provider is configured, which is the signal to use
 * the deterministic answer instead of calling out.
 */
export function resolveProvider(): {
  id: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  pricing: ModelPricing;
} | null {
  const environment = readProviderEnvironment();
  if (environment.providerId === 'none') return null;
  if (environment.providerId !== 'local' && !environment.apiKey) return null;

  const pricing =
    DEFAULT_MODEL_PRICING[environment.providerId] ?? DEFAULT_MODEL_PRICING['openai-compatible']!;

  return {
    id: environment.providerId,
    baseUrl: environment.baseUrl,
    apiKey: environment.apiKey,
    model: environment.model,
    pricing,
  };
}

/* -------------------------------------------------------------------------- */
/* Budgets                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * The budget in force for an agency.
 *
 * The deployment's budget applies to everyone. An agency may set its own, and
 * where it does, the tighter of the two wins — an agency cannot raise its own
 * ceiling above the platform's.
 */
export async function resolveBudget(ctx: Ctx, agencyId?: Id<'agencies'>): Promise<AiBudget> {
  const deployment = await ctx.db
    .query('aiCostControls')
    .withIndex('by_agency', (q) => q.eq('agencyId', undefined))
    .first();

  let budget: AiBudget = {
    dailyLimitUsd: deployment?.dailyLimitUsd ?? DEFAULT_AI_BUDGET.dailyLimitUsd,
    monthlyLimitUsd: deployment?.monthlyLimitUsd ?? DEFAULT_AI_BUDGET.monthlyLimitUsd,
    perCallLimitUsd: deployment?.perCallLimitUsd ?? DEFAULT_AI_BUDGET.perCallLimitUsd,
    maxOutputTokens: deployment?.maxOutputTokens ?? DEFAULT_AI_BUDGET.maxOutputTokens,
    paused: deployment?.isPaused ?? DEFAULT_AI_BUDGET.paused,
  };

  if (agencyId) {
    const agency = await ctx.db
      .query('aiCostControls')
      .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
      .first();

    if (agency) {
      budget = {
        dailyLimitUsd: Math.min(budget.dailyLimitUsd, agency.dailyLimitUsd),
        monthlyLimitUsd: Math.min(budget.monthlyLimitUsd, agency.monthlyLimitUsd),
        perCallLimitUsd: Math.min(budget.perCallLimitUsd, agency.perCallLimitUsd),
        maxOutputTokens: Math.min(budget.maxOutputTokens, agency.maxOutputTokens),
        paused: budget.paused || (agency.isPaused ?? false),
      };
    }
  }

  return budget;
}

/**
 * What has been spent since a moment in time.
 *
 * Usage rows are append-only, so this is a straight sum over the rows that
 * fall in the window.
 */
export async function spentSince(
  ctx: Ctx,
  agencyId: Id<'agencies'> | undefined,
  since: number,
): Promise<number> {
  const rows = await ctx.db
    .query('aiUsage')
    .withIndex('by_agency_created', (q) =>
      agencyId
        ? q.eq('agencyId', agencyId).gte('createdAt', since)
        : q.eq('agencyId', undefined).gte('createdAt', since),
    )
    .collect();

  return rows.reduce((total, row) => total + row.costUsd, 0);
}

/**
 * The start of today, in milliseconds.
 *
 * A Kampala day, so the daily allowance resets when the people it is for
 * wake up — not at whatever hour the machine this runs on happens to start
 * its day.
 */
export function startOfToday(timestamp: number): number {
  return startOfDay(timestamp);
}

/**
 * The start of this month, in milliseconds.
 *
 * A Kampala month, for the same reason as the day above.
 */
export function startOfMonth(timestamp: number): number {
  return sharedStartOfMonth(timestamp);
}

/**
 * Whether a call may be made, and what it would cost.
 */
export async function checkCallAllowed(
  ctx: Ctx,
  agencyId: Id<'agencies'> | undefined,
  pricing: ModelPricing,
  request: AiCompletionRequest,
): Promise<{ allowed: boolean; reason?: string; estimatedCostUsd: number }> {
  const budget = await resolveBudget(ctx, agencyId);
  const timestamp = now();

  const estimatedInputTokens = estimateTokens(request.system) + estimateTokens(request.prompt);
  const estimatedCostUsd = estimateCallCostUsd(
    pricing,
    estimatedInputTokens,
    request.maxOutputTokens ?? budget.maxOutputTokens,
  );

  const spentToday = await spentSince(ctx, agencyId, startOfToday(timestamp));
  const spentThisMonth = await spentSince(ctx, agencyId, startOfMonth(timestamp));

  const decision = checkBudget(budget, spentToday, spentThisMonth, estimatedCostUsd);
  if (!decision.allowed) {
    return { allowed: false, reason: decision.reason, estimatedCostUsd };
  }
  return { allowed: true, estimatedCostUsd };
}

/**
 * Whether a model may be called for this turn.
 *
 * The budget is checked before the call, and the check happens here so the
 * caller learns straight away that the platform will answer from the records
 * alone.
 *
 * Both the prepare step and the action that makes the call come through this,
 * so a call made without going through the prepare step is still measured
 * against the same allowance.
 */
export async function checkModelCallAllowed(
  ctx: Ctx,
  agencyId: Id<'agencies'> | undefined,
  feature: AiFeature,
  system: string,
  prompt: string,
  maxOutputTokens: number,
): Promise<{ allowed: boolean; reason?: string }> {
  const provider = resolveProvider();
  if (!provider) {
    return {
      allowed: false,
      reason: 'No language model is configured, so the answer is composed from the records.',
    };
  }

  const decision = await checkCallAllowed(ctx, agencyId, provider.pricing, {
    system,
    prompt,
    feature,
    maxOutputTokens,
  });

  if (!decision.allowed) {
    return { allowed: false, reason: decision.reason };
  }

  return { allowed: true };
}

/* -------------------------------------------------------------------------- */
/* Recording                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Write what a call cost.
 *
 * The row is written whether the call succeeded or failed, because a failed
 * call still costs money and a cost report that hides the failures is not a
 * cost report.
 */
export async function recordUsage(
  ctx: MutationCtx,
  entry: {
    agencyId?: Id<'agencies'>;
    userId?: Id<'users'>;
    feature: AiFeature;
    provider: string;
    model: string;
    usage: { inputTokens: number; outputTokens: number };
    costUsd: number;
    wasLive: boolean;
    wasGrounded?: boolean;
  },
): Promise<Id<'aiUsage'>> {
  return ctx.db.insert('aiUsage', {
    agencyId: entry.agencyId,
    userId: entry.userId,
    feature: entry.feature,
    provider: entry.provider,
    model: entry.model,
    inputTokens: entry.usage.inputTokens,
    outputTokens: entry.usage.outputTokens,
    costUsd: entry.costUsd,
    wasLive: entry.wasLive,
    wasGrounded: entry.wasGrounded,
    createdAt: now(),
  });
}

/* -------------------------------------------------------------------------- */
/* The call                                                                    */
/* -------------------------------------------------------------------------- */

/** What the action needs to make a call. */
export interface ModelCallArgs {
  system: string;
  prompt: string;
  feature: AiFeature;
  maxOutputTokens?: number;
  temperature?: number;
}

/**
 * Make a model call.
 *
 * This runs on the server. The key is read from the environment here and
 * never travels anywhere else — not into an argument, not into a log line,
 * not into a response.
 */
export async function callModel(request: ModelCallArgs): Promise<AiCompletion> {
  const provider = resolveProvider();
  if (!provider) {
    return {
      text: '',
      provider: 'none',
      model: '',
      usage: { inputTokens: 0, outputTokens: 0 },
      costUsd: 0,
      live: false,
    };
  }

  const maxOutputTokens = request.maxOutputTokens ?? DEFAULT_AI_BUDGET.maxOutputTokens;

  const raw =
    provider.id === 'anthropic'
      ? await callAnthropic(provider, request, maxOutputTokens)
      : await callOpenAiCompatible(provider, request, maxOutputTokens);

  const costUsd = estimateCostUsd(provider.pricing, raw.usage);

  return {
    text: raw.text,
    provider: provider.id,
    model: provider.model,
    usage: raw.usage,
    costUsd,
    live: true,
  };
}

/** What a provider's answer gives back. */
interface RawCompletion {
  text: string;
  usage: { inputTokens: number; outputTokens: number };
}

/**
 * Call an OpenAI-compatible chat completions endpoint.
 *
 * This shape is what OpenAI, OpenRouter, Together, Groq, Ollama and LM Studio
 * all speak, so one adapter covers most deployments.
 */
async function callOpenAiCompatible(
  provider: { baseUrl: string; apiKey: string; model: string },
  request: ModelCallArgs,
  maxOutputTokens: number,
): Promise<RawCompletion> {
  const response = await fetch(`${provider.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(provider.apiKey ? { authorization: `Bearer ${provider.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        { role: 'system', content: request.system },
        { role: 'user', content: request.prompt },
      ],
      max_tokens: maxOutputTokens,
      temperature: request.temperature ?? 0.2,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`The model provider answered ${response.status}: ${detail.slice(0, 300)}`);
  }

  const body = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };

  const text = body.choices?.[0]?.message?.content ?? '';

  return {
    text,
    usage: {
      inputTokens: body.usage?.prompt_tokens ?? estimateTokens(request.system + request.prompt),
      outputTokens: body.usage?.completion_tokens ?? estimateTokens(text),
    },
  };
}

/**
 * Call the Anthropic messages endpoint.
 */
async function callAnthropic(
  provider: { baseUrl: string; apiKey: string; model: string },
  request: ModelCallArgs,
  maxOutputTokens: number,
): Promise<RawCompletion> {
  const response = await fetch(`${provider.baseUrl.replace(/\/$/, '')}/v1/messages`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': provider.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: provider.model,
      system: request.system,
      messages: [{ role: 'user', content: request.prompt }],
      max_tokens: maxOutputTokens,
      temperature: request.temperature ?? 0.2,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`The model provider answered ${response.status}: ${detail.slice(0, 300)}`);
  }

  const body = (await response.json()) as {
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };

  const text = (body.content ?? [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('');

  return {
    text,
    usage: {
      inputTokens: body.usage?.input_tokens ?? estimateTokens(request.system + request.prompt),
      outputTokens: body.usage?.output_tokens ?? estimateTokens(text),
    },
  };
}

/** A provider that satisfies the shared interface, for callers that need one. */
export function providerFromEnvironment(): AiProvider | null {
  const resolved = resolveProvider();
  if (!resolved) return null;

  return {
    id: resolved.id,
    model: resolved.model,
    pricing: resolved.pricing,
    complete: (request: AiCompletionRequest) => callModel(request),
  };
}
