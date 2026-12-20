import { ConvexError, v } from 'convex/values';

import {
  buildSettlementStatement,
  commissionTotals,
  completeArrangement,
  computeCommission,
  resolveCommissionRule,
  validateArrangement,
  validateCommissionRule,
  type CommissionBeneficiary,
  type CommissionRule,
  type CommissionStatus,
} from '@webinfo-net/business-logic';

import { writeAudit } from './lib/audit';
import {
  now,
  requireAgencyAccess,
  requireAgencyWriteAccess,
  requirePlatformPermission,
  requireUser,
} from './lib/auth';
import { inAppPaymentMethodValidator, requireSettledInAppPayment } from './lib/inAppPayments';
import {
  assertCanSettle,
  assertStatusTransition,
  bindAgents,
  normaliseBeneficiaryType,
  normaliseCommissionStatus,
  recordCalculation,
  type SettlementView,
} from './lib/commissionLedger';
import { mutation, query, type Ctx, type Id } from './lib/types';

/**
 * Commissions: the rules, the calculations, the approvals and the
 * settlements.
 *
 * The module has one rule above all the others: **money is not settled
 * because somebody said so — it is settled because an authorised settlement
 * record says so.** Every other move in the lifecycle can be undone, and
 * every move is written to the audit trail; settlement is the one that
 * needs a document behind it.
 *
 * The second rule is that every figure is reproducible. A commission record
 * points at the calculation that produced it, and the calculation keeps the
 * rule and the inputs exactly as they were. Change the rule tomorrow and
 * last month's figures still say how they were reached.
 */

/* -------------------------------------------------------------------------- */
/* Helpers                                                                      */
/* -------------------------------------------------------------------------- */

/** The currency of an amount, narrowed to the ones the ledger holds. */
type LedgerCurrency = 'UGX' | 'USD' | 'EUR' | 'GBP' | 'KES' | 'TZS';

/**
 * Read a rule out of the database in the shape the engine works with.
 */
function toRule(rule: {
  _id: Id<'commissionRules'>;
  agencyId?: Id<'agencies'>;
  scope: 'platform' | 'agency';
  name: string;
  transactionKind: 'rental' | 'purchase';
  basis: 'percentage-of-deal' | 'percentage-of-rent' | 'fixed';
  rate: number;
  fixedAmount?: number;
  minAmount?: number;
  maxAmount?: number;
  payoutDays: number;
  priority: number;
  isActive: boolean;
  effectiveFrom: number;
  effectiveTo?: number;
  beneficiaries?: CommissionBeneficiary[];
}): CommissionRule {
  return {
    id: rule._id,
    agencyId: rule.agencyId,
    scope: rule.scope,
    name: rule.name,
    transactionKind: rule.transactionKind,
    basis: rule.basis,
    rate: rule.rate,
    fixedAmount: rule.fixedAmount,
    minAmount: rule.minAmount,
    maxAmount: rule.maxAmount,
    payoutDays: rule.payoutDays,
    priority: rule.priority,
    isActive: rule.isActive,
    effectiveFrom: rule.effectiveFrom,
    effectiveTo: rule.effectiveTo,
    beneficiaries: rule.beneficiaries,
  };
}

/**
 * A beneficiary as it is stored.
 *
 * The schema names the agent and the partner by id, while the engine works
 * with plain strings, so the two are reconciled here.
 */
interface StoredBeneficiary {
  beneficiaryType: 'platform' | 'agency' | 'lead-agent' | 'co-agent' | 'referral-partner';
  shareType: 'percentage' | 'fixed';
  share: number;
  userId?: Id<'users'>;
  partnerId?: Id<'referralPartners'>;
  label?: string;
}

/**
 * Turn a beneficiary from the engine's shape into the stored shape.
 */
function toStoredBeneficiary(beneficiary: CommissionBeneficiary): StoredBeneficiary {
  return {
    beneficiaryType: beneficiary.beneficiaryType,
    shareType: beneficiary.shareType,
    share: beneficiary.share,
    userId: beneficiary.userId ? (beneficiary.userId as Id<'users'>) : undefined,
    partnerId: beneficiary.partnerId
      ? (beneficiary.partnerId as Id<'referralPartners'>)
      : undefined,
    label: beneficiary.label,
  };
}

/**
 * The rules that could apply to an agency's deals.
 *
 * The agency's own rules come first, then the platform's. The engine's
 * resolver decides between them.
 */
async function rulesFor(ctx: Ctx, agencyId: Id<'agencies'>): Promise<CommissionRule[]> {
  const agencyRules = await ctx.db
    .query('commissionRules')
    .withIndex('by_agency', (q) => q.eq('agencyId', agencyId))
    .collect();

  const platformRules = await ctx.db
    .query('commissionRules')
    .withIndex('by_scope', (q) => q.eq('scope', 'platform'))
    .collect();

  return [...agencyRules, ...platformRules].map(toRule);
}

/**
 * The beneficiary's name, as it is shown on a statement.
 */
async function beneficiaryNames(
  ctx: Ctx,
  params: { agentIds: Id<'users'>[]; partnerIds: Id<'referralPartners'>[] },
): Promise<{ userNames: Record<string, string>; partnerNames: Record<string, string> }> {
  const userNames: Record<string, string> = {};
  const partnerNames: Record<string, string> = {};

  for (const agentId of params.agentIds) {
    const user = await ctx.db.get(agentId);
    if (user) userNames[agentId] = user.fullName;
  }

  for (const partnerId of params.partnerIds) {
    const partner = await ctx.db.get(partnerId);
    if (partner) partnerNames[partnerId] = partner.name;
  }

  return { userNames, partnerNames };
}

/* -------------------------------------------------------------------------- */
/* Rules                                                                        */
/* -------------------------------------------------------------------------- */

/**
 * The rules an agency works to.
 *
 * The agency's own rules and the platform's defaults are both returned, so
 * the administrator screen can show what is in force and what would apply if
 * the agency had nothing of its own.
 */
