import { type LucideIcon, TrendingDown, TrendingUp } from 'lucide-react';
import * as React from 'react';

import { Counter } from '@/components/motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * Stat card — one headline number for an agency dashboard.
 *
 * The value is the hero; the trend sits underneath as a small, calm signal.
 * A stat card never uses a loud colour to draw attention to the *card* —
 * only the trend indicator is tinted, so the eye reads numbers first.
 */
export interface StatCardProps {
  label: string;
  /**
   * The headline figure.
   *
   * A number is counted up to as the card comes into view — a portfolio
   * that appears all at once reads as a table row, and one that counts
   * reads as a figure. A string is shown exactly as it is given, which is
   * what a currency or a percentage needs.
   */
  value: string | number;
  /** Formats a numeric value while it counts up. */
  format?: (value: number) => string;
  /** Percentage change, e.g. 12. */
  delta?: number;
  /** Label for the comparison period, e.g. "vs last month". */
  deltaLabel?: string;
  icon?: LucideIcon;
  tone?: 'emerald' | 'green' | 'gold' | 'ink';
  /** Footer note, e.g. "6 due this week". */
  footnote?: React.ReactNode;
  className?: string;
}

const TONE_ICON = {
  emerald: 'bg-emerald-50 text-emerald-700',
  green: 'bg-green-50 text-green-700',
  gold: 'bg-gold-100 text-gold-700',
  ink: 'bg-ink-100 text-ink-600',
} as const;

export function StatCard({
  label,
  value,
  format,
  delta,
  deltaLabel,
  icon: Icon,
  tone = 'emerald',
  footnote,
  className,
}: StatCardProps) {
  const isPositive = delta !== undefined && delta >= 0;
  const TrendIcon = isPositive ? TrendingUp : TrendingDown;

  return (
    <Card className={cn('group flex flex-col', className)}>
      <CardContent className="flex flex-1 flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-[13px] font-medium text-ink-500">{label}</p>
          {Icon ? (
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg transition-transform duration-200',
                TONE_ICON[tone],
              )}
            >
              <Icon className="size-[18px]" aria-hidden />
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <p className="font-display text-h3 font-extrabold leading-none tabular-nums text-ink-900">
            {typeof value === 'number' ? <Counter value={value} format={format} /> : value}
          </p>

          {delta !== undefined ? (
            <p className="flex items-center gap-1.5 text-[13px]">
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[12px] font-bold',
                  isPositive ? 'bg-green-50 text-green-700' : 'bg-danger/10 text-danger',
                )}
              >
                <TrendIcon className="size-3" aria-hidden />
                {isPositive ? '+' : ''}
                {delta}%
              </span>
              {deltaLabel ? <span className="text-ink-500">{deltaLabel}</span> : null}
            </p>
          ) : null}
        </div>

        {footnote ? (
          <p className="mt-auto border-t border-ink-100 pt-3 text-[12px] text-ink-500">
            {footnote}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * Dashboard card — a titled panel with an optional header action.
 *
 * The standard container for anything on an agency dashboard: rent roll,
 * arrears, maintenance, listings awaiting review.
 */
export interface DashboardCardProps {
  title: string;
  /** Short line under the title. */
  description?: string;
  /** Header action — a button or a link. */
  action?: React.ReactNode;
  /** Small label above the title. */
  eyebrow?: string;
  children: React.ReactNode;
  /** Removes the body padding, for tables that bleed to the edge. */
  flush?: boolean;
  className?: string;
}

export function DashboardCard({
  title,
  description,
  action,
  eyebrow,
  children,
  flush = false,
  className,
}: DashboardCardProps) {
  return (
    <Card className={cn('flex flex-col overflow-hidden', className)}>
      <CardHeader className="flex-row items-start justify-between gap-4 p-5 pb-4">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-400">
              {eyebrow}
            </p>
          ) : null}
          <CardTitle className="text-h5">{title}</CardTitle>
          {description ? <p className="mt-1 text-[13px] text-ink-500">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </CardHeader>
      {flush ? (
        <div className="flex-1">{children}</div>
      ) : (
        <div className="flex-1 px-5 pb-5">{children}</div>
      )}
    </Card>
  );
}
