import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';

import { cn } from '@/lib/utils';

/**
 * Badge — a small status or category label.
 *
 * On a listing card the badge carries one idea only: *verified*, *new*,
 * *for rent*. Anything decorative belongs in the card body.
 */
const badgeVariants = cva(
  'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold leading-none transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-emerald-900 text-white',
        action: 'border-transparent bg-green-600 text-white',
        gold: 'border-transparent bg-gold-500 text-emerald-950',
        soft: 'border-transparent bg-emerald-50 text-emerald-800',
        neutral: 'border-transparent bg-ink-100 text-ink-700',
        outline: 'border-ink-200 bg-white text-ink-700',
        danger: 'border-transparent bg-danger/10 text-danger',
        warning: 'border-transparent bg-warning/15 text-warning-dark',
        info: 'border-transparent bg-info/10 text-info-dark',
      },
      size: {
        sm: 'px-2 py-1 text-[10px] uppercase tracking-[0.08em]',
        md: 'px-2.5 py-1 text-[11px]',
        lg: 'px-3 py-1.5 text-xs',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  /** Renders a small filled dot before the label. */
  dot?: boolean;
}

export function Badge({ className, variant, size, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, size }), className)} {...props}>
      {dot ? <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden /> : null}
      {children}
    </span>
  );
}

export { badgeVariants };