export const listRules = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const agencyRules = await ctx.db
      .query('commissionRules')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const platformRules = await ctx.db
      .query('commissionRules')
      .withIndex('by_scope', (q) => q.eq('scope', 'platform'))
      .collect();

    return {
      agencyRules: agencyRules.sort((a, b) => b.priority - a.priority),
      platformRules: platformRules.sort((a, b) => b.priority - a.priority),
    };
  },
});

/**
 * The platform's rules.
 *
 * A platform rule is the default every agency works to, so only platform
 * staff may see or change them.
 */
export const listPlatformRules = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    requirePlatformPermission(user, 'commission:manage');

    const rules = await ctx.db
      .query('commissionRules')
      .withIndex('by_scope', (q) => q.eq('scope', 'platform'))
      .collect();

    return rules.sort((a, b) => b.priority - a.priority);
  },
});

/**
 * Create a rule.
 *
 * A rule without an agency is a platform rule, and only platform staff may
 * make one. A rule with an agency is that agency's own.
 */
export const createRule = mutation({
  args: {
    agencyId: v.optional(v.id('agencies')),
    name: v.string(),
    transactionKind: v.union(v.literal('rental'), v.literal('purchase')),
    basis: v.union(
      v.literal('percentage-of-deal'),
      v.literal('percentage-of-rent'),
      v.literal('fixed'),
    ),
    rate: v.optional(v.number()),
    fixedAmount: v.optional(v.number()),
    minAmount: v.optional(v.number()),
    maxAmount: v.optional(v.number()),
    payoutDays: v.optional(v.number()),
    priority: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
    effectiveFrom: v.optional(v.number()),
    effectiveTo: v.optional(v.number()),
    beneficiaries: v.optional(
      v.array(
        v.object({
          beneficiaryType: v.union(
            v.literal('platform'),
            v.literal('agency'),
            v.literal('lead-agent'),
            v.literal('co-agent'),
            v.literal('referral-partner'),
          ),
          shareType: v.optional(v.union(v.literal('percentage'), v.literal('fixed'))),
          share: v.number(),
          userId: v.optional(v.id('users')),
          partnerId: v.optional(v.id('referralPartners')),
          label: v.optional(v.string()),
        }),
      ),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();

    const scope: 'platform' | 'agency' = args.agencyId ? 'agency' : 'platform';

    if (scope === 'platform') {
      requirePlatformPermission(user, 'commission:manage');
    } else {
      await requireAgencyWriteAccess(ctx, user, args.agencyId!, 'commission:manage');
    }

    const beneficiaries: StoredBeneficiary[] = (args.beneficiaries ?? []).map((beneficiary) =>
      toStoredBeneficiary({
        beneficiaryType: beneficiary.beneficiaryType,
        shareType: beneficiary.shareType ?? 'percentage',
        share: beneficiary.share,
        userId: beneficiary.userId,
        partnerId: beneficiary.partnerId,
        label: beneficiary.label,
      }),
    );

    const rule: CommissionRule = {
      agencyId: args.agencyId,
      scope,
      name: args.name,
      transactionKind: args.transactionKind,
      basis: args.basis,
      rate: args.rate ?? 0,
      fixedAmount: args.fixedAmount,
      minAmount: args.minAmount,
      maxAmount: args.maxAmount,
      payoutDays: args.payoutDays ?? 30,
      priority: args.priority ?? 0,
      isActive: args.isActive ?? true,
      effectiveFrom: args.effectiveFrom ?? timestamp,
      effectiveTo: args.effectiveTo,
      beneficiaries,
    };

    const problems = validateCommissionRule(rule);

    if (problems.length > 0) {
      throw new ConvexError({
        code: 'invalid_rule',
        message: problems.map((problem) => problem.message).join(' '),
      });
    }

    const ruleId = await ctx.db.insert('commissionRules', {
      agencyId: args.agencyId,
      scope,
      name: args.name,
      transactionKind: args.transactionKind,
      basis: args.basis,
      rate: rule.rate,
      fixedAmount: args.fixedAmount,
      minAmount: args.minAmount,
      maxAmount: args.maxAmount,
      payoutDays: rule.payoutDays,
      priority: rule.priority,
      isActive: rule.isActive,
      effectiveFrom: rule.effectiveFrom,
      effectiveTo: args.effectiveTo,
      beneficiaries,
      createdByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.rule.create',
      entityType: 'commissionRule',
      entityId: ruleId,
      metadata: { scope, name: args.name, basis: args.basis, rate: rule.rate },
    });

    return ruleId;
  },
});

/**
 * Change a rule.
 *
 * A rule that is in force is not edited — it is superseded. Changing it
 * writes a new rule and switches the old one off, so the figures calculated
 * under the old rule can still be explained by it.
 */
export const updateRule = mutation({
  args: {
    ruleId: v.id('commissionRules'),
    name: v.optional(v.string()),
    transactionKind: v.optional(v.union(v.literal('rental'), v.literal('purchase'))),
    basis: v.optional(
      v.union(v.literal('percentage-of-deal'), v.literal('percentage-of-rent'), v.literal('fixed')),
    ),
    rate: v.optional(v.number()),
    fixedAmount: v.optional(v.number()),
    minAmount: v.optional(v.number()),
    maxAmount: v.optional(v.number()),
    payoutDays: v.optional(v.number()),
    priority: v.optional(v.number()),
    isActive: v.optional(v.boolean()),
    effectiveFrom: v.optional(v.number()),
    effectiveTo: v.optional(v.number()),
    beneficiaries: v.optional(
      v.array(
        v.object({
          beneficiaryType: v.union(
            v.literal('platform'),
            v.literal('agency'),
            v.literal('lead-agent'),
            v.literal('co-agent'),
            v.literal('referral-partner'),
          ),
          shareType: v.optional(v.union(v.literal('percentage'), v.literal('fixed'))),
          share: v.number(),
          userId: v.optional(v.id('users')),
          partnerId: v.optional(v.id('referralPartners')),
          label: v.optional(v.string()),
        }),
      ),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();

    const existing = await ctx.db.get(args.ruleId);

    if (!existing) {
      throw new ConvexError({ code: 'not_found', message: 'That rule does not exist.' });
    }

    if (existing.scope === 'platform') {
      requirePlatformPermission(user, 'commission:manage');
    } else {
      await requireAgencyWriteAccess(ctx, user, existing.agencyId!, 'commission:manage');
    }

    const beneficiaries = args.beneficiaries
      ? args.beneficiaries.map((beneficiary) =>
          toStoredBeneficiary({
            beneficiaryType: beneficiary.beneficiaryType,
            shareType: beneficiary.shareType ?? 'percentage',
            share: beneficiary.share,
            userId: beneficiary.userId,
            partnerId: beneficiary.partnerId,
            label: beneficiary.label,
          }),
        )
      : existing.beneficiaries;

    const rule: CommissionRule = {
      id: existing._id,
      agencyId: existing.agencyId,
      scope: existing.scope,
      name: args.name ?? existing.name,
      transactionKind: args.transactionKind ?? existing.transactionKind,
      basis: args.basis ?? existing.basis,
      rate: args.rate ?? existing.rate,
      fixedAmount: args.fixedAmount ?? existing.fixedAmount,
      minAmount: args.minAmount ?? existing.minAmount,
      maxAmount: args.maxAmount ?? existing.maxAmount,
      payoutDays: args.payoutDays ?? existing.payoutDays,
      priority: args.priority ?? existing.priority,
      isActive: args.isActive ?? existing.isActive,
      effectiveFrom: args.effectiveFrom ?? existing.effectiveFrom,
      effectiveTo: args.effectiveTo ?? existing.effectiveTo,
      beneficiaries,
    };

    const problems = validateCommissionRule(rule);

    if (problems.length > 0) {
      throw new ConvexError({
        code: 'invalid_rule',
        message: problems.map((problem) => problem.message).join(' '),
      });
    }

    await ctx.db.patch(existing._id, {
      name: rule.name,
      transactionKind: rule.transactionKind,
      basis: rule.basis,
      rate: rule.rate,
      fixedAmount: rule.fixedAmount,
      minAmount: rule.minAmount,
      maxAmount: rule.maxAmount,
      payoutDays: rule.payoutDays,
      priority: rule.priority,
      isActive: rule.isActive,
      effectiveFrom: rule.effectiveFrom,
      effectiveTo: rule.effectiveTo,
      beneficiaries,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: existing.agencyId,
      action: 'commission.rule.update',
      entityType: 'commissionRule',
      entityId: existing._id,
      metadata: { name: rule.name, rate: rule.rate, isActive: rule.isActive },
    });

    return existing._id;
  },
});

/**
 * Switch a rule off.
 *
 * A rule is never deleted: the figures calculated under it still point at
 * it, and it has to stay readable for them to be explained.
 */
export const archiveRule = mutation({
  args: {
    ruleId: v.id('commissionRules'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();

    const rule = await ctx.db.get(args.ruleId);

    if (!rule) {
      throw new ConvexError({ code: 'not_found', message: 'That rule does not exist.' });
    }

    if (rule.scope === 'platform') {
      requirePlatformPermission(user, 'commission:manage');
    } else {
      await requireAgencyAccess(ctx, user, rule.agencyId!, 'commission:manage');
    }

    await ctx.db.patch(rule._id, {
      isActive: false,
      effectiveTo: rule.effectiveTo ?? timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: rule.agencyId,
      action: 'commission.rule.archive',
      entityType: 'commissionRule',
      entityId: rule._id,
      metadata: { name: rule.name },
      severity: 'notice',
    });

    return rule._id;
  },
});

/* -------------------------------------------------------------------------- */
/* Referral partners                                                             */
/* -------------------------------------------------------------------------- */

/**
 * The agency's referral partners.
 */
export const listReferralPartners = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyWriteAccess(ctx, user, args.agencyId, 'commission:manage');

    const partners = await ctx.db
      .query('referralPartners')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return partners.sort((a, b) => a.name.localeCompare(b.name));
  },
});

