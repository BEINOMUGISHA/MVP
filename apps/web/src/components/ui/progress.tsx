import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Progress — a horizontal meter.
 *
 * Used for rent collection, lease timelines and onboarding completion. The
 * bar is always paired with a text value so colour is never the only signal.
 */
export interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Current value, 0–100. */
  value: number;
  tone?: 'emerald' | 'green' | 'gold' | 'danger';
  /** Optional label rendered above the bar. */
  label?: React.ReactNode;
  /** Optional value text rendered on the right of the label row. */
  valueLabel?: React.ReactNode;
  size?: 'sm' | 'md';
}

const TONE_BAR = {
  emerald: 'bg-emerald-700',
  green: 'bg-green-600',
  gold: 'bg-gold-500',
  danger: 'bg-danger',
} as const;

export function Progress({
  value,
  tone = 'emerald',
  label,
  valueLabel,
  size = 'md',
  className,
  ...props
}: ProgressProps) {
  const clamped = Math.min(100, Math.max(0, value));

  return (
    <div className={cn('flex flex-col gap-2', className)} {...props}>
      {label || valueLabel ? (
        <div className="flex items-baseline justify-between gap-3">
          {label ? <span className="text-[13px] font-medium text-ink-700">{label}</span> : <span />}
          {valueLabel ? (
            <span className="text-[13px] font-semibold tabular-nums text-ink-900">
              {valueLabel}
            </span>
          ) : null}
        </div>
      ) : null}

      <div
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={cn(
          'w-full overflow-hidden rounded-full bg-ink-100',
          size === 'sm' ? 'h-1.5' : 'h-2',
        )}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500 ease-standard',
            TONE_BAR[tone],
          )}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