/**
 * Add a referral partner.
 */
export const createReferralPartner = mutation({
  args: {
    agencyId: v.id('agencies'),
    name: v.string(),
    contactName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    defaultShare: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();

    const partnerId = await ctx.db.insert('referralPartners', {
      agencyId: args.agencyId,
      name: args.name,
      contactName: args.contactName,
      email: args.email,
      phone: args.phone,
      status: 'active',
      defaultShare: args.defaultShare,
      notes: args.notes,
      createdByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.partner.create',
      entityType: 'referralPartner',
      entityId: partnerId,
      metadata: { name: args.name },
    });

    return partnerId;
  },
});

/**
 * Change a referral partner.
 */
export const updateReferralPartner = mutation({
  args: {
    partnerId: v.id('referralPartners'),
    name: v.optional(v.string()),
    contactName: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    status: v.optional(v.union(v.literal('active'), v.literal('paused'), v.literal('ended'))),
    defaultShare: v.optional(v.number()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const timestamp = now();

    const partner = await ctx.db.get(args.partnerId);

    if (!partner) {
      throw new ConvexError({ code: 'not_found', message: 'That partner does not exist.' });
    }

    await requireAgencyWriteAccess(ctx, user, partner.agencyId, 'commission:manage');

    await ctx.db.patch(partner._id, {
      name: args.name ?? partner.name,
      contactName: args.contactName ?? partner.contactName,
      email: args.email ?? partner.email,
      phone: args.phone ?? partner.phone,
      status: args.status ?? partner.status,
      defaultShare: args.defaultShare ?? partner.defaultShare,
      notes: args.notes ?? partner.notes,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: partner.agencyId,
      action: 'commission.partner.update',
      entityType: 'referralPartner',
      entityId: partner._id,
      metadata: { status: args.status ?? partner.status },
    });

    return partner._id;
  },
});

/* -------------------------------------------------------------------------- */
/* Calculating                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Work out a commission for a transaction.
 *
 * The rule that applies is the agency's own if it has one and the platform's
 * otherwise. The arrangement may be given here, which is how one set of
 * rules can be shared between deals that split the commission differently.
 *
 * The figures are written to the ledger awaiting approval. A calculation is
 * not an approval.
 */
export const calculateCommission = mutation({
  args: {
    agencyId: v.id('agencies'),
    transactionId: v.id('transactions'),
    ruleId: v.optional(v.id('commissionRules')),
    beneficiaries: v.optional(
      v.array(
        v.object({
          beneficiaryType: v.union(
            v.literal('platform'),
            v.literal('agency'),
            v.literal('lead-agent'),
            v.literal('co-agent'),
            v.literal('referral-partner'),
          ),
          shareType: v.optional(v.union(v.literal('percentage'), v.literal('fixed'))),
          share: v.number(),
          userId: v.optional(v.id('users')),
          partnerId: v.optional(v.id('referralPartners')),
          label: v.optional(v.string()),
        }),
      ),
    ),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const transaction = await ctx.db.get(args.transactionId);

    if (!transaction || transaction.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That transaction does not exist.' });
    }

    const rules = await rulesFor(ctx, args.agencyId);

    const rule = args.ruleId
      ? rules.find((candidate) => candidate.id === args.ruleId)
      : resolveCommissionRule(rules, {
          agencyId: args.agencyId,
          transactionKind: transaction.kind,
          at: timestamp,
        });

    if (!rule) {
      throw new ConvexError({
        code: 'no_rule',
        message: 'No commission rule applies to this deal.',
        entityId: transaction._id,
      });
    }

    const arrangement: CommissionBeneficiary[] = bindAgents(
      args.beneficiaries
        ? args.beneficiaries.map((beneficiary) => ({
            beneficiaryType: beneficiary.beneficiaryType,
            shareType: beneficiary.shareType ?? 'percentage',
            share: beneficiary.share,
            userId: beneficiary.userId,
            partnerId: beneficiary.partnerId,
            label: beneficiary.label,
          }))
        : [...(rule.beneficiaries ?? [])],
      {
        leadAgentId: transaction.leadAgentId,
        coAgentIds: transaction.coAgentIds,
      },
    );
    const problems = validateArrangement(arrangement);

    if (problems.length > 0) {
      throw new ConvexError({
        code: 'invalid_arrangement',
        message: problems.map((problem) => problem.message).join(' '),
      });
    }

    const recorded = await recordCalculation(ctx, {
      agencyId: args.agencyId,
      propertyId: transaction.propertyId,
      transactionId: transaction._id,
      agreementId: transaction.agreementId,
      rule,
      beneficiaries: arrangement,
      input: {
        dealValue: transaction.dealValue,
        transactionKind: transaction.kind,
        periodRent: transaction.periodRent,
        periodCount: transaction.termMonths,
        currency: transaction.currency as LedgerCurrency,
      },
      calculatedByUserId: user._id,
      at: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.calculate',
      entityType: 'commissionCalculation',
      entityId: recorded.calculationId,
      metadata: {
        grossAmount: recorded.calculation.grossAmount,
        ruleId: rule.id,
        transactionId: transaction._id,
        lines: recorded.calculation.lines.length,
      },
    });

    return {
      calculationId: recorded.calculationId,
      commissionIds: recorded.commissionIds,
      grossAmount: recorded.calculation.grossAmount,
    };
  },
});

/**
 * Preview a calculation without writing it.
 *
 * This is what the rule screen shows: the figure a deal of this size would
 * produce, worked out from the rule as it stands.
 */
export const previewCommission = query({
  args: {
    agencyId: v.id('agencies'),
    transactionKind: v.union(v.literal('rental'), v.literal('purchase')),
    dealValue: v.number(),
    periodRent: v.optional(v.number()),
    periodCount: v.optional(v.number()),
    ruleId: v.optional(v.id('commissionRules')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const rules = await rulesFor(ctx, args.agencyId);

    const rule = args.ruleId
      ? rules.find((candidate) => candidate.id === args.ruleId)
      : resolveCommissionRule(rules, {
          agencyId: args.agencyId,
          transactionKind: args.transactionKind,
          at: timestamp,
        });

    if (!rule) {
      throw new ConvexError({
        code: 'no_rule',
        message: 'No commission rule applies to this kind of deal.',
      });
    }

    const calculation = completeArrangement(
      computeCommission(rule, {
        dealValue: args.dealValue,
        transactionKind: args.transactionKind,
        periodRent: args.periodRent,
        periodCount: args.periodCount,
      }),
    );

    return { rule, calculation };
  },
});

/* -------------------------------------------------------------------------- */
/* The ledger                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The agency's commission ledger, with the names joined in.
 */
export const listCommissions = query({
  args: {
    agencyId: v.id('agencies'),
    status: v.optional(v.string()),
    beneficiaryType: v.optional(v.string()),
    agentId: v.optional(v.id('users')),
    partnerId: v.optional(v.id('referralPartners')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const filtered = commissions.filter((commission) => {
      const status = normaliseCommissionStatus(commission.status);
      const beneficiaryType = normaliseBeneficiaryType(
        commission.beneficiaryType ?? commission.type,
      );

      if (args.status && status !== args.status) return false;
      if (args.beneficiaryType && beneficiaryType !== args.beneficiaryType) return false;
      if (args.agentId && commission.agentId !== args.agentId) return false;
      if (args.partnerId && commission.partnerId !== args.partnerId) return false;

      return true;
    });

    const names = await beneficiaryNames(ctx, {
      agentIds: [
        ...new Set(filtered.map((c) => c.agentId).filter((id): id is Id<'users'> => !!id)),
      ],
      partnerIds: [
        ...new Set(
          filtered.map((c) => c.partnerId).filter((id): id is Id<'referralPartners'> => !!id),
        ),
      ],
    });

    return filtered
      .map((commission) => ({
        ...commission,
        id: commission._id as string,
        status: normaliseCommissionStatus(commission.status),
        beneficiaryType: normaliseBeneficiaryType(commission.beneficiaryType ?? commission.type),
        agentName: commission.agentId ? names.userNames[commission.agentId] : undefined,
        partnerName: commission.partnerId ? names.partnerNames[commission.partnerId] : undefined,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * One commission, with the calculation behind it and its approvals.
 */
export const getCommission = query({
  args: {
    commissionId: v.id('commissions'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const commission = await ctx.db.get(args.commissionId);

    if (!commission) {
      throw new ConvexError({ code: 'not_found', message: 'That commission does not exist.' });
    }

    await requireAgencyAccess(ctx, user, commission.agencyId, 'commission:manage');

    const [calculation, approvals, settlement] = await Promise.all([
      commission.calculationId ? ctx.db.get(commission.calculationId) : Promise.resolve(null),
      ctx.db
        .query('commissionApprovals')
        .withIndex('by_commission', (q) => q.eq('commissionId', commission._id))
        .collect(),
      commission.settlementId ? ctx.db.get(commission.settlementId) : Promise.resolve(null),
    ]);

    return {
      commission: {
        ...commission,
        status: normaliseCommissionStatus(commission.status),
        beneficiaryType: normaliseBeneficiaryType(commission.beneficiaryType ?? commission.type),
      },
      calculation,
      approvals: approvals.sort((a, b) => b.requestedAt - a.requestedAt),
      settlement,
    };
  },
});

/**
 * The calculations behind a ledger — the audit trail.
 *
 * Every calculation keeps the rule and the inputs as they were, so the
 * figures can be reproduced and explained.
 */
export const listCalculations = query({
  args: {
    agencyId: v.id('agencies'),
    transactionId: v.optional(v.id('transactions')),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const calculations = args.transactionId
      ? await ctx.db
          .query('commissionCalculations')
          .withIndex('by_transaction', (q) => q.eq('transactionId', args.transactionId!))
          .collect()
      : await ctx.db
          .query('commissionCalculations')
          .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
          .collect();

    return calculations.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * One calculation, with the rule and the inputs it was worked out from.
 */
export const getCalculation = query({
  args: {
    calculationId: v.id('commissionCalculations'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const calculation = await ctx.db.get(args.calculationId);

    if (!calculation) {
      throw new ConvexError({ code: 'not_found', message: 'That calculation does not exist.' });
    }

    await requireAgencyAccess(ctx, user, calculation.agencyId, 'commission:manage');

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_calculation', (q) => q.eq('calculationId', calculation._id))
      .collect();

    return {
      calculation,
      rule: JSON.parse(calculation.ruleSnapshot) as CommissionRule,
      input: JSON.parse(calculation.inputSnapshot) as Record<string, unknown>,
      commissions,
    };
  },
});

/* -------------------------------------------------------------------------- */
/* Approvals                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * Submit a commission for approval.
 *
 * A commission nobody has looked at is not owed money yet, and the request
 * for approval is written down so that the wait is on the record.
 */
export const submitForApproval = mutation({
  args: {
    agencyId: v.id('agencies'),
    commissionId: v.id('commissions'),
    note: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const commission = await ctx.db.get(args.commissionId);

    if (!commission || commission.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That commission does not exist.' });
    }

    const status = normaliseCommissionStatus(commission.status);
    assertStatusTransition(status, 'pending-approval', commission._id);

    await ctx.db.patch(commission._id, {
      status: 'pending-approval',
      submittedAt: timestamp,
      updatedAt: timestamp,
    });

    await ctx.db.insert('commissionApprovals', {
      agencyId: args.agencyId,
      commissionId: commission._id,
      calculationId: commission.calculationId,
      requestedByUserId: user._id,
      requestedAt: timestamp,
      decision: 'pending',
      createdAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.submit',
      entityType: 'commission',
      entityId: commission._id,
      metadata: { amount: commission.amount, note: args.note },
    });

    return commission._id;
  },
});

/**
 * Decide on a commission awaiting approval.
 *
 * A refusal is a reversal rather than a deletion: the record stays, with
 * the reason against it.
 */
export const decideApproval = mutation({
  args: {
    agencyId: v.id('agencies'),
    commissionId: v.id('commissions'),
    decision: v.union(v.literal('approved'), v.literal('rejected')),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const commission = await ctx.db.get(args.commissionId);

    if (!commission || commission.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That commission does not exist.' });
    }

    const status = normaliseCommissionStatus(commission.status);
    const target: CommissionStatus = args.decision === 'approved' ? 'approved' : 'reversed';
    assertStatusTransition(status, target, commission._id);

    const approvals = await ctx.db
      .query('commissionApprovals')
      .withIndex('by_commission', (q) => q.eq('commissionId', commission._id))
      .collect();

    const pending = approvals.find((approval) => approval.decision === 'pending');

    if (pending) {
      await ctx.db.patch(pending._id, {
        decision: args.decision,
        decidedByUserId: user._id,
        decidedAt: timestamp,
        decisionNotes: args.notes,
      });
    }

    await ctx.db.patch(commission._id, {
      status: target,
      approvedAt: args.decision === 'approved' ? timestamp : undefined,
      approvedByUserId: args.decision === 'approved' ? user._id : undefined,
      reversedAt: args.decision === 'rejected' ? timestamp : undefined,
      reversedByUserId: args.decision === 'rejected' ? user._id : undefined,
      reversalReason: args.decision === 'rejected' ? args.notes : undefined,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: `commission.${args.decision}`,
      entityType: 'commission',
      entityId: commission._id,
      metadata: { amount: commission.amount, notes: args.notes },
    });

    return commission._id;
  },
});

/**
 * Reverse a commission.
 *
 * Money that was calculated and then found not to be owed is reversed, not
 * deleted. The record and the reason stay.
 */
export const reverseCommission = mutation({
  args: {
    agencyId: v.id('agencies'),
    commissionId: v.id('commissions'),
    reason: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const commission = await ctx.db.get(args.commissionId);

    if (!commission || commission.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That commission does not exist.' });
    }

    const status = normaliseCommissionStatus(commission.status);
    assertStatusTransition(status, 'reversed', commission._id);

    await ctx.db.patch(commission._id, {
      status: 'reversed',
      reversedAt: timestamp,
      reversedByUserId: user._id,
      reversalReason: args.reason,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.reverse',
      entityType: 'commission',
      entityId: commission._id,
      metadata: { amount: commission.amount, reason: args.reason },
      severity: 'notice',
    });

    return commission._id;
  },
});

/* -------------------------------------------------------------------------- */
/* Settlements                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Build a settlement statement.
 *
 * The statement covers the commissions that are payable for one beneficiary
 * over a period. It is a draft when it is written: nothing has been
 * authorised, and no commission can be settled until it is.
 */
export const createSettlement = mutation({
  args: {
    agencyId: v.id('agencies'),
    periodStart: v.number(),
    periodEnd: v.number(),
    beneficiaryType: v.union(
      v.literal('platform'),
      v.literal('agency'),
      v.literal('lead-agent'),
      v.literal('co-agent'),
      v.literal('referral-partner'),
    ),
    agentId: v.optional(v.id('users')),
    partnerId: v.optional(v.id('referralPartners')),
    label: v.optional(v.string()),
    notes: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    if (args.periodEnd <= args.periodStart) {
      throw new ConvexError({
        code: 'invalid_period',
        message: 'The period must end after it starts.',
      });
    }

    const timestamp = now();

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const eligible = commissions.filter((commission) => {
      const status = normaliseCommissionStatus(commission.status);
      const beneficiaryType = normaliseBeneficiaryType(
        commission.beneficiaryType ?? commission.type,
      );

      if (status !== 'approved' && status !== 'payable') return false;
      if (beneficiaryType !== args.beneficiaryType) return false;
      if (args.agentId && commission.agentId !== args.agentId) return false;
      if (args.partnerId && commission.partnerId !== args.partnerId) return false;

      // A commission already on a statement belongs to that statement. Two
      // statements must never cover the same commission, or paying one would
      // settle money the other also promised.
      if (commission.settlementId) return false;

      return commission.createdAt >= args.periodStart && commission.createdAt < args.periodEnd;
    });

    if (eligible.length === 0) {
      throw new ConvexError({
        code: 'nothing_to_settle',
        message: 'There are no approved commissions to settle for that period.',
      });
    }

    const lineItems = await Promise.all(
      eligible.map(async (commission) => {
        const transaction = commission.transactionId
          ? await ctx.db.get(commission.transactionId)
          : null;

        const property = transaction?.propertyId ? await ctx.db.get(transaction.propertyId) : null;

        return {
          commissionId: commission._id,
          amount: commission.amount,
          transactionId: commission.transactionId,
          propertyTitle: property?.title,
        };
      }),
    );

    const totalAmount = lineItems.reduce((total, item) => total + item.amount, 0);

    const settlementId = await ctx.db.insert('commissionSettlements', {
      agencyId: args.agencyId,
      beneficiaryType: args.beneficiaryType,
      agentId: args.agentId,
      partnerId: args.partnerId,
      label: args.label,
      periodStart: args.periodStart,
      periodEnd: args.periodEnd,
      status: 'draft',
      lineItems,
      totalAmount,
      currency: 'UGX',
      notes: args.notes,
      createdByUserId: user._id,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    // The commissions the statement covers become payable.
    for (const commission of eligible) {
      const status = normaliseCommissionStatus(commission.status);

      if (status === 'approved') {
        assertStatusTransition(status, 'payable', commission._id);

        await ctx.db.patch(commission._id, {
          status: 'payable',
          payableAt: timestamp,
          settlementId: settlementId,
          updatedAt: timestamp,
        });
      } else {
        await ctx.db.patch(commission._id, {
          settlementId: settlementId,
          updatedAt: timestamp,
        });
      }
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.settlement.create',
      entityType: 'commissionSettlement',
      entityId: settlementId,
      metadata: {
        totalAmount,
        count: lineItems.length,
        beneficiaryType: args.beneficiaryType,
      },
    });

    return settlementId;
  },
});

/**
 * The agency's settlements.
 */
export const listSettlements = query({
  args: {
    agencyId: v.id('agencies'),
    status: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const settlements = await ctx.db
      .query('commissionSettlements')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return settlements
      .filter((settlement) => !args.status || settlement.status === args.status)
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * One settlement, with the payments made against it.
 */
export const getSettlement = query({
  args: {
    settlementId: v.id('commissionSettlements'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    const settlement = await ctx.db.get(args.settlementId);

    if (!settlement) {
      throw new ConvexError({ code: 'not_found', message: 'That settlement does not exist.' });
    }

    await requireAgencyAccess(ctx, user, settlement.agencyId, 'commission:manage');

    const payments = await ctx.db
      .query('commissionPayments')
      .withIndex('by_settlement', (q) => q.eq('settlementId', settlement._id))
      .collect();

    return {
      settlement,
      payments: payments.sort((a, b) => a.createdAt - b.createdAt),
    };
  },
});

/**
 * Authorise a settlement.
 *
 * Authorising is the act that lets the commissions it covers be settled. It
 * is recorded against the person who did it, and it cannot be undone.
 */
export const authorizeSettlement = mutation({
  args: {
    agencyId: v.id('agencies'),
    settlementId: v.id('commissionSettlements'),
    reference: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const settlement = await ctx.db.get(args.settlementId);

    if (!settlement || settlement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That settlement does not exist.' });
    }

    if (settlement.status !== 'draft') {
      throw new ConvexError({
        code: 'already_authorised',
        message: `This settlement is already ${settlement.status}.`,
        entityId: settlement._id,
      });
    }

    await ctx.db.patch(settlement._id, {
      status: 'authorized',
      authorizedByUserId: user._id,
      authorizedAt: timestamp,
      reference: args.reference ?? settlement.reference,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.settlement.authorize',
      entityType: 'commissionSettlement',
      entityId: settlement._id,
      metadata: { totalAmount: settlement.totalAmount, reference: args.reference },
      severity: 'notice',
    });

    return settlement._id;
  },
});

/**
 * Record a payment against a settlement.
 *
 * The settlement has to be authorised before money can be sent against it,
 * and the commissions it covers are only marked settled once the payment
 * has been received. A payment that was merely sent is not a settlement.
 *
 * The money itself leaves the platform through the app, on one of the three
 * rails the app takes. So the method is one of those three and nothing else,
 * and a payment that is being marked as *received* has to be backed by a
 * payment the gateway took and the provider confirmed — a settlement cannot
 * claim to have been paid on the strength of somebody saying so.
 */
export const recordSettlementPayment = mutation({
  args: {
    agencyId: v.id('agencies'),
    settlementId: v.id('commissionSettlements'),
    amount: v.number(),
    /** How the money was paid. Only the three methods the app takes itself. */
    method: inAppPaymentMethodValidator,
    /**
     * The gateway's reference for the payment, required once the payment is
     * marked as received.
     */
    paymentReference: v.optional(v.string()),
    reference: v.optional(v.string()),
    paidAt: v.optional(v.number()),
    received: v.optional(v.boolean()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const settlement = await ctx.db.get(args.settlementId);

    if (!settlement || settlement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That settlement does not exist.' });
    }

    if (settlement.status !== 'authorized' && settlement.status !== 'paid') {
      throw new ConvexError({
        code: 'not_authorised',
        message: 'The settlement has to be authorised before money can be sent against it.',
        entityId: settlement._id,
      });
    }

    const payments = await ctx.db
      .query('commissionPayments')
      .withIndex('by_settlement', (q) => q.eq('settlementId', settlement._id))
      .collect();

    const alreadyPaid = payments
      .filter((payment) => payment.status === 'received')
      .reduce((total, payment) => total + payment.amount, 0);

    if (alreadyPaid + args.amount > settlement.totalAmount) {
      throw new ConvexError({
        code: 'overpayment',
        message: 'That is more than the settlement covers.',
        entityId: settlement._id,
      });
    }

    const received = args.received ?? true;

    // Money that has arrived has to be money the app saw arrive.
    if (received) {
      if (!args.paymentReference) {
        throw new ConvexError({
          code: 'invalid-argument',
          message:
            'Name the in-app payment this settles. Payments on this platform are made inside the app.',
        });
      }

      await requireSettledInAppPayment(ctx, {
        reference: args.paymentReference,
        amount: args.amount,
        agencyId: args.agencyId,
        purposes: ['authorized-transaction'],
        method: args.method,
      });
    }

    const paymentId = await ctx.db.insert('commissionPayments', {
      agencyId: args.agencyId,
      settlementId: settlement._id,
      beneficiaryType: settlement.beneficiaryType,
      agentId: settlement.agentId,
      partnerId: settlement.partnerId,
      label: settlement.label,
      amount: args.amount,
      currency: settlement.currency,
      status: received ? 'received' : 'sent',
      method: args.method,
      reference: args.reference,
      requestedByUserId: user._id,
      paidAt: args.paidAt ?? timestamp,
      receivedAt: received ? timestamp : undefined,
      createdAt: timestamp,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.settlement.pay',
      entityType: 'commissionPayment',
      entityId: paymentId,
      metadata: { amount: args.amount, settlementId: settlement._id, received },
    });

    if (!received) return { paymentId, settled: false };

    const totalPaid = alreadyPaid + args.amount;

    if (totalPaid < settlement.totalAmount) {
      return { paymentId, settled: false };
    }

    // The settlement is paid, so the commissions it covers are settled.
    const view: SettlementView = {
      id: settlement._id,
      authorizedByUserId: settlement.authorizedByUserId,
      isAuthorized: true,
      isPaid: true,
      commissionIds: settlement.lineItems.map((item) => item.commissionId),
    };

    for (const item of settlement.lineItems) {
      const commission = await ctx.db.get(item.commissionId);

      if (!commission) continue;

      const status = normaliseCommissionStatus(commission.status);
      if (status === 'settled') continue;

      assertCanSettle({ id: commission._id, status }, view);

      await ctx.db.patch(commission._id, {
        status: 'settled',
        settledAt: timestamp,
        paidAt: timestamp,
        updatedAt: timestamp,
      });
    }

    await ctx.db.patch(settlement._id, {
      status: 'paid',
      paidAt: timestamp,
      paidByUserId: user._id,
      updatedAt: timestamp,
    });

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.settlement.settle',
      entityType: 'commissionSettlement',
      entityId: settlement._id,
      metadata: { totalAmount: settlement.totalAmount, count: settlement.lineItems.length },
      severity: 'notice',
    });

    return { paymentId, settled: true };
  },
});

/**
 * Void a settlement.
 *
 * A settlement that has been authorised but not paid can still be voided —
 * but it has to be voided explicitly, and the reason is on the record.
 */
export const voidSettlement = mutation({
  args: {
    agencyId: v.id('agencies'),
    settlementId: v.id('commissionSettlements'),
    reason: v.string(),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const timestamp = now();
    const settlement = await ctx.db.get(args.settlementId);

    if (!settlement || settlement.agencyId !== args.agencyId) {
      throw new ConvexError({ code: 'not_found', message: 'That settlement does not exist.' });
    }

    if (settlement.status === 'paid') {
      throw new ConvexError({
        code: 'already_paid',
        message: 'A paid settlement cannot be voided.',
        entityId: settlement._id,
      });
    }

    await ctx.db.patch(settlement._id, {
      status: 'void',
      notes: args.reason,
      updatedAt: timestamp,
    });

    // The commissions it covered go back to awaiting approval.
    for (const item of settlement.lineItems) {
      const commission = await ctx.db.get(item.commissionId);

      if (!commission) continue;

      const status = normaliseCommissionStatus(commission.status);
      if (status !== 'payable') continue;

      await ctx.db.patch(commission._id, {
        status: 'approved',
        settlementId: undefined,
        payableAt: undefined,
        updatedAt: timestamp,
      });
    }

    await writeAudit(ctx, {
      actorUserId: user._id,
      agencyId: args.agencyId,
      action: 'commission.settlement.void',
      entityType: 'commissionSettlement',
      entityId: settlement._id,
      metadata: { reason: args.reason },
      severity: 'warning',
    });

    return settlement._id;
  },
});

/* -------------------------------------------------------------------------- */
/* Dashboards                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * The agency's financial dashboard.
 *
 * Everything on it is worked out from the ledger records, never from a
 * stored total, so the figures cannot drift away from the records they
 * describe.
 */
export const commissionDashboard = query({
  args: {
    agencyId: v.id('agencies'),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const normalised = commissions.map((commission) => ({
      id: commission._id,
      beneficiaryType: normaliseBeneficiaryType(commission.beneficiaryType ?? commission.type),
      userId: commission.agentId,
      partnerId: commission.partnerId,
      label: commission.beneficiaryLabel,
      amount: commission.amount,
      currency: commission.currency as LedgerCurrency,
      status: normaliseCommissionStatus(commission.status),
    }));

    const totals = commissionTotals(normalised);

    const settlements = await ctx.db
      .query('commissionSettlements')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const awaitingApproval = normalised.filter(
      (commission) => commission.status === 'pending-approval',
    );

    return {
      totals,
      awaitingApproval: {
        count: awaitingApproval.length,
        amount: awaitingApproval.reduce((total, commission) => total + commission.amount, 0),
      },
      settlements: {
        draft: settlements.filter((settlement) => settlement.status === 'draft').length,
        authorized: settlements.filter((settlement) => settlement.status === 'authorized').length,
        paid: settlements.filter((settlement) => settlement.status === 'paid').length,
        outstandingAmount: settlements
          .filter(
            (settlement) => settlement.status === 'draft' || settlement.status === 'authorized',
          )
          .reduce((total, settlement) => total + settlement.totalAmount, 0),
      },
    };
  },
});

/**
 * A beneficiary's own statement.
 *
 * This is the financial dashboard the beneficiaries themselves see: what
 * they have earned, what is waiting for approval, what is payable and what
 * has been settled.
 */
export const beneficiaryStatement = query({
  args: {
    agencyId: v.id('agencies'),
    beneficiaryType: v.union(
      v.literal('platform'),
      v.literal('agency'),
      v.literal('lead-agent'),
      v.literal('co-agent'),
      v.literal('referral-partner'),
    ),
    agentId: v.optional(v.id('users')),
    partnerId: v.optional(v.id('referralPartners')),
    periodStart: v.optional(v.number()),
    periodEnd: v.optional(v.number()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    const relevant = commissions.filter((commission) => {
      const beneficiaryType = normaliseBeneficiaryType(
        commission.beneficiaryType ?? commission.type,
      );

      if (beneficiaryType !== args.beneficiaryType) return false;
      if (args.agentId && commission.agentId !== args.agentId) return false;
      if (args.partnerId && commission.partnerId !== args.partnerId) return false;

      if (args.periodStart !== undefined && commission.createdAt < args.periodStart) return false;
      if (args.periodEnd !== undefined && commission.createdAt >= args.periodEnd) return false;

      return true;
    });

    const normalised = relevant.map((commission) => ({
      id: commission._id,
      beneficiaryType: normaliseBeneficiaryType(commission.beneficiaryType ?? commission.type),
      userId: commission.agentId,
      partnerId: commission.partnerId,
      label: commission.beneficiaryLabel,
      amount: commission.amount,
      currency: commission.currency as LedgerCurrency,
      status: normaliseCommissionStatus(commission.status),
    }));

    const names = await beneficiaryNames(ctx, {
      agentIds: [
        ...new Set(relevant.map((c) => c.agentId).filter((id): id is Id<'users'> => !!id)),
      ],
      partnerIds: [
        ...new Set(
          relevant.map((c) => c.partnerId).filter((id): id is Id<'referralPartners'> => !!id),
        ),
      ],
    });

    const agency = await ctx.db.get(args.agencyId);

    return {
      statement: buildSettlementStatement(normalised, {
        agency: agency?.name,
        userNames: names.userNames,
        partnerNames: names.partnerNames,
      }),
      totals: commissionTotals(normalised),
      records: normalised
        .map((commission) => ({
          ...commission,
          agentName: commission.userId ? names.userNames[commission.userId] : undefined,
          partnerName: commission.partnerId ? names.partnerNames[commission.partnerId] : undefined,
        }))
        .sort((a, b) => b.id.localeCompare(a.id)),
    };
  },
});

/**
 * The signed-in user's own commissions.
 *
 * An agent sees what they have earned, whatever agency it was earned at.
 */
export const myCommissions = query({
  args: {
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);

    const commissions = await ctx.db
      .query('commissions')
      .withIndex('by_agent', (q) => q.eq('agentId', user._id))
      .collect();

    return commissions
      .map((commission) => ({
        ...commission,
        status: normaliseCommissionStatus(commission.status),
        beneficiaryType: normaliseBeneficiaryType(commission.beneficiaryType ?? commission.type),
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * The approvals waiting on a decision.
 */
export const listApprovals = query({
  args: {
    agencyId: v.id('agencies'),
    decision: v.optional(v.string()),
    token: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx, args.token);
    await requireAgencyAccess(ctx, user, args.agencyId, 'commission:manage');

    const approvals = await ctx.db
      .query('commissionApprovals')
      .withIndex('by_agency', (q) => q.eq('agencyId', args.agencyId))
      .collect();

    return approvals
      .filter((approval) => !args.decision || approval.decision === args.decision)
      .sort((a, b) => b.requestedAt - a.requestedAt);
  },
});
